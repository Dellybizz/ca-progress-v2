type Pair={awarded:number;maximum:number};
type Line={questionId:string;questionRevision:number;method:string;awarded:number|null;maximum:number;attempted:boolean;subject?:string;chapter?:string};
type MetricsInput={id:string;number:number;level:string;format:string;mode:string;difficulty:string;maximum:number|null;score:number|null;
 submittedAt:number|null;startedAt:number|null;deadline:number;objective:Pair;written:Pair;lines:Line[]};
export function summarizeExams(attempts:MetricsInput[]):{
 cohorts:{key:string;trend:{id:string;date:number;percent:number;objective:number|null;written:number|null}[];average:number;best:number;improvement:number|null}[];
 evaluated:number;first:number;retakes:number;attempted:number;unattempted:number;elapsed:number;timeCount:number;
 chapters:{subject:string;chapter:string;earned:number;maximum:number;lost:number;omitted:number;questionId:string;revision:number}[];
 mistakes:{attemptId:string;subject:string;chapter:string;questionId:string;revision:number;lost:number;category:string}[];
};
