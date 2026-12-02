import type { D1DatabaseLike } from "@/lib/data/d1/client";
type Score = {status:string;score:number|null;category:string|null;ruleRevision:number;contributions:{key:string;points:number}[]};
export type Insights = {
  question:{title:string;subject:string;chapter:string};
  applicability:string|null;target:string|null;
  scores:{priority:Score|null;difficulty:Score|null};
  metrics:{pyqAppearances:number;rtpAppearances:number;mtpAppearances:number;totalVerifiedOccurrences:number};
  sources:{id:string;sourceType:string;attempt:string|null;originalNumber:string;series:number|null}[];
  relations:{id:string;revision:number;kind:string;title:string;subject:string;total:number}[];
};
export function readStudentInsights(db:D1DatabaseLike,id:string,revision:number,target?:string):Promise<Insights|null>;
