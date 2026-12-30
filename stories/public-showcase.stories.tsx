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

// Preserve Storybook’s runner URL while exercising the production click handler.
async function openTourSection(canvasElement: HTMLElement, name: string, section: HTMLElement) {
  const navigation = within(canvasElement).getByRole("navigation", { name: "Explore features" });
  const link = within(navigation).getByRole("link", { name });
  await expect(link).toHaveAttribute("href", "#" + section.id);
  link.addEventListener("click", event => event.preventDefault(), { once: true });
  await userEvent.click(link);
  section.scrollIntoView({ block: "center", behavior: "instant" });
}

export const PracticeFlow: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector("#practice") as HTMLElement;
    section.scrollIntoView({ block: "center" });
    const practice = within(section);
    await userEvent.click(await practice.findByRole("radio", { name: "₹20,000" }));
    await userEvent.click(practice.getByRole("button", { name: "Check answer" }));
    await expect(practice.getByRole("status")).toHaveTextContent("₹1,00,000 ÷ 5 = ₹20,000 per year.");
    await userEvent.click(practice.getByRole("button", { name: "Next question" }));
    await expect(practice.getByRole("radio", { name: "₹8,500" })).toBeVisible();
  },
};

export const ProgressSignIn: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector("#progress") as HTMLElement;
    section.scrollIntoView({ block: "center" });
    const progress = within(section);
    await userEvent.click(await progress.findByRole("checkbox", { name: "Presentation standards" }));
    await userEvent.click(progress.getByRole("button", { name: "Save progress" }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "Sign in to save your progress" });
    await expect(within(dialog).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fprogress");
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep exploring" }));
    await waitFor(() => expect(progress.getByRole("checkbox", { name: "Presentation standards" })).toBeChecked(), { timeout: 5000 });
  },
};

export const ResourceConfirmation: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector("#resources") as HTMLElement;
    await openTourSection(canvasElement, "Resources", section);
    const button = await within(section).findByRole("button", { name: "Open Accounting revision paper" }, { timeout: 10000 });
    await userEvent.click(button);
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "Open Resources?" });
    await expect(within(dialog).getByRole("link", { name: "Yes" })).toHaveAttribute("href", "/resources");
    await userEvent.click(within(dialog).getByRole("button", { name: "No" }));
    await waitFor(() => expect(body.queryByRole("dialog", { name: "Open Resources?" })).not.toBeInTheDocument(), { timeout: 5000 });
    await expect(await within(section).findByRole("button", { name: "Open Accounting revision paper" })).toBeVisible();
  },
};

export const DeferredSections: StoryObj<typeof meta> = {
  args: { autoTour: true },
  play: async ({ canvasElement }) => {
    const notes = canvasElement.querySelector("#notes") as HTMLElement;
    await expect(notes.querySelector("iframe")).toBeNull();
    const navigation = within(canvasElement).getByRole("navigation", { name: "Explore features" });
    await openTourSection(canvasElement, "Notes", notes);
    await waitFor(() => expect(notes.querySelector("iframe")).toHaveAttribute("src", "/notes-2/app/tour/?publicDemo=1"), { timeout: 10000 });
    notes.scrollIntoView({ block: "center", behavior: "instant" });
    await waitFor(() => expect(within(navigation).getByRole("link", { name: "Notes" })).toHaveAttribute("aria-current", "location"), { timeout: 5000 });
  },
};
