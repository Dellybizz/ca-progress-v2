import { academicCatalogue } from "@/lib/resources/academic-catalogue";
import type { Material } from "@/lib/resources/material-rows";

export async function GET() {
  try {
    const materials: Material[] = (await academicCatalogue()).map((item, index) => ({
      id: "demo-material-" + index,
      title: item.title, subject: item.subject, group: item.group, level: item.level,
      category: item.category, attempt: item.attempt, month: item.month, series: item.series, seriesLabel: item.seriesLabel,
      chapters: [], topics: [],
      paper: item.paper ? { view: "demo-paper-" + index, download: null, original: null } : null,
      answers: item.answers.map((answer, position) => ({
        view: "demo-answer-" + index + "-" + position, download: null, original: null, label: answer.label,
      })),
    }));
    return Response.json(materials, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch {
    return Response.json(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
