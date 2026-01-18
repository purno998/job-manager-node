import { DateTime, Duration } from 'luxon';
import { Job } from './Job';
import { JobState } from './JobState';

export abstract class AbstractJob<R> implements Job<R> {
    public id: number = 0;
    public name: string = "";
    public description: string = "";
    public state: JobState = JobState.INIT;
    public message: string = "";
    public heavyWeight: boolean = false;
    public cancelable: boolean = false;
    public scheduledTime: DateTime | null = null;
    public startTime: DateTime | null = null;
    public endTime: DateTime | null = null;
    public duration: Duration | null = null;
    public result: R | null = null;

    public abstract run(signal?: AbortSignal): Promise<void>;
}