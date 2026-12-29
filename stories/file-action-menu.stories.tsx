import { AnimatePresence } from "motion/react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { FileActionMenu } from "../components/resources/file-action-menu";
import { Button } from "../components/ui/button";

function Example(){
 const [open,setOpen]=useState<{anchor:HTMLButtonElement;x:number;y:number}|null>(null);
 return <><input aria-label="Outside file menu"/><Button aria-controls={open?"sample-menu":undefined} aria-expanded={Boolean(open)} onClick={event=>{const anchor=event.currentTarget;const pos=anchor.getBoundingClientRect();setOpen(open?null:{anchor,x:pos.left,y:pos.top});}}> File actions</Button>
 <AnimatePresence initial={false}>{open?<FileActionMenu key="file-actions" id="sample-menu" anchor={open.anchor} x={open.x} y={open.y} actions={[{id:"open",label:"Open",execute:()=>{}},{id:"copy",label:"Copy",execute:()=>{}},{id:"trash",label:"Trash",disabled:true,execute:()=>{}}]} onClose={restore=>{if(restore)open.anchor.focus();setOpen(null);}}/>:null}</AnimatePresence></>;
}
const meta={title:"Overlays/File action menu",component:Example} satisfies Meta<typeof Example>;
export default meta;
export const Dismissal:StoryObj<typeof meta>={
 play:async({canvasElement})=>{
  const canvas=within(canvasElement),body=within(canvasElement.ownerDocument.body);
  const trigger=canvas.getByRole("button",{name:"File actions"});
  await userEvent.click(trigger);
  await waitFor(()=>expect(body.getByRole("menuitem",{name:"Open"})).toHaveFocus());
  await userEvent.keyboard("{ArrowDown}");
  await expect(body.getByRole("menuitem",{name:"Copy"})).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  await waitFor(()=>expect(body.queryByRole("menu")).not.toBeInTheDocument());
  await expect(trigger).toHaveFocus();
  await userEvent.click(trigger);
  await waitFor(()=>expect(body.getByRole("menu")).toBeVisible());
  const outside=canvas.getByRole("textbox",{name:"Outside file menu"});
  await userEvent.click(outside);
  await waitFor(()=>expect(body.queryByRole("menu")).not.toBeInTheDocument());
  await expect(outside).toHaveFocus();
 }
};
