import type { D1DatabaseLike } from "@/lib/data/d1/client";

export function createStudentAnalytics(options: { db: D1DatabaseLike; now?: () => number }): {
  readActivity(actor: { id: string }, options?: {
    ruleRevision?: number;
    currentPins?: Record<string, number> | null;
    mode?: "practice" | null;
    timezone?: string;
  }): Promise<{
    practice: { uniqueQuestionsAttempted: number; mcqAccuracy: number | null };
    practiceStreak?: number | null;
    questions: Array<{
      questionId: string;
      revision: number;
      lastAttemptAt: number | null;
      dueAt: number | null;
      status: string;
    }>;
  }>;
};
