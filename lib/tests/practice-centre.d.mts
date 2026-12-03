export const catalogueKinds: Record<string,string>;
export type CentreData = {
  stats: {taken:number;average:number|null;best:number|null}|null;
  recent: {id:string;title:string;kind:string;submitted_at:number;score:number|null;possible:number|null;embargoed:number}[];
  resume: {id:string;title:string;deadline:number}|null;
  upcoming: {id:string;title:string;duration:number;starts_at:number;marks_half:number|null}|null;
  catalogue: {id:string;title:string;duration:number}[];
};
export function readPracticeCentre(db: unknown, options:{user:string|null;level:string;view:string;now?:number}):Promise<CentreData>;
