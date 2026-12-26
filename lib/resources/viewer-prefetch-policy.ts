/** Limit speculative work only. Explicit opens always use the normal viewer path. */
export function canPrefetchViewer(){
 const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
 return document.visibilityState==='visible'&&navigator.onLine&&!connection?.saveData&&
  !['slow-2g','2g','3g'].includes(connection?.effectiveType??'');
}
