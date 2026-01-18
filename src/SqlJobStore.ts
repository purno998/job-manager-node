import { Knex } from 'knex';
import { DateTime } from 'luxon';
import { JobStore } from './JobStore';
import { Job } from './Job';
import { JobState } from './JobState';

export class SqlJobStore implements JobStore {
    private db: Knex;
    private isTableCreated: boolean = false;

    constructor(db: Knex) {
        this.db = db;
    }

    private async ensureTable() {
        if (this.isTableCreated) return;

        const exists = await this.db.schema.hasTable('jobs');
        if (!exists) {
            await this.db.schema.createTable('jobs', (table) => {
                table.increments('id').primary(); // Maps to BIGINT AUTO_INCREMENT
                table.string('name', 255).nullable();
                table.string('state', 50).notNullable();
                table.timestamp('scheduled_time').nullable();
                table.string('implementation_class', 500).notNullable();
                table.smallint('heavy_weight').notNullable();
                table.text('job_json').notNullable();
            });
        }
        this.isTableCreated = true;
    }

    async save(job: Job<any>): Promise<void> {
        await this.ensureTable();

        // Prepare data for database
        const data = {
            name: job.name,
            state: job.state,
            scheduled_time: job.scheduledTime ? job.scheduledTime.toJSDate() : null,
            implementation_class: job.constructor.name,
            heavy_weight: job.heavyWeight ? 1 : 0,
            job_json: JSON.stringify(job)
        };

        if (job.id <= 0) {
            const [newId] = await this.db('jobs').insert(data);
            job.id = newId!;
        } else {
            await this.db('jobs').where('id', job.id).update(data);
        }
    }

    async get(jobId: number): Promise<Job<any> | null> {
        await this.ensureTable();
        const row = await this.db('jobs').where('id', jobId).first();
        return row ? this.deserializeJob(row) : null;
    }

    async getAll(): Promise<Job<any>[]> {
        await this.ensureTable();
        const rows = await this.db('jobs').orderBy('id', 'asc');
        return rows.map(row => this.deserializeJob(row));
    }

    async getForRunningNow(includeHeavyWeight: boolean): Promise<Job<any>[]> {
        await this.ensureTable();

        let query = this.db('jobs')
            .where('state', JobState.INIT)
            .andWhere((builder) => {
                builder.whereNull('scheduled_time')
                    .orWhere('scheduled_time', '<=', DateTime.now().toJSDate());
            });

        if (!includeHeavyWeight) {
            query = query.andWhere('heavy_weight', 0);
        }

        const rows = await query.orderBy('id', 'asc');
        return rows.map(row => this.deserializeJob(row));
    }

    async delete(jobId: number): Promise<void> {
        await this.ensureTable();
        await this.db('jobs').where('id', jobId).del();
    }

    async count(): Promise<number> {
        await this.ensureTable();
        const result = await this.db('jobs').count<{ count: number }>('* as count').first();
        return Number(result?.count || 0);
    }

    private deserializeJob(row: any): Job<any> {
        const jobData = JSON.parse(row.job_json);
        const job = jobData as Job<any>;

        job.id = row.id;
        // Convert ISO strings back to Luxon objects
        if (job.scheduledTime) job.scheduledTime = DateTime.fromISO(job.scheduledTime as any);
        if (job.startTime) job.startTime = DateTime.fromISO(job.startTime as any);
        if (job.endTime) job.endTime = DateTime.fromISO(job.endTime as any);

        return job;
    }
}