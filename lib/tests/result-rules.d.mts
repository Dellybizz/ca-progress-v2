type Policy={mode:string;answers:string;resultAt?:number;answersAt?:number};
export function releaseGates(policy:Policy|undefined,manualAt:number|null,liveAt:number|null,isLive:boolean,now:number):{results:boolean;solutions:boolean};
export function objectiveAward(options:string[],key:string|null,response:string|undefined,maximum:number,penalty:number):number|null;
export function choiceExclusions(groups:{id:string;choose:number;itemKeys:string[]}[],lines:{key:string;attempted:boolean}[]):Map<string,'pending'|'excluded'>;
