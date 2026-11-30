import Link from "next/link";
import { LoginRequired } from "@/components/auth/login-required";
import { PageHeader } from "@/components/ui/page-header";
import type { StudyPageModel } from "@/lib/study/types";
import styles from "./study-preview.module.css";
import { StudyFocusWorkspace } from "./study-focus-workspace";

export function StudyPage({ model, initialSubjectId = null, initialChapterId = null, initialTaskId = null, redesign = false }: { model: StudyPageModel; initialSubjectId?: string | null; initialChapterId?: string | null; initialTaskId?: string | null; redesign?: boolean }) {
  if (model.mode === "guest") {
    return (
      <div className="phase6-page study-page">
        <PageHeader preview={false} eyebrow="Focus" title="Focus without losing your rhythm." description="Explore Focus as a guest. Sign in when you want to start a timer and save sessions to your account." />
        <LoginRequired next={redesign ? "/study/preview" : "/study"} title="Sign in to start and save study sessions"/>
      </div>
    );
  }

  if (model.mode === "setup") {
    return (
      <div className="phase6-page study-page">
        <PageHeader
          preview={false}
          eyebrow="Focus"
          title={`Set up Focus, ${model.viewerName}.`}
          description="Choose your CA level, group and attempt first so sessions can be linked to the right subjects."
        />
        <Link href="/settings/profile" className="ui-button ui-button--primary">Complete study setup</Link>
      </div>
    );
  }

  return (
    <div className={redesign ? styles.page : "phase6-page study-page academic-index-study"}>
      {redesign && <header className={styles.header}>
        <h1 className="sr-only">Study</h1>
        <nav aria-label="Study shortcuts">
          <Link className="ui-button ui-button--secondary" href="/planner/today-preview">Today’s plan</Link>
          <Link className="ui-button ui-button--secondary" href="/activity">Study activity</Link>
        </nav>
      </header>}
      <StudyFocusWorkspace model={model} redesign={redesign} initialSubjectId={initialSubjectId ?? undefined} initialChapterId={initialChapterId ?? undefined} initialTaskId={initialTaskId ?? undefined}/>
    </div>
  );
}
