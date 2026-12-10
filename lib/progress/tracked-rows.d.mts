import type {ProgressChapter} from "./types";
export function trackableRows(parents:ProgressChapter[],units:ProgressChapter[]):ProgressChapter[];
export function summarizeTrackedRows(rows:ProgressChapter[],subject?:string,group?:string):{total:number;completed:number;revision1:number;test1:number};
