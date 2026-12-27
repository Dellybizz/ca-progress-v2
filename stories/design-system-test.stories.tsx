import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DesignSystemTest } from "../app/(student)/design-system-test/design-system-test";

const meta = { title: "Application/Design system test page", component: DesignSystemTest } satisfies Meta<typeof DesignSystemTest>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ExerciseSharedControls: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(canvas.getByRole("heading", { name: "Design system test" })).toBeVisible());
    await userEvent.click(canvas.getByRole("tab", { name: "Controls" }));
    const open = await canvas.findByRole("button", { name: "Open dialog" });
    open.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(body.getByRole("dialog", { name: "Sample dialog" })).toBeVisible());
    await expect(getComputedStyle(canvasElement.ownerDocument.body).overflowY).toBe("hidden");
    await userEvent.click(body.getByRole("button", { name: "Confirm sample action" }));
    await waitFor(() => expect(canvasElement.ownerDocument.body).not.toHaveAttribute("data-scroll-locked"));
    await waitFor(() => expect(open).toHaveFocus());
    await waitFor(() => expect(canvas.getByText("Sample action confirmed")).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Dismiss notification" }));
    await expect(canvas.queryByText("Sample action confirmed")).not.toBeInTheDocument();
    const filter = canvas.getByRole("textbox", { name: "Filter subjects" });
    filter.focus();
    await userEvent.keyboard("no match");
    await waitFor(() => expect(canvas.getByText("No matching subjects")).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(canvas.getByRole("list", { name: "Filtered subjects" })).toBeVisible());
    await userEvent.click(canvas.getByRole("tab", { name: "States" }));
    const state = await canvas.findByRole("combobox", { name: "Preview state" });
    await userEvent.selectOptions(state, "loading");
    await waitFor(() => expect(canvas.getByRole("status", { name: "Loading sample" })).toBeVisible());
    await userEvent.selectOptions(state, "error");
    await waitFor(() => expect(canvas.getByText("Sample load error")).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Restore sample" }));
    await waitFor(() => expect(canvas.getByRole("progressbar", { name: "Sample progress" })).toBeVisible());
    await userEvent.click(canvas.getByRole("tab", { name: "Layouts" }));
    const separator = await canvas.findByRole("separator", { name: "Resize sample panels" });
    const start = Number(separator.getAttribute("aria-valuenow"));
    separator.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(Number(separator.getAttribute("aria-valuenow"))).toBeGreaterThan(start));
    const scrollArea = canvas.getByRole("region", { name: "Sample scroll area" });
    await expect(getComputedStyle(scrollArea).overscrollBehaviorY).toBe("contain");
    scrollArea.scrollTop = scrollArea.scrollHeight;
    await waitFor(() => expect(scrollArea.scrollTop).toBeGreaterThan(0));
    const enter = canvas.getByRole("button", { name: "Enter sample fullscreen" });
    enter.focus();
    await userEvent.keyboard("{Enter}");
    const exit = await canvas.findByRole("button", { name: "Exit sample fullscreen" });
    await userEvent.click(exit);
    await waitFor(() => expect(enter).toHaveAttribute("aria-pressed", "false"));
  },
};
