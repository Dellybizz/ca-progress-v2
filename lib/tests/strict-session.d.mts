export const databaseClock:string;
export function finalizeExpiredExams(db:{prepare(sql:string):{bind(...values:unknown[]):{run():Promise<unknown>}}},owner?:string|null,attemptId?:string|null):Promise<unknown>;
export function hasRecoveredDraft(value:unknown,revision:number):value is {revision:number;answers:Record<string,string>};
export function remainingSeconds(deadline:number,serverAt:number,elapsed:number):number;
