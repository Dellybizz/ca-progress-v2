export function chooseWeightedPaper<T extends {id:string;marksHalf:number;chapter:string;sourceType:string|null;priorityScore:number|null}>(
  candidates:T[], edges:[string,string][], marksHalf:number, chapters:string[], targets:Record<string,number>, seed:number
):T[];
