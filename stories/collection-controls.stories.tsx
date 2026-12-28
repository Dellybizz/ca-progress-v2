import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { CollectionPagination, CollectionViewSwitch } from "../components/ui/collection-controls";

function Example() {
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const [page, setPage] = useState(1);
  return <div className="ca:grid ca:gap-4">
    <CollectionViewSwitch layout={layout} onChange={setLayout}/>
    <CollectionPagination page={page} pageCount={3} onChange={setPage}/>
  </div>;
}
const meta = { title: "UI/Collection controls", component: Example } satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Navigate: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const view = canvas.getByRole("switch", { name: "List view" });
    await expect(view).toHaveAttribute("aria-checked", "false");
    await userEvent.click(view);
    await expect(view).toHaveAttribute("aria-checked", "true");
    await expect(canvas.getByRole("button", { name: "Previous" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("Page 2 of 3");
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await expect(canvas.getByRole("button", { name: "Next" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Previous" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("Page 2 of 3");
  },
};
