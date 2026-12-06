import { PracticeOverview } from "@/components/practice/overview";
import { UnifiedSetup } from "@/components/practice/unified-setup";
import { policies } from "@/lib/academic/assessment/policy-catalogue";
import { getBankContext } from "@/lib/academic/practice-bank/page-data";
import { getPracticeOverview } from "@/lib/academic/practice-overview";
import { getStudentContext } from "@/lib/academic/student-context";

export default async function PracticePage() {
  if (process.env.CA_UNIFIED_PRACTICE !== "1") return <PracticeOverview model={await getPracticeOverview()}/>;
  const [{facets,owner},context] = await Promise.all([getBankContext({}),getStudentContext()]);
  const subjects = facets.nodes.filter(node=>node.kind==="paper").flatMap(node=>{
    const policy = policies.find(item=>item.paperId===node.id);
    if (!policy) return [];
    const chapters = [...new Map(facets.nodes.filter(chapter=>chapter.kind==="chapter"&&chapter.path.includes(node.id))
      .map(chapter=>[chapter.id,{id:chapter.id,label:chapter.label}])).values()];
    return [{id:node.id,label:node.label,level:policy.levelId,chapters,
      chapterMarks:policy.modes.chapter.defaultMarks,chapterMinutes:policy.modes.chapter.defaultDurationMinutes,
      minChapters:policy.modes.custom.minChapterCount,maxChapters:policy.modes.custom.maxChapterCount}];
  });
  return <UnifiedSetup subjects={subjects} initialLevel={context.selection?.level??"intermediate"} signedIn={Boolean(owner)}/>;
}
