import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SortableGroup, SortableRow } from "../components/ui/sortable";
import { SortableExample } from "../app/(student)/design-system-test/sortable-example";

const meta = {
  title: "Interactions/Sortable topics",
  component: SortableExample,
  subcomponents: { SortableGroup, SortableRow },
} satisfies Meta<typeof SortableExample>;
export default meta;

export const Keyboard: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const order = () => canvas.getAllByRole("listitem").map(row => row.querySelector("[data-topic-label]")?.textContent);
    const handle = canvas.getByRole("button", { name: "Reorder Accounting" });
    handle.focus();
    await userEvent.keyboard("[Space]");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("[Space]");
    await waitFor(() => expect(order()).toEqual(["Law", "Accounting", "Tax"]));
    handle.focus();
    await userEvent.keyboard("[Space]");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(order()).toEqual(["Law", "Accounting", "Tax"]));
  },
};

export const NonDragControls: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const order = () => canvas.getAllByRole("listitem").map(row => row.querySelector("[data-topic-label]")?.textContent);
    await expect(canvas.getByRole("button", {name:"Move Accounting up"})).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", {name:"Move Accounting down"}));
    await expect(order()).toEqual(["Law","Accounting","Tax"]);
    await userEvent.click(canvas.getByRole("button", {name:"Move Accounting up"}));
    await expect(order()).toEqual(["Accounting","Law","Tax"]);
  },
};

export const MouseDrop: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const order = () => canvas.getAllByRole("listitem").map(row => row.querySelector("[data-topic-label]")?.textContent);
    const handle = canvas.getByRole("button", { name: "Reorder Accounting" });
    const center = (element: Element) => { const box = element.getBoundingClientRect(); return { x: box.left + box.width/2, y: box.top + box.height/2 }; };
    const start = center(handle);
    const target = center(canvas.getByRole("button", { name: "Reorder Law" }));
    const send = (element: EventTarget, type: string, x: number, y: number, buttons: number) => element.dispatchEvent(new MouseEvent(type, {bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,buttons}));
    const doc = canvasElement.ownerDocument;
    send(handle,"mousedown",start.x,start.y,1);
    send(doc,"mousemove",start.x,start.y+10,1);
    await waitFor(()=>expect(handle).toHaveAttribute("aria-pressed","true"));
    send(doc,"mousemove",target.x,target.y,1);
    await waitFor(()=>expect(doc.body.textContent).toContain("Reorder Accounting over Reorder Law."));
    send(doc,"mouseup",target.x,target.y,0);
    await waitFor(()=>expect(order()).toEqual(["Law","Accounting","Tax"]));
    const next = center(handle);
    send(handle,"mousedown",next.x,next.y,1);
    send(doc,"mousemove",next.x,next.y+10,1);
    await waitFor(()=>expect(handle).toHaveAttribute("aria-pressed","true"));
    send(doc,"mousemove",-100,-100,1);
    // A second movement lets collision processing settle before releasing.
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    send(doc,"mouseup",-100,-100,0);
    await waitFor(()=>expect(handle).not.toHaveAttribute("aria-pressed","true"));
    await expect(order()).toEqual(["Law","Accounting","Tax"]);
  },
};
