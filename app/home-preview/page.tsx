import type { Metadata } from "next";
import { PublicShowcase, type ShowcaseCatalog, type ShowcaseResource } from "@/components/public/public-showcase";
import { getAcademicCatalog } from "@/lib/academic/query";
import { getIcaiPublicCatalog } from "@/lib/icai/query";

export const metadata: Metadata = {
  title: "Homepage V2 preview | CA Progress",
  description: "Explore a demonstration of the connected CA Progress study workspace.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const materialKinds: Record<string, string> = { question_paper: "PYQ", suggested_answer: "Suggested answers", rtp: "RTP", mtp: "MTP", study_material: "Study material" };

export default async function HomePreviewPage() {
  const catalogs: ShowcaseCatalog[] = [];
  for (const level of ["foundation", "intermediate", "final"]) {
    try {
      const catalog = await getAcademicCatalog({ level, group: "all" });
      if (catalog.selectedLevel.code !== level) continue;
      catalogs.push({
        level, name: catalog.selectedLevel.name,
        groups: catalog.groups.map(g => ({ id: g.id, name: g.name })),
        subjects: catalog.subjects.filter(s => s.version.status === "published").map(s => ({
          id: s.id, title: s.title, groupId: s.groupId,
          chapters: s.chapters.map(c => ({
            id: c.id, title: c.title, number: String(c.number),
            units: c.topics.map((t, i) => ({ id: t.id, title: t.title, number: t.kind === "accounting_standard" ? String(t.unitNumber ?? c.number) : String(c.number) + "." + String(t.unitNumber ?? i + 1) })),
          })),
        })),
      });
    } catch { /* The preview displays an unavailable state instead of inventing syllabus content. */ }
  }
  let resources: ShowcaseResource[] = [];
  try {
    const catalog = await getIcaiPublicCatalog();
    resources = catalog.resources.filter(r => materialKinds[r.type] && r.officialUrl.startsWith("https://")).map(r => ({
      id: r.id, kind: materialKinds[r.type], title: r.title, levels: r.levelCodes, subjects: r.subjects.map(s => s.title), attempts: r.attemptKeys, url: r.officialUrl,
    }));
  } catch { /* The full library remains accessible when the public catalogue is unavailable. */ }
  return <PublicShowcase catalogs={catalogs} resources={resources} />;
}
