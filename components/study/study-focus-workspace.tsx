"use client";

import { useState } from "react";
import { focusReflectionPromptEnabled } from "@/components/preferences/focus-preferences";
import type { StudyPendingReflection, StudyReadyModel } from "@/lib/study/types";
import { StudyReflection } from "./study-reflection";
import { StudyTimer } from "./study-timer";

type PendingReview = { session: StudyPendingReflection; ready: boolean };

export function StudyFocusWorkspace({ model, initialSubjectId, initialChapterId, initialTaskId, redesign }: { model: StudyReadyModel; initialSubjectId?: string; initialChapterId?: string; initialTaskId?: string; redesign?: boolean }) {
  const [review, setReview] = useState<PendingReview | null>(null);

  const closeReview = () => {
    setReview(null);
  };

  return <>
    <div id="study-timer"><StudyTimer model={model} redesign={redesign} initialSubjectId={initialSubjectId} initialChapterId={initialChapterId} initialTaskId={initialTaskId} onReviewChange={(next) => setReview(next && focusReflectionPromptEnabled() ? next : null)}/></div>
    {review ? <StudyReflection session={review.session} ready={review.ready} onClose={closeReview}/> : null}
  </>;
}
