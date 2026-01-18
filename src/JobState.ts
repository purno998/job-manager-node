export enum JobState {
    INIT = "INIT",
    WAITING = "WAITING",
    RUNNING = "RUNNING",
    PAUSED = "PAUSED",
    SUCCESSFUL = "SUCCESSFUL",
    FAILED = "FAILED",
    CANCELED = "CANCELED"
}

export function isDone(state: JobState): boolean {
    return [JobState.SUCCESSFUL, JobState.FAILED, JobState.CANCELED].includes(state);
}