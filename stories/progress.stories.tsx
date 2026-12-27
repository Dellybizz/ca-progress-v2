import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Progress } from "../components/ui/progress";
const meta={title:"Feedback/Progress",component:Progress,args:{value:64,label:"Chapter completion",showValue:true},argTypes:{value:{control:{type:"range",min:0,max:100}}}} satisfies Meta<typeof Progress>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Complete:Story={args:{value:100}};
export const NotStarted:Story={args:{value:0}};
export const InvalidRange: Story={args:{value:Number.NaN,max:0}};
