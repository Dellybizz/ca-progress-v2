import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { PublicShowcase } from "../components/public/public-showcase";

const meta = { title: "Pages/Public homepage showcase", component: PublicShowcase, parameters: { layout: "fullscreen" } } satisfies Meta<typeof PublicShowcase>;
export default meta;
export const Interactive: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(canvas.getByRole("progressbar", { name: "1 of 4 sample units complete" })).toHaveAttribute("aria-valuenow", "1");
    await userEvent.click(canvas.getByRole("checkbox", { name: /Cash Flow Statements/ }));
    await expect(canvas.getByRole("progressbar", { name: "2 of 4 sample units complete" })).toHaveAttribute("aria-valuenow", "2");
    await userEvent.click(canvas.getByRole("tab", { name: "Practice" }));
    await userEvent.click(canvas.getByRole("radio", { name: "₹20,000" }));
    await userEvent.click(canvas.getByRole("button", { name: "Show answer" }));
    await expect(canvas.getByText("Correct!", { exact: true })).toBeVisible();
    await userEvent.click(canvas.getByRole("tab", { name: "Resources" }));
    await userEvent.click(canvas.getByRole("button", { name: "RTP", exact: true }));
    await expect(canvas.getByRole("button", { name: /Revision test paper/ })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /Mock test paper/ })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", { name: "Progress" }));
    await expect(canvas.getByRole("checkbox", { name: /Cash Flow Statements/ })).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: "Foundation", exact: true }));
    await expect(canvas.getByRole("heading", { name: "CA Foundation" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Grid view" }));
    await expect(canvas.getByRole("button", { name: "Grid view" })).toHaveAttribute("aria-pressed", "true");
    const site = canvasElement.querySelector("main")!;
    await expect(site.scrollWidth).toBeLessThanOrEqual(site.clientWidth + 1);
  },
};
