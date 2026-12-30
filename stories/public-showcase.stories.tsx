import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within, waitFor } from "storybook/test";
import { PublicShowcase } from "../components/public/public-showcase";

const meta = {
  title: "Pages/Public homepage showcase", component: PublicShowcase, parameters: { layout: "fullscreen" },
  args: {
    autoTour: false,
    catalogs: [{ level: "intermediate", name: "CA Intermediate", groups: [{ id: "g1", name: "Group 1" }], subjects: [{ id: "aa", title: "Advanced Accounting", groupId: "g1", chapters: [{ id: "c1", number: "4", title: "Presentation standards", units: [{ id: "as1", number: "AS 1", title: "Accounting Policies" }, { id: "as3", number: "AS 3", title: "Cash Flow Statements" }] }] }] }],
    resources: [
      { id: "r1", category: "pyq", title: "Accounting revision paper", level: "intermediate", subject: "Advanced Accounting", group: "Group 1", attempt: "May 2026", month: "2026-05", series: null, seriesLabel: null, chapters: [], topics: [], paper: { view: "demo-paper-1", download: null, original: null }, answers: [] },
      { id: "r2", category: "pyq", title: "Law question paper", level: "intermediate", subject: "Corporate and Other Laws", group: "Group 1", attempt: "September 2026", month: "2026-09", series: null, seriesLabel: null, chapters: [], topics: [], paper: { view: "demo-paper-2", download: null, original: null }, answers: [] },
    ],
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
    const resource = within(canvasElement.querySelector("[data-resource-demo]") as HTMLElement);
    await userEvent.type(resource.getByRole("searchbox", { name: "Search resources" }), "Acc");
    await expect(resource.getByRole("button", { name: "Open Accounting revision paper" })).toBeVisible();
    await expect(resource.queryByRole("button", { name: "Open Law question paper" })).not.toBeInTheDocument();
    await userEvent.click(resource.getByRole("button", { name: "Open Accounting revision paper" }));
    await expect(resource.getByText("Document opening is disabled in this public demo.")).toBeVisible();
    await expect(canvasElement.querySelector("[data-resource-demo] a[href*='/resources/library/']")).toBeNull();
    await userEvent.click(canvas.getByRole("tab", { name: "Progress" }));
    await expect(canvas.getByRole("checkbox", { name: /Cash Flow Statements/ })).toBeChecked();
    const site = canvasElement.querySelector("main")!;
    await expect(site.scrollWidth).toBeLessThanOrEqual(site.clientWidth + 1);
  },
};

export const WorkspaceTools: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Add format" }));
    await expect(canvas.getByRole("spinbutton", { name: "Debit amount" })).toBeVisible();
    const files = within(canvasElement.querySelector("#files") as HTMLElement);
    await userEvent.click(files.getByRole("button", { name: "Grid view" }));
    await expect(files.getByRole("button", { name: "Grid view" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(files.getByRole("button", { name: "Accounting" }));
    await expect(files.getByRole("button", { name: "Practice worksheet" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "10 sec demo" }));
    await userEvent.click(canvas.getByRole("button", { name: "Start timer" }));
    await expect(canvas.getByRole("button", { name: "Pause" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Pause" }));
  },
};

export const ScrollTour: StoryObj<typeof meta> = {
  args: { autoTour: true },
  play: async ({ canvasElement }) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reduceMotion === "true") return;
    const canvas = within(canvasElement);
    canvasElement.querySelector("#demo")?.scrollIntoView({ block: "center", behavior: "instant" });
    await waitFor(() => expect(canvas.getByRole("checkbox", { name: /Cash Flow Statements/ })).toBeChecked(), { timeout: 4000 });
    const focus = canvasElement.querySelector("#focus") as HTMLElement;
    focus.querySelector("h2")?.scrollIntoView({ block: "center", behavior: "instant" });
    await waitFor(() => expect(within(focus).getByRole("button", { name: "Pause" })).toBeVisible(), { timeout: 4000 });
  },
};
