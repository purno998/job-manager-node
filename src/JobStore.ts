import { Job } from './Job';

export interface JobStore {
    save(job: Job<any>): Promise<void>;
    get(jobId: number): Promise<Job<any> | null>;
    delete(jobId: number): Promise<void>;
    getAll(): Promise<Job<any>[]>;
    getForRunningNow(includeHeavyWeight: boolean): Promise<Job<any>[]>;
    count(): Promise<number>;
}