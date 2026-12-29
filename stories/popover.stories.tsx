import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Menu } from "../components/ui/popover";
import { Button } from "../components/ui/button";
const meta={title:"Overlays/Menu",component:Menu,args:{label:"File actions",trigger:({open,toggle,controlsId,onKeyDown})=><Button aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onKeyDown={onKeyDown} onClick={toggle}>File actions</Button>,items:[{id:"open",label:"Open",onSelect:fn()},{id:"rename",label:"Rename",onSelect:fn()},{id:"delete",label:"Delete",disabled:true,onSelect:fn()}]}} satisfies Meta<typeof Menu>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={play:async ({canvasElement,args})=>{const canvas=within(canvasElement);const trigger=canvas.getByRole("button",{name:"File actions"});trigger.focus();await userEvent.keyboard("{ArrowDown}");await waitFor(()=>expect(canvas.getByRole("menuitem",{name:"Open"})).toHaveFocus());await userEvent.keyboard("r");await expect(canvas.getByRole("menuitem",{name:"Rename"})).toHaveFocus();await userEvent.keyboard("{Home}");await expect(canvas.getByRole("menuitem",{name:"Delete"})).toBeDisabled();await userEvent.keyboard("{Enter}");await expect(args.items[0].onSelect).toHaveBeenCalledTimes(1);}};

 
export const DismissalAndFocus: Story = {
  render: args => <div className="ca:grid ca:gap-4"><input aria-label="Outside input"/><Menu {...args}/><Button>Next action</Button></div>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "File actions" });
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(canvas.getByRole("menuitem", { name: "Open" })).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(canvas.queryByRole("menu")).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();
    await userEvent.click(trigger);
    await waitFor(() => expect(canvas.getByRole("menu")).toBeVisible());
    await userEvent.click(trigger);
    await waitFor(() => expect(canvas.queryByRole("menu")).not.toBeInTheDocument());
    await userEvent.click(trigger);
    await waitFor(() => expect(canvas.getByRole("menu")).toBeVisible());
    const outside = canvas.getByRole("textbox", { name: "Outside input" });
    await userEvent.click(outside);
    await waitFor(() => expect(canvas.queryByRole("menu")).not.toBeInTheDocument());
    await expect(outside).toHaveFocus();
    await userEvent.type(outside, "Still focused");
    await expect(outside).toHaveValue("Still focused");
  },
};


export const RapidReopen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "File actions" });
    const root = canvasElement.ownerDocument.documentElement;
    const reduced = root.dataset.reduceMotion === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const micro = root.style.getPropertyValue("--motion-micro");
    if (!reduced) root.style.setProperty("--motion-micro", "450ms");
    try {
      await userEvent.click(trigger);
      const initial = canvas.getByRole("menu", { name: "File actions" });
      await waitFor(() => expect(getComputedStyle(initial).opacity).toBe("1"));
      await expect(getComputedStyle(initial).translate).toBe("none");
      await userEvent.keyboard("{Escape}");
      await expect(trigger).toHaveFocus();
      await expect(canvas.queryByRole("menu")).not.toBeInTheDocument();
      if (!reduced) {
        await expect(initial).toHaveAttribute("inert");
        await expect(initial).toHaveAttribute("data-state", "closed");
      }
      await userEvent.keyboard("{ArrowDown}");
      await waitFor(() => expect(canvas.getByRole("menuitem", { name: "Open" })).toHaveFocus());
      await expect(canvas.getAllByRole("menu")).toHaveLength(1);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(canvas.queryByRole("menu")).not.toBeInTheDocument());
    } finally {
      if (micro) root.style.setProperty("--motion-micro", micro);
      else root.style.removeProperty("--motion-micro");
    }
  },
};
