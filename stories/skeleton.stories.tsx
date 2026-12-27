import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Skeleton } from "../components/ui/skeleton";
const meta={title:"Feedback/Skeleton",component:Skeleton,args:{width:"100%",height:16}} satisfies Meta<typeof Skeleton>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const LoadingCard:Story={render:()=> <div className="ca:grid ca:gap-3" role="status" aria-label="Loading study overview"><Skeleton width="60%" height={24}/><Skeleton/><Skeleton width="80%"/></div>};
