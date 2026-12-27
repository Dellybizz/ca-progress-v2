import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "../components/ui/resizable";

function SplitPreview() {
  return <ResizablePanelGroup orientation="horizontal">
    <ResizablePanel defaultSize="40%" minSize="25%" maxSize="60%"><p>Sidebar</p></ResizablePanel>
    <ResizableHandle aria-label="Resize preview panels"/>
    <ResizablePanel minSize="40%"><p>Workspace</p></ResizablePanel>
  </ResizablePanelGroup>;
}

const meta = { title: "Application/Resizable panels", component: SplitPreview } satisfies Meta<typeof SplitPreview>;
export default meta;

export const Keyboard: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const separator = within(canvasElement).getByRole("separator", { name: "Resize preview panels" });
    const initial = Number(separator.getAttribute("aria-valuenow"));
    separator.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(Number(separator.getAttribute("aria-valuenow"))).toBeGreaterThan(initial));
    await userEvent.keyboard("{Home}");
    await waitFor(() => expect(separator.getAttribute("aria-valuenow")).toBe(separator.getAttribute("aria-valuemin")));
  },
};
