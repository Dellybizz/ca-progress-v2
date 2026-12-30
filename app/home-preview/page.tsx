import type { Metadata } from "next";
import { PublicShowcase, type ShowcaseCatalog, type ShowcaseResource } from "@/components/public/public-showcase";
import { getAcademicCatalog } from "@/lib/academic/query";
import { academicCatalogue } from "@/lib/resources/academic-catalogue";

export const metadata: Metadata = {
  title: "Homepage V2 preview | CA Progress",
  description: "Explore a demonstration of the connected CA Progress study workspace.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function HomePreviewPage() {
  const catalogs: ShowcaseCatalog[] = [];
  for (const level of ["foundation", "intermediate", "final"]) {
    try {
      const catalog = await getAcademicCatalog({ level, group: "all" });
      if (catalog.selectedLevel.code !== level) continue;
      catalogs.push({
        level, name: catalog.selectedLevel.name,
        groups: catalog.groups.map(g => ({ id: g.id, name: g.name, code: g.code })),
        subjects: catalog.subjects.filter(s => s.version.status === "published").map(s => ({
          id: s.id, title: s.title, groupId: s.groupId, slug: s.slug,
          chapters: s.chapters.map(c => ({
            id: c.id, title: c.title, number: String(c.number), sectionKey: c.sectionKey,
            units: c.topics.map((t, i) => ({ id: t.id, title: t.title, number: t.kind === "accounting_standard" ? String(t.unitNumber ?? c.number) : String(c.number) + "." + String(t.unitNumber ?? i + 1) })),
          })),
        })),
      });
    } catch { /* The preview displays an unavailable state instead of inventing syllabus content. */ }
  }
  let resources: ShowcaseResource[] = [];
  try {
    const materials = await academicCatalogue();
    // Do not serialize viewer, cover, download or source URLs to the public demo.
    resources = materials.map((m, i) => ({
      id: "demo-material-" + i, title: m.title, subject: m.subject, group: m.group, level: m.level,
      category: m.category, attempt: m.attempt, month: m.month, series: m.series, seriesLabel: m.seriesLabel,
      chapters: [], topics: [],
      paper: m.paper ? { view: "demo-paper-" + i, download: null, original: null } : null,
      answers: m.answers.map((a, n) => ({ view: "demo-answer-" + i + "-" + n, download: null, original: null, label: a.label })),
    }));
  } catch { /* Preview remains usable without an available published catalogue. */ }
  return <PublicShowcase catalogs={catalogs} resources={resources} date={new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata",dateStyle:"short"}).format(new Date())} />;
}
