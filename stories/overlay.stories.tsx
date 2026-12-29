import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within, waitFor } from "storybook/test";
import { useState } from "react";
import { checkAccessibility } from "./check-accessibility";
import { Modal, Drawer, BottomSheet } from "../components/ui/overlay";
import { Button } from "../components/ui/button";
import { Menu } from "../components/ui/popover";
import { Input } from "../components/ui/input";
function Example({kind="modal"}:{kind?:"modal"|"drawer"|"sheet"}) {
  const [open,setOpen]=useState(false);
  const Overlay=kind==="modal"?Modal:kind==="drawer"?Drawer:BottomSheet;
  return <><Button onClick={()=>setOpen(true)}>Open dialog</Button><Overlay title="Study preferences" description="Set how many hours you plan to study." open={open} onClose={()=>setOpen(false)}><Button asChild disabled><a href="#unavailable">Unavailable link</a></Button><Input label="Study target" name="target" type="number" defaultValue="4"/><Button onClick={()=>setOpen(false)}>Done</Button></Overlay></>;
}
const meta={title:"Overlays/Dialog, drawer and bottom sheet",component:Example,args:{kind:"modal"}} satisfies Meta<typeof Example>;
export default meta;
type Story=StoryObj<typeof meta>;
const play: NonNullable<Story["play"]> = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const open = canvas.getByRole("button", { name: "Open dialog" });
  open.focus();
  await userEvent.keyboard("{Enter}");
  const dialog = await body.findByRole("dialog", { name: "Study preferences" });
  await expect(dialog).toHaveStyle({ animationName: "ui-dialog-enter" });
  await expect(dialog).toHaveAccessibleDescription("Set how many hours you plan to study.");

  // Measure contrast once the overlay fade and panel entrance have finished.
  const animations = [...dialog.getAnimations(), ...(dialog.parentElement?.getAnimations() ?? [])];
  await Promise.allSettled(animations.map(animation => animation.finished));
  await checkAccessibility(dialog);

  await userEvent.tab();
  await expect(body.getByRole("spinbutton", { name: "Study target" })).toHaveFocus();
  const root = canvasElement.ownerDocument.documentElement;
  const reduced = root.dataset.reduceMotion === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fast = root.style.getPropertyValue("--motion-fast");
  if (!reduced) root.style.setProperty("--motion-fast", "450ms");
  try {
    await userEvent.keyboard("{Escape}");
    if (!reduced) {
      await expect(dialog).toHaveAttribute("data-state", "closed");
      await expect(dialog.querySelector(".ui-dialog__body")).toHaveAttribute("inert");
      await expect(dialog).toHaveStyle({ animationName: "ui-dialog-exit" });
    }
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
  } finally {
    if (fast) root.style.setProperty("--motion-fast", fast);
    else root.style.removeProperty("--motion-fast");
  }
  await waitFor(() => expect(open).toHaveFocus());
};

export const Dialog:Story={play};
export const SideDrawer:Story={args:{kind:"drawer"},play};
export const MobileSheet:Story={args:{kind:"sheet"},globals:{viewport:{value:"phone",isRotated:false}},play};

function NestedExample() {
  const [open, setOpen] = useState(false);
  return <><Button onClick={() => setOpen(true)}>Open parent</Button>
    <Modal title="Parent dialog" open={open} onClose={() => setOpen(false)}>
      <Menu label="Nested actions" trigger={({open, toggle, controlsId, onKeyDown}) => <Button aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onKeyDown={onKeyDown} onClick={toggle}>Nested actions</Button>}
        items={[{id:"one", label:"First action", onSelect: () => {}}]}/>
    </Modal></>;
}
export const NestedLayerDismissal: Story = {
  render: () => <NestedExample/>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const opener = canvas.getByRole("button", {name:"Open parent"});
    await userEvent.click(opener);
    const dialog = await body.findByRole("dialog", {name:"Parent dialog"});
    const trigger = within(dialog).getByRole("button", {name:"Nested actions"});
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(within(dialog).getByRole("menuitem", {name:"First action"})).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(dialog).queryByRole("menu")).not.toBeInTheDocument());
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog", {name:"Parent dialog"})).not.toBeInTheDocument());
    await expect(opener).toHaveFocus();
  },
};
