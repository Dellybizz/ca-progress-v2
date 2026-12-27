import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { Toast } from "../components/ui/toast";
const meta={title:"Feedback/Toast",component:Toast,args:{title:"Changes saved",description:"Your study preferences are up to date.",tone:"success",onDismiss:fn()}} satisfies Meta<typeof Toast>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Success:Story={play:async ({canvasElement,args})=>{await userEvent.click(within(canvasElement).getByRole("button",{name:"Dismiss notification"}));await expect(args.onDismiss).toHaveBeenCalledTimes(1);}};
export const Neutral:Story={args:{tone:"neutral",title:"Study reminder"}};
export const Danger:Story={args:{tone:"danger",title:"Save failed",description:"Try again."}};
