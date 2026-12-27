import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Avatar } from "../components/ui/avatar";
const meta={title:"Foundation/Avatar",component:Avatar,args:{name:"Sample Student",size:36}} satisfies Meta<typeof Avatar>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Initials:Story={};
export const SingleInitial:Story={args:{firstInitialOnly:true}};
