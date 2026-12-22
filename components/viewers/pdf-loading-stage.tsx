import {ViewerIcon,type ViewerIconName} from './viewer-icon';

function Slot({name}:{name:ViewerIconName}){
 return <span className="ca-pdf-loading-slot"><ViewerIcon name={name}/></span>;
}

/** Match the upstream vertical bar: 16px inset, 32px buttons, 8px section gaps. */
export function PdfLoadingStage({canManage=false,contextual=true}:{canManage?:boolean;contextual?:boolean}){
 return <div className="ca-pdf-loading" role="status" aria-label="Loading PDF">
  <aside className="ca-pdf-loading-sidebar" aria-hidden="true">
   <div className="ca-pdf-loading-start">
    {!contextual&&<><Slot name="menu"/><span className="ca-pdf-loading-divider"/></>}
    <Slot name="sidebar"/><Slot name="viewSettings"/>
    <span className="ca-pdf-loading-divider"/>
    <div className="ca-pdf-loading-zoom"><span className="ca-pdf-loading-percent">100%</span><Slot name="chevronDown"/><Slot name="zoomOut"/><Slot name="zoomIn"/></div>
    <span className="ca-pdf-loading-divider"/><Slot name="hand"/><Slot name="pointer"/>
   </div>
   {canManage&&<><div className="ca-pdf-loading-center"><Slot name="eye"/><Slot name="pencilMarker"/><Slot name="polygon"/><Slot name="plus"/></div><div className="ca-pdf-loading-end">{!contextual&&<Slot name="search"/>}<Slot name="message"/></div></>}
   {!canManage&&!contextual&&<div className="ca-pdf-loading-end"><Slot name="search"/></div>}
  </aside>
  <div className="ca-pdf-loading-canvas"><span className="ca-photo-v2-spinner" aria-hidden="true"/></div>
 </div>;
}
