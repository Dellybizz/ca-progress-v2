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
    await openTourSection(canvasElement, "Practice", section);
    const practice = within(await within(section).findByRole("region", { name: "Practice demo content" }, { timeout: 10000 }));
    await userEvent.click(await practice.findByRole("radio", { name: "₹20,000" }));
    await userEvent.click(practice.getByRole("button", { name: "Check answer" }));
    await expect(practice.getByRole("status")).toHaveTextContent("₹1,00,000 ÷ 5 = ₹20,000 per year.");
    await userEvent.click(practice.getByRole("button", { name: "Next question" }));
    await expect(practice.getByRole("radio", { name: "₹8,500" })).toBeVisible();
  },
};

export const ProgressSignIn: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector("#demo") as HTMLElement;
    await openTourSection(canvasElement, "Progress", section);
    const progress = within(await within(section).findByRole("region", { name: "Progress demo content" }, { timeout: 10000 }));
    const frame = section.querySelector<HTMLElement>("[data-tour-frame]");
    const workspace = section.querySelector<HTMLElement>("[data-tour-surface]");
    await waitFor(() => {
      if (!frame || !workspace) throw new Error("Progress preview frame is missing");
      const fitted = workspace.getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      expect(workspace.offsetWidth).toBe(1280);
      expect(Math.abs(fitted.width - bounds.width)).toBeLessThan(2);
      expect(Math.abs(fitted.height - bounds.height)).toBeLessThan(2);
    });
    await expect(progress.getByRole("complementary", { name: "Chapter filters" })).toBeVisible();
    const unit = within(await progress.findByRole("group", { name: "Cash Flow Statements stages" }));
    await userEvent.click(unit.getByRole("button", { name: "First Completion, completed" }));
    await userEvent.click(progress.getByRole("button", { name: "Save changes" }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "Save your progress" });
    await expect(within(dialog).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fprogress");
    await expect(within(dialog).getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/welcome?next=%2Fprogress");
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep exploring" }));
    await waitFor(() => expect(unit.getByRole("button", { name: "First Completion" })).toHaveAttribute("aria-pressed", "false"));
    const planner = canvasElement.querySelector("#planner") as HTMLElement;
    await expect(within(planner).getByRole("link", { name: "Open Planner" })).toHaveAttribute("href", "/planner");
    await expect(unit.getByRole("button", { name: "First Completion" })).toHaveAttribute("aria-pressed", "false");
  },
};

export const ThreeQuestionTest: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector("#tests") as HTMLElement;
    await openTourSection(canvasElement, "Tests", section);
    const test = within(await within(section).findByRole("region", { name: "Tests demo content" }, { timeout: 10000 }));
    await userEvent.click(test.getByRole("button", { name: "Start sample test" }));
    await expect(test.getByRole("timer", { name: "Time remaining" })).toHaveTextContent(/^[23]:\d{2}$/);
    await userEvent.click(test.getByRole("radio", { name: "₹20,000" }));
    await userEvent.click(test.getByRole("button", { name: "Next question" }));
    await userEvent.click(test.getByRole("radio", { name: "₹8,500" }));
    await userEvent.click(test.getByRole("button", { name: "Next question" }));
    await userEvent.click(test.getByRole("radio", { name: "3:1" }));
    await expect(test.queryByRole("status")).not.toBeInTheDocument();
    await userEvent.click(test.getByRole("button", { name: "Submit attempt" }));
    await expect(test.getByRole("status")).toHaveTextContent("Score: 3 / 3");
  },
};

export const ResourceConfirmation: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector("#resources") as HTMLElement;
    await openTourSection(canvasElement, "Resources", section);
    const button = await within(section).findByRole("button", { name: "Open Accounting revision paper" }, { timeout: 10000 });
    await userEvent.click(button);
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "Continue in CA Progress" });
    await expect(within(dialog).getByRole("link", { name: "Continue to site" })).toHaveAttribute("href", "/resources");
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep exploring" }));
    await waitFor(() => expect(body.queryByRole("dialog", { name: "Continue in CA Progress" })).not.toBeInTheDocument(), { timeout: 5000 });
    await expect(await within(section).findByRole("button", { name: "Open Accounting revision paper" })).toBeVisible();
    const bookmark = within(section).getByRole("button", { name: /Study list for Advanced Accounting/ });
    await userEvent.click(bookmark);
    const account = await body.findByRole("dialog", { name: "Save to your study list" });
    await expect(within(account).getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/welcome?next=%2Fresources");
    await userEvent.click(within(account).getByRole("button", { name: "Keep exploring" }));
    await expect(bookmark).toHaveAttribute("aria-pressed", "false");
  },
};

export const DeferredSections: StoryObj<typeof meta> = {
  args: { autoTour: true },
  play: async ({ canvasElement }) => {
    const notes = canvasElement.querySelector("#notes") as HTMLElement;
    await expect(notes.querySelector("iframe")).toBeNull();
    const navigation = within(canvasElement).getByRole("navigation", { name: "Explore features" });
    await openTourSection(canvasElement, "Notes", notes);
    await waitFor(() => expect(notes.querySelector("iframe")).toHaveAttribute("src", "/notes-2/app/?publicDemo=1"), { timeout: 10000 });
    notes.scrollIntoView({ block: "center", behavior: "instant" });
    await waitFor(() => expect(within(navigation).getByRole("link", { name: "Notes" })).toHaveAttribute("aria-current", "location"), { timeout: 5000 });
    const earlier = canvasElement.querySelector("#resources") as HTMLElement;
    earlier.scrollIntoView({ block: "center", behavior: "instant" });
    await waitFor(() => expect(within(navigation).getByRole("link", { name: "Resources" })).toHaveAttribute("aria-current", "location"), { timeout: 5000 });
  },
};
