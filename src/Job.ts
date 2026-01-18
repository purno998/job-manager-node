import { DateTime, Duration } from 'luxon';
import { JobState } from './JobState';

export interface Job<R> {
    id: number;
    name: string;
    description: string;
    state: JobState;
    message: string;
    heavyWeight: boolean;
    cancelable: boolean;
    scheduledTime: DateTime | null;
    startTime: DateTime | null;
    endTime: DateTime | null;
    duration: Duration | null;
    result: R | null;

    run(signal?: AbortSignal): Promise<void>;
}