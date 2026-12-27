import { LoadingRegion } from "@/components/ui/skeleton";
import '@/app/styles/notes-workspace.css';
export default function Loading(){return <div className="note-authoring-entry"><LoadingRegion className="note-loading-frame" label="Opening note"><div><span className="ui-skeleton"/></div><div/><section/></LoadingRegion></div>;}
