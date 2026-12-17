import type {ManagerQuery} from './workspace-foundation';
type FolderSort=Pick<ManagerQuery,'sort'|'secondary'|'direction'>;
type StorageLike=Pick<Storage,'getItem'|'setItem'>;
const sorts=['name','modified','size','type'];
const key=(scope:string,folder:string)=>scope+':folder-sort:'+encodeURIComponent(folder);
export function readFolderSort(scope:string,folder:string,storage?:StorageLike):FolderSort|undefined{
 try{const value=JSON.parse((storage??localStorage).getItem(key(scope,folder))??'null');
  if(value&&sorts.includes(value.sort)&&['none',...sorts].includes(value.secondary)&&['asc','desc'].includes(value.direction))return {sort:value.sort,secondary:value.secondary,direction:value.direction};
 }catch{}return undefined;
}
export function saveFolderSort(scope:string,folder:string,query:FolderSort,storage?:StorageLike){
 try{(storage??localStorage).setItem(key(scope,folder),JSON.stringify({sort:query.sort,secondary:query.secondary,direction:query.direction}));}catch{}
}
