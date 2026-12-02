import type { D1DatabaseLike } from "@/lib/data/d1/client";
export type PracticeSessionCard={id:string;state:string;created:string;chapter:string;subject:string|null;total:number;completed:number};
export type PracticeNoteCard={noteId:string|null;title:string;excerpt:string|null;updated:string;subject:string|null;chapter:string|null;
  marksHalf:number|null;questionId:string;revision:number|null;sessionId:string|null;ordinal:number|null;attachments:number;bookmarked:number};
export function readWorkspace(db:D1DatabaseLike,owner:string,view:"notes"|"history"):Promise<{sessions:PracticeSessionCard[];notes:PracticeNoteCard[]}>;
