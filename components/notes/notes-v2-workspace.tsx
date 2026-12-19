// Keep the original same-origin editor base, storage, cloud backup and service-worker scope.
export function NotesV2Workspace({source}:{source:string}){
 return <section className="notes-v2-workspace" aria-label="CA Progress Notes"><iframe title="CA Progress Notes editor" src={source} allow="fullscreen; clipboard-read; clipboard-write" allowFullScreen/></section>;
}
