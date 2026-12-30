import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { PublicShowcase } from "../components/public/public-showcase";

const meta = {
  title: "Pages/Public homepage showcase", component: PublicShowcase, parameters: { layout: "fullscreen" },
  args: {
    catalogs: [{ level: "intermediate", name: "CA Intermediate", groups: [{ id: "g1", name: "Group 1" }], subjects: [{ id: "aa", title: "Advanced Accounting", groupId: "g1", chapters: [{ id: "c1", number: "4", title: "Presentation standards", units: [{ id: "as1", number: "AS 1", title: "Accounting Policies" }, { id: "as3", number: "AS 3", title: "Cash Flow Statements" }] }] }] }],
    resources: [{ id: "r1", kind: "RTP", title: "Revision test paper", levels: ["intermediate"], subjects: ["Advanced Accounting"], attempts: ["May 2026"], url: "https://www.icai.org/" }, { id: "r2", kind: "MTP", title: "Mock test paper", levels: ["intermediate"], subjects: ["Advanced Accounting"], attempts: ["September 2026"], url: "https://www.icai.org/" }],
  },
} satisfies Meta<typeof PublicShowcase>;
export default meta;

export const Interactive: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: /Cash Flow Statements/ }));
    await expect(canvas.getByRole("progressbar", { name: "1 of 2 syllabus units complete" })).toHaveAttribute("aria-valuenow", "1");
    await expect(canvas.getByRole("progressbar", { name: "Advanced Accounting" })).toHaveAttribute("aria-valuenow", "1");
    await userEvent.click(canvas.getByRole("tab", { name: "Practice" }));
    await userEvent.click(canvas.getByRole("radio", { name: "₹20,000" }));
    await userEvent.click(canvas.getByRole("button", { name: "Show answer" }));
    await expect(canvas.getByText("Correct!", { exact: true })).toBeVisible();
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Material type" }), "RTP");
    await expect(canvas.getByText("Revision test paper")).toBeVisible();
    await expect(canvas.queryByText("Mock test paper")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", { name: "Progress" }));
    await expect(canvas.getByRole("checkbox", { name: /Cash Flow Statements/ })).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: "Add format" }));
    await expect(canvas.getByRole("spinbutton", { name: "Debit amount" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Grid view" }));
    await expect(canvas.getByRole("button", { name: "Grid view" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Accounting" }));
    await expect(canvas.getByRole("button", { name: "Practice worksheet" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "10 sec demo" }));
    await userEvent.click(canvas.getByRole("button", { name: "Start timer" }));
    await expect(canvas.getByRole("button", { name: "Pause" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Pause" }));
    const site = canvasElement.querySelector("main")!;
    await expect(site.scrollWidth).toBeLessThanOrEqual(site.clientWidth + 1);
  },
};
