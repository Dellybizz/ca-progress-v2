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
    const tracker = within(canvas.getByRole("region", { name: "Progress demo content" }));
    const unit = within(tracker.getByRole("group", {name:"Cash Flow Statements stages"}));
    await userEvent.click(unit.getByRole("button", { name:"First Completion" }));
    await expect(unit.getByRole("button", { name:"First Completion, completed" })).toHaveAttribute("aria-pressed","true");
    await userEvent.click(tracker.getByRole("button",{name:"Save changes"}));
    await expect(tracker.getByRole("button",{name:"Saved"})).toBeVisible();
    for (const [name, href] of [["Planner","/planner"],["Practice","/practice"],["Tests","/practice/tests"],["Progress","/progress"]]) {
      await userEvent.click(canvas.getByRole("tab",{name}));
      if (name === "Practice") await expect(canvas.getByRole("heading",{name:"Practice"})).toBeVisible();
      await expect(canvas.getByRole("link",{name:new RegExp("^Open "+name+"$")})).toHaveAttribute("href",href);
    }
    for (const [name, href] of [["Resources","/resources"],["Notes","/notes"],["My Files","/my-study-files"],["Pomodoro","/study"],["Analytics","/analytics"]]) {
      await expect(canvas.getByRole("link",{name:new RegExp("^Open "+name+"$")})).toHaveAttribute("href",href);
    }
    const resource=within(canvasElement.querySelector("[data-resource-demo]") as HTMLElement);
    await userEvent.type(resource.getByRole("searchbox",{name:"Search resources"}),"Acc");
    await expect(resource.getByRole("link",{name:"Open Accounting revision paper"})).toHaveAttribute("href","/resources");
    await expect(resource.queryByRole("link",{name:"Open Law question paper"})).not.toBeInTheDocument();
    await expect(canvasElement.querySelector("[data-resource-demo] a[href*='/resources/library/']")).toBeNull();
    await userEvent.click(canvas.getByRole("tab",{name:"Progress"}));
    await expect(within(canvas.getByRole("group",{name:"Cash Flow Statements stages"})).getByRole("button",{name:"First Completion, completed"})).toHaveAttribute("aria-pressed","true");
    const site=canvasElement.querySelector("main")!;
    await expect(site.scrollWidth).toBeLessThanOrEqual(site.clientWidth+1);
  },
};

export const WorkspaceTools: StoryObj<typeof meta> = {
  play: async ({canvasElement})=>{
    const canvas=within(canvasElement);
    const notes=canvasElement.querySelector("#notes iframe");
    await expect(notes).toHaveAttribute("src","/notes-2/app/?publicDemo=1");
    await expect(canvas.getByRole("link",{name:"Open Notes"})).toHaveAttribute("href","/notes");
    const files=within(canvasElement.querySelector("#files") as HTMLElement);
    await userEvent.click(files.getByRole("button",{name:"List view"}));
    await expect(files.getByRole("button",{name:"List view"})).toHaveAttribute("aria-pressed","true");
    await userEvent.click(files.getByRole("button",{name:/Advanced Accounting.*items/}));
    await expect(files.getByRole("button",{name:"Select Practice worksheet"})).toBeVisible();
    const focus=within(canvasElement.querySelector("#focus") as HTMLElement);
    await userEvent.click(focus.getByRole("button",{name:"Start general focus"}));
    await expect(focus.getByRole("button",{name:"Pause"})).toBeVisible();
    await userEvent.click(focus.getByRole("button",{name:"Pause"}));
    await expect(focus.getByRole("button",{name:"Resume"})).toBeVisible();
  },
};
export const ScrollTour: StoryObj<typeof meta> = {
  args:{autoTour:true},
  play:async ({canvasElement})=>{
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.dataset.reduceMotion==="true")return;
    const canvas=within(canvasElement);
    canvasElement.querySelector("#demo")?.scrollIntoView({block:"center",behavior:"instant"});
    await waitFor(()=>expect(within(canvas.getByRole("group",{name:"Cash Flow Statements stages"})).getByRole("button",{name:"First Completion, completed"})).toHaveAttribute("aria-pressed","true"),{timeout:4000});
    const focus=canvasElement.querySelector("#focus") as HTMLElement;
    focus.querySelector("h2")?.scrollIntoView({block:"center",behavior:"instant"});
    await waitFor(()=>expect(within(focus).getByRole("button",{name:"Pause"})).toBeVisible(),{timeout:4000});
    await expect(canvas.getByRole("link",{name:"Pomodoro"})).toHaveAttribute("aria-current","location");
  },
};
