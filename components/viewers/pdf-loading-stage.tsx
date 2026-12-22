import {ViewerIcon} from './viewer-icon';

/** Stable sidebar footprint while the real engine initializes. No simulated controls. */
export function PdfLoadingStage(){
 return <div className="ca-pdf-loading" role="status" aria-label="Loading PDF">
  <aside className="ca-pdf-loading-sidebar" aria-hidden="true">
   <ViewerIcon name="sidebar"/><ViewerIcon name="viewSettings"/>
   <span className="ca-pdf-loading-divider"/>
   <div className="ca-pdf-loading-zoom"><span>100%</span><ViewerIcon name="chevronDown"/><ViewerIcon name="zoomOut"/><ViewerIcon name="zoomIn"/></div>
   <span className="ca-pdf-loading-divider"/><ViewerIcon name="hand"/><ViewerIcon name="pointer"/>
  </aside>
  <div className="ca-pdf-loading-canvas"><span className="ca-photo-v2-spinner" aria-hidden="true"/></div>
 </div>;
}
