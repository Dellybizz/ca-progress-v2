import type { IconName } from "@/components/ui/icon";

export const practiceDestinations = [
  { slug: "", label: "Classic Practice", icon: "chart", description: "Your practice activity" },
  { slug: "test-builder", label: "Test Builder", icon: "timer", description: "Start a full subject, chapter, or custom test" },
  { slug: "question-bank", label: "Question Bank", icon: "layers", description: "Find questions by subject and chapter" },
  { slug: "smart", label: "Smart Practice", icon: "sparkles", description: "Explore exam patterns and review due questions" },
  { slug: "tests", label: "Tests & Mocks", icon: "timer", description: "Open Test Centre and your test archive" },
  { slug: "revision", label: "My Revision", icon: "redo", description: "Review questions that are due" },
  { slug: "mistakes", label: "Mistake Book", icon: "alert", description: "Revisit objective errors and self-flagged written answers" },
  { slug: "performance", label: "Practice Performance", icon: "chart", description: "See your completion and evaluated accuracy" },
  { slug: "notes", label: "My Practice Notes", icon: "notes", description: "Find notes linked to your questions" },
  { slug: "bookmarks", label: "Bookmarked Questions", icon: "book", description: "Revisit questions you saved" },
  { slug: "history", label: "Practice History", icon: "clock", description: "See questions you have attempted" },
] as const satisfies readonly { slug: string; label: string; icon: IconName; description: string }[];

export const practiceHref = (slug: string) => slug ? `/practice/${slug}` : "/practice";
export const questionHref = (id: string, revision: number) =>
  `/resources/practice?${new URLSearchParams({ question: id, revision: String(revision) })}`;
export const insightsHref=(id:string,revision:number,target:string)=>
  `/practice/insights/${encodeURIComponent(id)}?${new URLSearchParams({revision:String(revision),target})}`;
