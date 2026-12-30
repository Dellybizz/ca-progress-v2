import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { viewportAtLeast } from "../lib/design/responsive";
import { ProgressTracker } from "../components/progress/progress-tracker";
import styles from "../components/progress/progress-preview.module.css";
import type { ProgressChapter, ProgressReadyModel, ProgressState } from "../lib/progress/types";

const empty: ProgressState = { completed_at: null, revision_1_at: null, revision_2_at: null, test_1_at: null, test_2_at: null };
const completed: ProgressState = { ...empty, completed_at: "2026-12-01T00:00:00Z", revision_1_at: "2026-12-02T00:00:00Z", test_1_at: "2026-12-03T00:00:00Z" };
const row = (id: string, title: string, number: string, state = empty, subject = "Advanced Accounting"): ProgressChapter => ({
  id, title, number, state, subjectId: subject === "Advanced Accounting" ? "accounting" : "law", subjectTitle: subject,
  subjectSlug: subject === "Advanced Accounting" ? "accounting" : "law", groupCode: "1", groupName: "Group 1", sectionKey: null, updatedAt: null,
});
const model: ProgressReadyModel = {
  mode: "ready", viewerName: "Sample student", levelName: "Intermediate", attemptKey: "sample", groupLabel: "Group 1",
  chapters: [row("a", "Inventories", "1"), row("b", "Cash flow statements", "2", completed), {...row("c", "Contract essentials", "1", empty, "Corporate and Other Laws"),groupCode:"2",groupName:"Group 2"}, row("p", "Asset standards", "3")],
  units: [{...row("u", "Property and equipment", "AS 10"),parentChapterId:"p"}],
  analytics: { chapterCount: 4, completedCount: 1, completionPercent: 33, revision1Count: 1, revision2Count: 0, revisionPercent: 17, test1Count: 1, test2Count: 0, testPercent: 17, overallPercent: 20, stagesAddedLast7Days: 0, activeDaysLast7Days: 0, subjects: [], groups: [] },
  history: [],
};
function Candidate() {
  return <div className={styles.page} data-progress-preview="true" style={{height: "75vh"}}><ProgressTracker model={model} redesign preview/></div>;
}
const meta = {title: "Pages/Progress design candidate",component: Candidate} satisfies Meta<typeof Candidate>;
export default meta;
export const Preview: StoryObj<typeof meta> = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("progressbar",{name:"Units completed: All subjects"})).toHaveAttribute("aria-valuenow","1");
    await expect(canvas.getByRole("progressbar",{name:"Revision 2: All subjects"})).toHaveAttribute("aria-valuenow","0");
    const tracker = within(canvas.getByRole("region",{name:"Syllabus tracker"}));
    await expect(tracker.getByRole("heading",{name:"Syllabus tracker"})).toBeVisible();
    await expect(tracker.getByText("4 units",{exact:true})).toBeVisible();
    const indicator = tracker.getByRole("status").parentElement!;
    await expect(indicator).toHaveAttribute("data-dirty","false");
    const beforeUnload = () => {const event = new Event("beforeunload",{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented;};
    await expect(beforeUnload()).toBe(false);
    const summary = within(tracker.getByRole("group",{name:"Syllabus progress: All subjects"}));
    await expect(summary.getAllByRole("progressbar")).toHaveLength(5);
    await expect(tracker.getByRole("button",{name:/^Saved$/})).toHaveAttribute("aria-disabled","true");
    await expect(tracker.queryByRole("button",{name:"Discard"})).not.toBeInTheDocument();
    if (!window.matchMedia(viewportAtLeast("desktop")).matches) {
      const pane = canvas.getByRole("region",{name:"Chapter progress list"});
      const trigger = canvas.getByRole("button",{name:"Show filters"});
      const before = pane.getBoundingClientRect().height;
      await userEvent.click(trigger);
      const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Chapter filters"});
      const filter = within(dialog);
      await expect(trigger).toHaveAttribute("aria-expanded","true");
      await expect(dialog).toHaveAttribute("aria-modal","true");
      await expect(pane.getBoundingClientRect().height).toBeCloseTo(before,0);
      await userEvent.click(filter.getByRole("radio",{name:"Completed"}).closest("label")!);
      await expect(filter.getByRole("radio",{name:"Completed"})).toBeChecked();
      await userEvent.click(filter.getByRole("button",{name:"Done"}));
      await waitFor(()=>expect(dialog).not.toBeInTheDocument());
      await expect(trigger).toHaveFocus();
      await expect(canvas.queryByRole("group",{name:"Inventories stages"})).not.toBeInTheDocument();
      await userEvent.click(trigger);
      const reopened = within(await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Chapter filters"}));
      await expect(reopened.getByRole("radio",{name:"Completed"})).toBeChecked();
      await userEvent.click(reopened.getByRole("radio",{name:"All chapters"}).closest("label")!);
      await userEvent.click(reopened.getByRole("radio",{name:"Law"}).closest("label")!);
      await userEvent.keyboard("{Escape}");
      await waitFor(()=>expect(trigger).toHaveAttribute("aria-expanded","false"));
      await expect(tracker.getByRole("group",{name:"Syllabus progress: Law"})).toBeVisible();
      await expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth+1);
      return;
    }
    const sidebarElement = canvas.getByRole("complementary",{name:"Chapter filters"});
    const sidebar = within(sidebarElement);
    const toggle = sidebar.getByRole("button",{name:/^(Expand|Collapse) filters$/});
    await waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", String(window.matchMedia(viewportAtLeast("desktop")).matches)));
    const showFilters = sidebar.queryByRole("button",{name:"Expand filters"});
    if (showFilters) await userEvent.click(showFilters);
    if (window.matchMedia(viewportAtLeast("tablet")).matches) {
      await waitFor(() => expect(sidebarElement.parentElement!.getBoundingClientRect().bottom - sidebarElement.getBoundingClientRect().bottom).toBeCloseTo(4, 0));
    }
    await expect(sidebar.queryByRole("button",{name:"Group"})).not.toBeInTheDocument();
    const group = within(sidebar.getByRole("radiogroup",{name:"Group"}));
    await expect(group.getByRole("radio",{name:"Both"})).toBeChecked();
    await expect(group.queryByRole("radio",{name:"Both groups"})).not.toBeInTheDocument();
    const order = within(sidebar.getByRole("radiogroup",{name:"Accounts order"}));
    const syllabus = order.getByRole("radio",{name:"Syllabus order"});
    await expect(syllabus).toBeChecked();
    syllabus.focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(order.getByRole("radio",{name:"AS number"})).toBeChecked();
    await userEvent.keyboard("{ArrowLeft}");
    await expect(syllabus).toBeChecked();
    const completion = within(sidebar.getByRole("radiogroup",{name:"Completion"}));
    await userEvent.click(completion.getByRole("radio",{name:"Completed"}).closest("label")!);
    await expect(completion.getByRole("radio",{name:"Completed"})).toBeChecked();
    await expect(canvas.queryByRole("group",{name:"Inventories stages"})).not.toBeInTheDocument();
    await userEvent.click(completion.getByRole("radio",{name:"All chapters"}).closest("label")!);
    const subject = within(sidebar.getByRole("radiogroup",{name:"Subject"}));
    await userEvent.click(subject.getByRole("radio",{name:/^Law$/}).closest("label")!);
    await userEvent.click(sidebar.getByRole("button",{name:"Collapse filters"}));
    const collapsed = sidebar.getByRole("button",{name:"Expand filters"});
    await expect(collapsed).toHaveAttribute("data-slot","button");
    await expect(collapsed).toHaveAttribute("data-filter-rail-toggle","");
    await expect(collapsed).toHaveAttribute("data-variant","secondary");
    await expect(getComputedStyle(sidebarElement).overflow).toBe("visible");
    await expect(getComputedStyle(sidebarElement).borderRadius).toBe("0px");
    await waitFor(() => expect(getComputedStyle(collapsed).borderTopColor).not.toBe("rgba(0, 0, 0, 0)"));
    if (window.matchMedia(viewportAtLeast("tablet")).matches) {
      await waitFor(()=>expect(collapsed.getBoundingClientRect().width).toBe(window.matchMedia("(pointer:coarse)").matches?44:36));
    } else {
      const pane = canvas.getByRole("region", {name:"Chapter progress list"});
      await waitFor(() => expect(pane.getBoundingClientRect().width).toBeCloseTo(sidebarElement.parentElement!.getBoundingClientRect().width, 0));
      await expect(collapsed.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      await expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth + 1);
    }
    if (window.matchMedia(viewportAtLeast("desktop")).matches) {
      const searchFrame = tracker.getByRole("textbox", {name:"Search chapters"}).closest(".ui-input-wrap")!;
      const centre = (element: Element) => { const box = element.getBoundingClientRect(); return box.top + box.height / 2; };
      await waitFor(() => expect(Math.abs(centre(collapsed) - centre(searchFrame))).toBeLessThanOrEqual(2));
    }
    await expect(tracker.getByRole("group",{name:"Syllabus progress: Law"})).toBeVisible();
    await userEvent.click(sidebar.getByRole("button",{name:"Expand filters"}));
    await userEvent.click((await sidebar.findByRole("radio",{name:/^All subjects$/})).closest("label")!);
    await userEvent.click(sidebar.getByRole("button",{name:"Collapse filters"}));
    await expect(sidebar.getByRole("button",{name:"Expand filters"})).toHaveAttribute("aria-expanded","false");
  },
};

export const DraftAndChapterDisclosure: StoryObj<typeof meta> = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const tracker = within(canvas.getByRole("region", {name:"Syllabus tracker"}));
    const search = tracker.getByRole("textbox", {name:"Search chapters"});
    const indicator = tracker.getByRole("status").parentElement!;
    const beforeUnload = () => {
      const event = new Event("beforeunload", {cancelable:true});
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await userEvent.type(search, "inventories");
    const rowControls = within(canvas.getByRole("group",{name:"Inventories stages"}));
    if (!window.matchMedia(viewportAtLeast("tablet")).matches) {
      const group = canvas.getByRole("group",{name:"Inventories stages"});
      await expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth + 1);
      for (const button of rowControls.getAllByRole("button")) {
        await expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }
    }
    await expect(rowControls.getByRole("button",{name:"Revision 1"})).toBeDisabled();
    await userEvent.click(rowControls.getByRole("button",{name:"First Completion"}));
    await expect(rowControls.getByRole("button",{name:"Revision 1"})).toBeEnabled();
    await expect(canvas.getByRole("button",{name:"Save changes"})).toBeEnabled();
    await expect(indicator).toHaveAttribute("data-dirty","true");
    await expect(beforeUnload()).toBe(true);
    await userEvent.click(canvas.getByRole("button",{name:"Discard"}));
    await expect(indicator).toHaveAttribute("data-dirty","false");
    await expect(tracker.getByRole("button",{name:/^Saved$/})).toHaveAttribute("aria-disabled","true");
    await expect(tracker.queryByRole("button",{name:"Discard"})).not.toBeInTheDocument();
    await expect(beforeUnload()).toBe(false);
    if (!window.matchMedia(viewportAtLeast("tablet")).matches) {
      const group = canvas.getByRole("group",{name:"Inventories stages"});
      await expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth + 1);
      for (const button of rowControls.getAllByRole("button")) {
        await expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }
    }
    await expect(rowControls.getByRole("button",{name:"Revision 1"})).toBeDisabled();
    await userEvent.clear(search);
    await userEvent.type(search,"no matching chapter");
    await expect(canvas.getByText("No matching chapters")).toBeVisible();
    const empty = within(canvasElement.querySelector('[data-slot="empty"]') as HTMLElement);
    await userEvent.click(empty.getByRole("button",{name:"Clear filters"}));
    await expect(search).toHaveValue("");
    await expect(canvas.getByRole("group",{name:"Inventories stages"})).toBeVisible();
    const disclosure = canvas.getByRole("button",{name:"3 Asset standards"});
    await expect(disclosure).toHaveAttribute("aria-expanded","true");
    const nested = within(canvas.getByRole("group",{name:"Asset standards sub-units"}));
    const unit = nested.getByRole("group",{name:"Property and equipment stages"});
    await expect(within(unit).getAllByRole("button")).toHaveLength(5);
    const normal = canvas.getByRole("group",{name:"Inventories stages"});
    await expect(getComputedStyle(within(unit).getByRole("button",{name:"First Completion"})).minHeight).toBe(getComputedStyle(within(normal).getByRole("button",{name:"First Completion"})).minHeight);
    await expect(unit).toBeVisible();
    const reveal = unit.closest('[data-open]') as HTMLElement;
    const controlsId = disclosure.getAttribute("aria-controls")!;
    await expect(reveal.firstElementChild).toHaveAttribute("id", controlsId);
    await expect(disclosure.firstElementChild).toHaveTextContent("3");
    const normalNumber = canvas.getByRole("heading",{name:"1 Inventories"}).querySelector("b")!;
    await expect(getComputedStyle(disclosure.firstElementChild!).minHeight).toBe(getComputedStyle(normalNumber).minHeight);
    await expect(getComputedStyle(disclosure).gridTemplateColumns.split(" ")[0]).toBe(getComputedStyle(normalNumber).minHeight);
    await userEvent.click(disclosure);
    await expect(disclosure).toHaveAttribute("aria-expanded","false");
    await expect(reveal).toHaveAttribute("inert");
    await expect(reveal).toHaveAttribute("aria-hidden","true");
    await waitFor(()=>expect(reveal.getBoundingClientRect().height).toBe(0));
    disclosure.focus();
    await expect(disclosure).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(disclosure).toHaveAttribute("aria-expanded","true");
    await expect(reveal).not.toHaveAttribute("inert");
    await waitFor(()=>expect(reveal.getBoundingClientRect().height).toBeGreaterThan(0));
    await expect(unit).toBeVisible();
  },
};





/** Inspect the actual moving geometry, not only the settled layout. */
export const SubjectFilterMotion: StoryObj<typeof meta> = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const desktop=window.matchMedia(viewportAtLeast("desktop")).matches;
    if(!desktop)await userEvent.click(canvas.getByRole("button",{name:"Show filters"}));
    const sidebar = desktop?within(canvas.getByRole("complementary",{name:"Chapter filters"})):within(await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Chapter filters"}));
    const show = sidebar.queryByRole("button",{name:"Expand filters"});
    if (show) await userEvent.click(show);
    const order = sidebar.getByRole("radiogroup",{name:"Accounts order"});
    const reveal = order.closest("[data-filter-reveal]") as HTMLElement;
    const completion = sidebar.getByRole("radiogroup",{name:"Completion"});
    const law = within(sidebar.getByRole("radiogroup",{name:"Subject"})).getByRole("radio",{name:"Law"});
    const all = within(sidebar.getByRole("radiogroup",{name:"Subject"})).getByRole("radio",{name:"All subjects"});
    await waitFor(() => expect(reveal.getBoundingClientRect().height).toBeGreaterThan(10));
    const startHeight = reveal.getBoundingClientRect().height;
    const relativeY = () => completion.getBoundingClientRect().top - reveal.getBoundingClientRect().top;
    const startY = relativeY();
    const frames: {height:number; y:number}[] = [];
    let frame = 0;
    const collect = () => {frames.push({height:reveal.getBoundingClientRect().height,y:relativeY()}); frame=requestAnimationFrame(collect);};
    const reduced = document.documentElement.dataset.reduceMotion === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      frame=requestAnimationFrame(collect);
      await userEvent.click(law.closest("label")!);
      await expect(law).toBeChecked();
      await expect(reveal).toHaveAttribute("inert");
      await expect(sidebar.queryByRole("radiogroup",{name:"Accounts order"})).not.toBeInTheDocument();
      await waitFor(() => expect(reveal.getBoundingClientRect().height).toBeCloseTo(0,0));
      const endY=relativeY();
      await expect(endY).toBeLessThan(startY-10);
      if (!reduced) {
        await expect(frames.some(sample=>sample.height>1 && sample.height<startHeight-1 && sample.y<startY-1 && sample.y>endY+1)).toBe(true);
      }
      await userEvent.click(all.closest("label")!);
      await expect(all).toBeChecked();
      await waitFor(()=>expect(reveal.getBoundingClientRect().height).toBeCloseTo(startHeight,0));
      await expect(sidebar.getByRole("radiogroup",{name:"Accounts order"})).toBe(order);
      await expect(all).toHaveFocus();
    } finally { cancelAnimationFrame(frame); if(!desktop)await userEvent.click(sidebar.getByRole("button",{name:"Done"})); }
  },
};

export const DefaultCompletion: StoryObj<typeof meta> = {
  render: () => <ProgressTracker model={model} redesign/>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const progress = canvas.getByRole("progressbar", {name:"Units completed: All subjects"});
    const fill = progress.querySelector("[data-slot=progress-indicator]")!;
    const dark = canvasElement.ownerDocument.documentElement.dataset.theme === "dark";
    await expect(progress).toHaveAttribute("aria-valuenow", "1");
    await expect(progress).toHaveAttribute("aria-valuemax", "4");
    await expect(getComputedStyle(fill).backgroundColor).toBe(dark ? "rgb(133, 212, 150)" : "rgb(52, 139, 69)");
    await expect(fill.getBoundingClientRect().width / progress.getBoundingClientRect().width).toBeCloseTo(.25, 2);
  },
};

export const MilestoneRenderIsolation: StoryObj<typeof meta> = {
  render: () => <RenderIsolationExample />,
  play: async ({canvasElement}) => {
    // Scope accessible queries to the actual row and toolbar, so the test
    // measures row renders instead of repeatedly scanning 615 stage buttons.
    const first = within(canvasElement.querySelector<HTMLElement>('[role="group"][aria-label="Topic 1 stages"]')!);
    const sibling = within(canvasElement.querySelector<HTMLElement>('[role="group"][aria-label="Topic 2 stages"]')!);
    const measurement = within(canvasElement.querySelector<HTMLElement>('[aria-label="Render isolation controls"]')!);
    const actions = within(canvasElement.querySelector<HTMLElement>(".progress-draft-actions")!);
    const button = first.getByRole("button", {name:"First Completion"});
    const baseline = measurement.getByRole("button", {name:"Capture row baseline"});
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(baseline).toBeVisible();
    await userEvent.click(baseline);
    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(sibling.getByRole("button", {name:"First Completion"})).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(measurement.getByRole("button", {name:"Read row updates"}));
    await expect(measurement.getByRole("status", {name:"Row render measurement"})).toHaveTextContent("0 unaffected rows rendered");
    await userEvent.click(actions.getByRole("button", {name:"Discard"}));
    await expect(button).toHaveAttribute("aria-pressed", "false");
  },
};

function RenderIsolationExample() {
  const [fixture] = useState(() => {
    const reads = new Set<number>();
    const chapters = Array.from({length:123}, (_, index) => ({
      ...row(String(index), "", String(index + 1)),
      get title() {
        reads.add(index);
        return `Topic ${index + 1}`;
      },
    }));
    return { reads, model: {...model, chapters, units: []} };
  });
  const [observed, setObserved] = useState<number>();
  return <>
    <div role="group" aria-label="Render isolation controls">
    <button onClick={() => fixture.reads.clear()}>Capture row baseline</button>
    <button onClick={() => setObserved([...fixture.reads].filter(index => index !== 0).length)}>Read row updates</button>
    <output aria-label="Row render measurement">{observed === undefined ? "Ready" : `${observed} unaffected rows rendered`}</output>
    </div>
    <ProgressTracker model={fixture.model} redesign/>
  </>;
}

/** The existing subject heading stays in its section and never animates. */
export const StickySubjectHeading: StoryObj<typeof meta> = {
  render: () => {
    const chapters = ["Advanced Accounting","Corporate and Other Laws"].flatMap((subject,index) =>
      Array.from({length:18},(_,i)=>row(`sticky-${index}-${i}`,`Chapter ${i+1}`,String(i+1),empty,subject)));
    return <div className={styles.page} data-progress-preview="true" style={{height:"75vh"}}><ProgressTracker model={{...model,chapters,units:[]}} redesign preview/></div>;
  },
  play: async ({canvasElement}) => {
    const canvas=within(canvasElement);
    const pane=canvas.getByRole("region",{name:"Chapter progress list"});
    const first=within(pane).getByRole("heading",{name:"Accounts",exact:true});
    await expect(first).toHaveAttribute("title","Advanced Accounting");
    const second=within(pane).getByRole("heading",{name:/^Law$/});
    const edge=()=>pane.getBoundingClientRect().top;
    for(const heading of [first,second]){
      await expect(getComputedStyle(heading).position).toBe("sticky");
      const section=heading.closest("[data-progress-subject]")!;
      // Offset from the section rather than the sticky heading's visual position.
      pane.scrollTop+=section.getBoundingClientRect().top-edge()+100;
      await waitFor(()=>expect(Math.abs(heading.getBoundingClientRect().top-edge())).toBeLessThanOrEqual(2));
    }
    pane.scrollTop=0;
    await waitFor(()=>expect(first.getBoundingClientRect().top).toBeGreaterThanOrEqual(edge()));
    await expect(canvas.getByRole("heading",{name:"Syllabus tracker"})).toBeVisible();
  },
};


/** Verify that legacy mobile document rules do not collapse the real workspace. */
export const MobileWorkspaceShell: StoryObj<typeof meta> = {
  tags: ["responsive-boundary"],
  render: () => <div className="app-shell app-shell--r3 app-shell--floating">
    <div className="app-main">
      <header className="topbar">CA Progress</header>
      <main className="content-wrap">
        <div className={styles.page} data-progress-preview="true" data-progress-workspace="true"><ProgressTracker model={model} redesign preview/></div>
      </main>
    </div>
  </div>,
  play: async ({canvasElement}) => {
    if (window.matchMedia(viewportAtLeast("desktop")).matches) return;
    const canvas = within(canvasElement);
    const shell = canvasElement.querySelector<HTMLElement>(".app-main")!;
    const pane = canvas.getByRole("region", {name:"Chapter progress list"});
    await waitFor(() => expect(getComputedStyle(shell).display).toBe("flex"));
    await expect(pane.clientHeight).toBeGreaterThan(0);
    await expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth + 1);
    const toggle = canvas.getByRole("button", {name:"Show filters"});
    const search = canvas.getByRole("textbox",{name:"Search chapters"}).closest(".ui-input-wrap")!;
    await expect(Math.abs(toggle.getBoundingClientRect().top-search.getBoundingClientRect().top)).toBeLessThanOrEqual(4);
    await expect(shell.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth+1);
    await expect(pane.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth+1);
    await expect(toggle.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth+1);
    const height = pane.clientHeight;
    await userEvent.click(toggle);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Chapter filters"});
    await expect(dialog).toBeVisible();
    await expect(dialog.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight+1);
    await expect(pane.clientHeight).toBe(height);
    await userEvent.click(within(dialog).getByRole("button",{name:"Done"}));
    await waitFor(()=>expect(toggle).toHaveFocus());
    const nested=canvas.getByRole("group",{name:"Asset standards sub-units"});
    const stages=within(nested).getByRole("group",{name:"Property and equipment stages"});
    stages.scrollIntoView({block:"center"});
    const row=stages.closest("article")!;
    await expect(getComputedStyle(row,"::before").display).toBe("none");
    await expect(stages.getBoundingClientRect().left).toBeGreaterThan(nested.getBoundingClientRect().left);
    await expect(stages.scrollWidth).toBeLessThanOrEqual(stages.clientWidth+1);
    for(const button of within(stages).getAllByRole("button")){
      await expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      await expect(button.getBoundingClientRect().width).toBeGreaterThanOrEqual(43);
    }

  },
};

/** Long-name fixture for visual acceptance, using the same production workspace and controls. */
export const CompactVisualReview: StoryObj<typeof meta> = {
  render: () => {
    const parent=row("standards","Presentation & Disclosures Based Accounting Standards","4");
    const chapters=[parent,row("next","Other Accounting Standards","5")];
    const units=[
      {...row("as1","Disclosure of Accounting Policies","AS 1"),parentChapterId:parent.id},
      {...row("as3","Cash Flow Statements","AS 3"),parentChapterId:parent.id},
      {...row("as18","Related Party Disclosures","AS 18"),parentChapterId:parent.id},
    ];
    return <div className="app-shell app-shell--r3 app-shell--floating">
      <div className="app-main"><header className="topbar">CA Progress</header>
        <main className="content-wrap"><div className={styles.page} data-progress-preview="true" data-progress-workspace="true">
          <ProgressTracker model={{...model,chapters,units}} redesign preview/>
        </div></main>
      </div>
    </div>;
  },
};
