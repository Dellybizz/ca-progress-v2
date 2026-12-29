import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { VirtualList } from "../components/ui/virtual-list";

const items = Array.from({ length: 500 }, (_, index) => ({
  id: `version-${index + 1}`, name: `Resource version ${index + 1}`,
}));
const key = (item: typeof items[number]) => item.id;
function Example({ count = items.length }: { count?: number }) {
  return <VirtualList label="Resource versions" items={items.slice(0, count)} itemKey={key}
    className="ca:m-0 ca:list-none ca:p-0"
    renderItem={item => <a href={`#${item.id}`} className="ca:block ca:p-3">{item.name}</a>}/>;
}
const meta = { title: "Layout/Virtual list", component: Example } satisfies Meta<typeof Example>;
export default meta;

export const LargeCollection: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole("list", { name: "Resource versions", exact: true });
    const viewport = canvas.getByRole("region", { name: "Resource versions scroll area" });
    const visible = within(list);
    const first = visible.getByRole("link", { name: "Resource version 1", exact: true });
    const row = first.closest("li");
    await expect(row).toHaveAttribute("aria-setsize", "500");
    await expect(row).toHaveAttribute("aria-posinset", "1");
    await expect(visible.getAllByRole("listitem").length).toBeLessThan(35);
    first.focus();
    viewport.scrollTop = viewport.scrollHeight;
    await waitFor(() => expect(visible.getByRole("link", { name: "Resource version 500", exact: true })).toBeVisible());
    await expect(first).toHaveFocus();
    await userEvent.tab();
    await expect(visible.getByRole("link", { name: "Resource version 2", exact: true })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Show all items" }));
    await expect(visible.getAllByRole("listitem").length).toBe(500);
    await expect(canvas.getByRole("button", { name: "Return to windowed list" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Return to windowed list" }));
    await waitFor(() => expect(visible.getAllByRole("listitem").length).toBeLessThan(35));
  },
};

export const SmallCollection: StoryObj<typeof meta> = {
  args: { count: 12 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(12);
    await expect(canvas.queryByRole("button", { name: "Show all items" })).not.toBeInTheDocument();
  },
};
