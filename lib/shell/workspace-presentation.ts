/** All full-page work surfaces use the same normal and expanded presentation. */
export function isFullSizeWorkspace(pathname:string,attempt?:string|null){
 return /^\/notes(?:\/[^/]+)?\/?$/.test(pathname)
  || /^\/resources\/(?:library\/[^/]+|[^/]+\/view)\/?$/.test(pathname)
  || /^\/practice\/session\/[^/]+\/?$/.test(pathname)
  || pathname==='/tests/centre'&&Boolean(attempt);
}
