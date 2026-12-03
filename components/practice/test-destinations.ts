import type { IconName } from "@/components/ui/icon";

export const testTypes = [
  {id:"quick",label:"Quick Tests",icon:"timer",detail:"Published chapter tests up to 30 minutes"},
  {id:"chapter",label:"Chapter Tests",icon:"book",detail:"Focus on a single chapter"},
  {id:"multiple",label:"Multiple Chapter Tests",icon:"layers",detail:"Subject tests spanning multiple chapters"},
  {id:"mock",label:"Full Syllabus Mocks",icon:"tests",detail:"Browse published mock examinations"},
  {id:"pyq",label:"Previous Year Question Papers",icon:"clock",detail:"Open original examination papers"},
  {id:"rtp",label:"RTP & MTP",icon:"list",detail:"Browse revision and mock test papers"},
  {id:"custom",label:"Custom Tests",icon:"settings",detail:"Open your personalised revision test options"},
  {id:"live",label:"Scheduled Tests & Live Mocks",icon:"calendar",detail:"View scheduled events and register"},
] as const satisfies readonly {id:string;label:string;icon:IconName;detail:string}[];

export const testNavigation = [
  ["", "Test Centre"], ["custom","Create Test"], ["pyq","Previous Year Papers"], ["rtp","RTP & MTP"],
  ["mock","Mock Test Series"], ["live","Upcoming Examinations"], ["results","My Results"], ["history","Test History"],
] as const;

export const testCentreHref = (view = "") => view ? `/practice/tests?view=${view}` : "/practice/tests";
