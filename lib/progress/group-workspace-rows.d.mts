import type { ProgressChapter } from "./types";
export function groupWorkspaceRows(rows: readonly ProgressChapter[], sectionTitle: (subject: string, key: string | null) => string | null): {
  title: string;
  sections: { title: string | null; chapters: ProgressChapter[] }[];
}[];
