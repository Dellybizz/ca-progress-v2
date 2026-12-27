import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { Menu } from "../components/ui/popover";
import { Button } from "../components/ui/button";
const meta={title:"Overlays/Menu",component:Menu,args:{label:"File actions",trigger:({open,toggle,controlsId})=><Button aria-expanded={open} aria-controls={controlsId} onClick={toggle}>File actions</Button>,items:[{id:"open",label:"Open",onSelect:fn()},{id:"rename",label:"Rename",onSelect:fn()},{id:"delete",label:"Delete",disabled:true,onSelect:fn()}]}} satisfies Meta<typeof Menu>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={play:async ({canvasElement,args})=>{const canvas=within(canvasElement);await userEvent.click(canvas.getByRole("button",{name:"File actions"}));await expect(canvas.getByRole("menuitem",{name:"Delete"})).toBeDisabled();await userEvent.click(canvas.getByRole("menuitem",{name:"Open"}));await expect(args.items[0].onSelect).toHaveBeenCalledTimes(1);}};
