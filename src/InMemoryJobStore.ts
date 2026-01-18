import { DateTime } from 'luxon';
import { Job } from './Job';
import { JobStore } from './JobStore';
import { JobState } from './JobState';

export class InMemoryJobStore implements JobStore {
    private jobs: Map<number, Job<any>> = new Map();
    private nextId: number = 1;

    async save(job: Job<any>): Promise<void> {
        if (job.id <= 0) {
            job.id = this.nextId++;
        }
        this.jobs.set(job.id, job);
    }

    async get(jobId: number): Promise<Job<any> | null> {
        return this.jobs.get(jobId) || null;
    }

    async getAll(): Promise<Job<any>[]> {
        return Array.from(this.jobs.values())
            .sort((a, b) => b.id - a.id);
    }

    async getForRunningNow(includeHeavyWeight: boolean): Promise<Job<any>[]> {
        const now = DateTime.now();
        return Array.from(this.jobs.values())
            .filter(j => j.state === JobState.INIT)
            .filter(j => !j.scheduledTime || j.scheduledTime <= now)
            .filter(j => !j.heavyWeight || includeHeavyWeight)
            .sort((a, b) => b.id - a.id);
    }

    async delete(jobId: number): Promise<void> {
        this.jobs.delete(jobId);
    }

    async count(): Promise<number> {
        return this.jobs.size;
    }
}