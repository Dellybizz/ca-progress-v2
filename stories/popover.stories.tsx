import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Menu } from "../components/ui/popover";
import { Button } from "../components/ui/button";
const meta={title:"Overlays/Menu",component:Menu,args:{label:"File actions",trigger:({open,toggle,controlsId,onKeyDown})=><Button aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onKeyDown={onKeyDown} onClick={toggle}>File actions</Button>,items:[{id:"open",label:"Open",onSelect:fn()},{id:"rename",label:"Rename",onSelect:fn()},{id:"delete",label:"Delete",disabled:true,onSelect:fn()}]}} satisfies Meta<typeof Menu>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={play:async ({canvasElement,args})=>{const canvas=within(canvasElement);const trigger=canvas.getByRole("button",{name:"File actions"});trigger.focus();await userEvent.keyboard("{ArrowDown}");await waitFor(()=>expect(canvas.getByRole("menuitem",{name:"Open"})).toHaveFocus());await userEvent.keyboard("r");await expect(canvas.getByRole("menuitem",{name:"Rename"})).toHaveFocus();await userEvent.keyboard("{Home}");await expect(canvas.getByRole("menuitem",{name:"Delete"})).toBeDisabled();await userEvent.keyboard("{Enter}");await expect(args.items[0].onSelect).toHaveBeenCalledTimes(1);}};
