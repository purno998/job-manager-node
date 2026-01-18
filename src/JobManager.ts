import { DateTime } from 'luxon';
import { Job } from './Job';
import { JobState, isDone } from './JobState';
import { JobStore } from './JobStore';
import { InMemoryJobStore } from './InMemoryJobStore';
import os from 'os';

type ProgressConsumer = (job: Job<any>) => void;

interface RunningJob {
    job: Job<any>;
    controller: AbortController;
}

export class JobManager {
    private jobStore: JobStore;
    private progressConsumer: ProgressConsumer;
    private heavyWeightJobLimit: number;
    private heavyWeightJobCount: number = 0;
    private runningJobs: Map<number, RunningJob> = new Map();
    private intervalId?: NodeJS.Timeout;

    constructor(jobStore?: JobStore, progressConsumer?: ProgressConsumer, heavyWeightJobLimit?: number) {
        this.jobStore = jobStore ?? new InMemoryJobStore();
        this.progressConsumer = progressConsumer ?? this.logProgress;

        // Default to number of CPUs if limit is not provided
        this.heavyWeightJobLimit = heavyWeightJobLimit && heavyWeightJobLimit > 0
            ? heavyWeightJobLimit
            : os.cpus().length;

        this.start();
    }

    private start() {
        this.intervalId = setInterval(() => this.runLoop(), 5000);
    }

    private logProgress(job: Job<any>) {
        console.debug(`Job: ${job.id}, state: ${job.state}, message: ${job.message}`);
    }

    /**
     * Adds a job to the store
     */
    public async add(job: Job<any>): Promise<void> {
        await this.jobStore.save(job);
    }

    private async runLoop() {
        try {
            const includeHeavyWeight = this.heavyWeightJobCount < this.heavyWeightJobLimit;
            const jobsToRun = await this.jobStore.getForRunningNow(includeHeavyWeight);

            for (const job of jobsToRun) {
                if (job.heavyWeight) {
                    this.heavyWeightJobCount++;
                }

                job.state = JobState.WAITING;
                job.message = "Waiting";
                await this.saveAndReportProgress(job);

                this.execute(job);
            }
        } catch (error) {
            console.error("Error in JobManager loop:", error);
        }
    }

    private async execute(job: Job<any>) {
        if (this.runningJobs.has(job.id)) {
            return;
        }

        const controller = new AbortController();
        this.runningJobs.set(job.id, { job, controller });
        const start = DateTime.now();

        try {
            if (!job.startTime) {
                job.startTime = start;
            }

            job.state = JobState.RUNNING;
            job.message = "Running";
            await this.saveAndReportProgress(job);

            await job.run(controller.signal);

            if (job.state === JobState.RUNNING) {
                job.state = JobState.SUCCESSFUL;
                job.message = "Success";
            }
        } catch (e: any) {
            if (job.state === JobState.RUNNING) {
                job.state = JobState.FAILED;
                job.message = `Failed: ${e.message}`;
            }
        } finally {
            this.runningJobs.delete(job.id);
            if (job.heavyWeight) {
                this.heavyWeightJobCount--;
            }

            const end = DateTime.now();
            if (isDone(job.state)) {
                job.endTime = end;
            }

            const diff = end.diff(start);
            job.duration = job.duration ? job.duration.plus(diff) : diff;

            await this.saveAndReportProgress(job);
        }
    }

    private async saveAndReportProgress(job: Job<any>) {
        await this.jobStore.save(job);
        this.reportProgress(job);
    }

    public reportProgress(job: Job<any>) {
        this.progressConsumer(job);
    }

    /**
     * Cancels a job. If force is true, bypasses cancelable check
     */
    private async _cancel(jobId: number, force: boolean): Promise<void> {
        const job = await this.jobStore.get(jobId);
        if (!job) {
            throw new Error(`Job with id ${jobId} not found`);
        }
        if (!job.cancelable && !force) {
            throw new Error(`Job with id ${jobId} is not cancelable`);
        }

        job.state = JobState.CANCELED;
        job.message = "Canceling";
        await this.jobStore.save(job);

        const runningJob = this.runningJobs.get(jobId);
        if (runningJob) {
            runningJob.job.state = JobState.CANCELED;
            runningJob.controller.abort();
        }
    }

    public async cancel(jobId: number): Promise<void> {
        await this._cancel(jobId, false);
    }

    /**
     * Cancels and deletes a job
     */
    public async remove(jobId: number): Promise<void> {
        await this._cancel(jobId, true);
        await this.jobStore.delete(jobId);
    }

    /**
     * Stops the manager and intervals
     */
    public stop(): void {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            console.info("JobRunner terminated");
        }
    }
}