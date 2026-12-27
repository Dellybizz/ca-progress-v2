import { LoadingRegion } from "@/components/ui/skeleton";
import styles from "./preview.module.css";

export default function CommunityPreviewLoading() {
  return (
    <LoadingRegion label="Loading Community chats" className={`${styles.workspace} ${styles.loadingWorkspace}`}>
      <aside className={styles.sidebar} aria-hidden="true">
        <header className="phase10-chat-sidebar-head"><h1>Chats</h1></header>
        <div className={styles.sidebarSkeleton}>
          {Array.from({ length: 6 }, (_, index) => <div key={index}><span /><span /></div>)}
        </div>
      </aside>
      <div className={styles.chatSkeleton} aria-hidden="true">
        <div><span /><span /><span /><span /></div>
      </div>
    </LoadingRegion>
  );
}
