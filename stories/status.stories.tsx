import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatusState } from "../components/ui/status-state";
import { Button } from "../components/ui/button";
const meta={title:"Feedback/Status state",component:StatusState,args:{state:"error",title:"Unable to load resources",description:"Check the connection and try again.",action:<Button>Retry</Button>}} satisfies Meta<typeof StatusState>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Error:Story={};
export const Offline:Story={args:{state:"offline",title:"You're offline"}};
export const Stale:Story={args:{state:"stale",title:"Update available"}};
