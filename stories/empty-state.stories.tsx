import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { EmptyState } from "../components/ui/empty-state";
import { Button } from "../components/ui/button";
const meta={title:"Feedback/Empty state",component:EmptyState,args:{title:"No study sessions",description:"Start a study session to track progress.",action:<Button>Start session</Button>}} satisfies Meta<typeof EmptyState>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Compact:Story={args:{compact:true}};
