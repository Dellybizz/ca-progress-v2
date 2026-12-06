import { PracticeOverview } from "@/components/practice/overview";
import { getPracticeOverview } from "@/lib/academic/practice-overview";

export default async function PracticePage() {
  return <PracticeOverview model={await getPracticeOverview()}/>;
}
