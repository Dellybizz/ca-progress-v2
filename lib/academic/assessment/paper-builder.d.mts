export const builderKinds: string[];
export const answeringModes: Record<string,string>;
export type BuilderConfig={kind:string;mode:string;evaluation:string;durationMinutes:number;marksHalf:number;count:number};
export function builderConfig(raw:Record<string,unknown>):BuilderConfig;
export function choosePaper<T extends {id:string;marksHalf:number;chapter?:string}>(candidates:T[],edges:[string,string][],config:{count:number|null;marksHalf:number},chapters?:string[]):T[];
export function paperTemplate(config:BuilderConfig):BuilderConfig & {selectionVersion:number};
