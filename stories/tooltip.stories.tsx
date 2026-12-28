import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../components/ui/button";
import { Tooltip } from "../components/ui/tooltip";

function Example() {
  return <div className="ca:flex ca:justify-end"><Tooltip label="Help for this action"><Button>Tooltip trigger</Button></Tooltip></div>;
}
const meta = { title: "Overlays/Tooltip", component: Example } satisfies Meta<typeof Example>;
export default meta;
export const Keyboard: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "Tooltip trigger" });
    const body = within(canvasElement.ownerDocument.body);
    trigger.focus();
    const tooltip = await body.findByRole("tooltip");
    await waitFor(() => expect(tooltip).toBeVisible());
    const bounds = tooltip.getBoundingClientRect();
    await expect(bounds.left).toBeGreaterThanOrEqual(0);
    await expect(bounds.right).toBeLessThanOrEqual(window.innerWidth);
    await expect(trigger).toHaveAccessibleDescription("Help for this action");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("tooltip")).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();
  },
};
 
export const Touch: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "Tooltip trigger" });
    const body = within(canvasElement.ownerDocument.body);
    trigger.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true }));
    trigger.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true }));
    trigger.dispatchEvent(new PointerEvent("pointerover", { pointerType: "mouse", bubbles: true }));
    trigger.focus();
    await expect(trigger).toHaveFocus();
    await expect(body.queryByRole("tooltip")).not.toBeInTheDocument();
    trigger.blur();
  },
};

export const HybridInput: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "Tooltip trigger" });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.hover(trigger);
    const hint = await body.findByRole("tooltip");
    await waitFor(()=>expect(hint).toBeVisible());
    trigger.dispatchEvent(new PointerEvent("pointerdown", {pointerType:"touch",bubbles:true}));
    await waitFor(()=>expect(body.queryByRole("tooltip")).not.toBeInTheDocument());
    await userEvent.unhover(trigger);
  },
};

export const ScrollDismissal: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "Tooltip trigger" });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.hover(trigger);
    await waitFor(() => expect(body.getByRole("tooltip")).toBeVisible());
    canvasElement.dispatchEvent(new Event("scroll"));
    await waitFor(() => expect(body.queryByRole("tooltip")).not.toBeInTheDocument());
    await userEvent.unhover(trigger);
  },
};
