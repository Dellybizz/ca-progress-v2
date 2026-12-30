// Keep the original same-origin editor base, storage, cloud backup and service-worker scope.
export function NotesV2Workspace({source,demo=false}:{source:string;demo?:boolean}){
 return <section className="notes-v2-workspace" aria-label="CA Progress Notes" data-public-notes-demo={demo||undefined}><iframe title="CA Progress Notes editor" src={source} name={demo?"ca-public-notes-demo":undefined} loading={demo?"lazy":undefined} sandbox={demo?"allow-scripts allow-same-origin":undefined} allow="fullscreen; clipboard-read; clipboard-write" allowFullScreen/></section>;
}
