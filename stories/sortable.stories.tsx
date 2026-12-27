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
    const order = () => canvas.getAllByRole("listitem").map(row => row.textContent?.trim());
    const handle = canvas.getByRole("button", { name: "Reorder Accounting" });
    handle.focus();
    await userEvent.keyboard("[Space]");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("[Space]");
    await waitFor(() => expect(order()).toEqual(["⠿Law", "⠿Accounting", "⠿Tax"]));
    handle.focus();
    await userEvent.keyboard("[Space]");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(order()).toEqual(["⠿Law", "⠿Accounting", "⠿Tax"]));
  },
};
