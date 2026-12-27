import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "../components/ui/badge";
const meta={title:"Feedback/Badge",component:Badge,args:{children:"In progress"}} satisfies Meta<typeof Badge>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Neutral:Story={};
export const Tones:Story={render:()=> <div className="ca:flex ca:flex-wrap ca:gap-2">{(["neutral","brand","success","warning","danger","info"] as const).map(tone=><Badge tone={tone} key={tone}>{tone}</Badge>)}</div>};
