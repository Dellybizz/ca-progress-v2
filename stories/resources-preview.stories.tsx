import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { resourceSessionKey } from "../lib/resources/collection-state";
import { viewportAtLeast } from "../lib/design/responsive";
import { ResourcesPreview } from "../app/(student)/resources-preview/resources-preview";

const meta = {
  title: "Pages/Resources preview",
  component: ResourcesPreview,
  args: {
    initialLevel: "intermediate",
    materials: [{
      id: "audit-preview", title: "Audit question paper", subject: "Auditing and Ethics",
      group: "Group II", level: "intermediate", category: "pyq", attempt: "May 2026",
      month: "2026-05", series: null, seriesLabel: null, chapters: [], topics: [],
      paper: { view: "/resources/library/audit-preview", download: null, original: null },
      answers: [{ view: "/resources/library/audit-preview?kind=answer", download: null, original: null }],
    }],
  },
} satisfies Meta<typeof ResourcesPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BrowseAndOrganise: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    if (!window.matchMedia(viewportAtLeast("desktop")).matches) {
      const trigger = canvas.getByRole("button",{name:"Show filters"});
      const results=canvas.getByRole("region",{name:"Resource results"});
      const before=results.clientHeight;
      await userEvent.click(trigger);
      const dialog=await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Resource filters"});
      const filter=within(dialog);
      await expect(filter.getByRole("radio",{name:"Intermediate"})).toBeChecked();
      await expect(results.clientHeight).toBe(before);
      await userEvent.selectOptions(filter.getByRole("combobox",{name:"Material type"}),"rtp");
      await userEvent.click(filter.getByRole("button",{name:"Done"}));
      await waitFor(()=>expect(dialog).not.toBeInTheDocument());
      await expect(canvas.getByText("No matching resources")).toBeVisible();
      await expect(trigger).toHaveFocus();
      await userEvent.click(trigger);
      const reopened=within(await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Resource filters"}));
      await expect(reopened.getByRole("combobox",{name:"Material type"})).toHaveValue("rtp");
      await userEvent.selectOptions(reopened.getByRole("combobox",{name:"Material type"}),"");
      await userEvent.click(reopened.getByRole("radio",{name:"Group 2"}).closest("label")!);
      await userEvent.click(reopened.getByRole("radio",{name:"Audit"}).closest("label")!);
      await userEvent.keyboard("{Escape}");
      await waitFor(()=>expect(trigger).toHaveAttribute("aria-expanded","false"));
      await expect(canvas.getByRole("link",{name:/^Questions —/})).toBeVisible();
      await userEvent.click(canvas.getByRole("button",{name:"Reset filters"}));
      return;
    }
    const toggle = canvas.getByRole("button", { name: /^(Show|Hide) filters/ });
    await waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", String(window.matchMedia(viewportAtLeast("desktop")).matches)));
    if (toggle.getAttribute("aria-expanded") === "false") await userEvent.click(toggle);
    const sidebarElement = canvas.getByRole("complementary", { name: "Resource filters" });
    const sidebar = within(sidebarElement);
    if (window.matchMedia(viewportAtLeast("tablet")).matches) {
      await waitFor(() => expect(sidebarElement.parentElement!.getBoundingClientRect().bottom - sidebarElement.getBoundingClientRect().bottom).toBeCloseTo(4, 0));
    }
    if (!window.matchMedia(viewportAtLeast("tablet")).matches) {
      await expect(sidebarElement.getBoundingClientRect().width).toBeCloseTo(sidebarElement.parentElement!.getBoundingClientRect().width, 0);
    }
    await expect(sidebar.queryByRole("button", { name: /Series|Chapter|Topic/ })).not.toBeInTheDocument();
    const results = canvas.getByRole("region", { name: "Resource results" });
    await expect(getComputedStyle(results).overflowY).toBe("auto");
    async function choose(label: string, option: string) {
      const segments = sidebar.queryByRole("radiogroup", { name: label });
      if (segments) {
        const radio = within(segments).getByRole("radio", { name: option });
        await userEvent.click(radio.closest("label")!);
        await expect(radio).toBeChecked();
        return;
      }
      await userEvent.click(sidebar.getByRole("button", { name: label }));
      const menu = await canvas.findByRole("menu", { name: label });
      await userEvent.click(within(menu).getByRole("menuitemradio", { name: option }));
    }
    const course = sidebar.getByRole("radiogroup", { name: "Level" });
    await expect(within(course).getByRole("radio", { name: "Intermediate" })).toBeChecked();
    await expect(within(course).getAllByRole("radio")).toHaveLength(3);
    await expect(within(course).getByText("Fnd")).toBeVisible();
    await expect(sidebar.queryByRole("button",{name:"Level"})).not.toBeInTheDocument();
    const group = sidebar.getByRole("radiogroup", { name: "Group" });
    await expect(within(group).getByRole("radio", { name: "Group 1" })).toBeVisible();
    await expect(within(group).getByRole("radio", { name: "Group 2" })).toBeVisible();
    const materialType = sidebar.getByRole("button", { name: "Material type" });
    await waitFor(() => expect(course.getBoundingClientRect().width).toBeCloseTo(materialType.getBoundingClientRect().width));
    await choose("Material type", "Revision test papers");
    await expect(canvas.getByText("No matching resources")).toBeVisible();
    await choose("Material type", "All types");
    await choose("Level", "Foundation");
    await expect(canvas.getByText("No matching resources")).toBeVisible();
    await choose("Level", "Intermediate");
    for (const label of ["Questions", "Answers"]) {
      const link = canvas.getByRole("link", { name: new RegExp("^" + label + " —") });
      await expect(link).toBeVisible();
      await expect(link.querySelector("canvas")).toBeInTheDocument();
      await userEvent.hover(link);
      const tooltip = await within(canvasElement.ownerDocument.body).findByRole("tooltip", { name: label });
      await waitFor(() => expect(tooltip).toBeVisible());
      await userEvent.unhover(link);
    }
    await choose("Group", "Group 2");
    await choose("Subject", "Audit");
    await choose("Attempt", "May 2026");
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAttribute("data-filter-rail-toggle","");
    await expect(toggle).toHaveAttribute("data-variant","secondary");
    await waitFor(()=>expect(getComputedStyle(toggle).borderTopColor).not.toBe("rgba(0, 0, 0, 0)"));
    if (window.matchMedia(viewportAtLeast("desktop")).matches) {
      const searchFrame = canvas.getByRole("searchbox", { name: "Search resources" }).closest(".ui-input-wrap")!;
      const centre = (element: Element) => { const box = element.getBoundingClientRect(); return box.top + box.height / 2; };
      await waitFor(() => expect(Math.abs(centre(toggle) - centre(searchFrame))).toBeLessThanOrEqual(2));
    }
    if (!window.matchMedia(viewportAtLeast("tablet")).matches) {
      await waitFor(() => expect(results.getBoundingClientRect().width).toBeCloseTo(sidebarElement.parentElement!.getBoundingClientRect().width, 0));
      await expect(results.scrollWidth).toBeLessThanOrEqual(results.clientWidth + 1);
      await expect(toggle.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
    await expect(sidebar.queryByRole("radiogroup", { name: "Level" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: /^Remove filter / })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Reset filters" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Reset filters" }));
    const search = canvas.getByRole("searchbox", { name: "Search resources" });
    await userEvent.type(search, "unmatched");
    await expect(canvas.getByText("No matching resources")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Clear filters" }));
    await expect(canvas.getByRole("link", { name: /^Questions —/ })).toHaveAttribute("href",
      "/resources/library/audit-preview?from=%2Fresources-preview&label=Resources+preview");
    await expect(canvas.getByRole("button", { name: "Study list for Auditing and Ethics, Audit question paper" })).toBeVisible();
  },
};

export const CollectionLayoutsAndBookmark: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const viewSwitch = canvas.getByRole("switch", { name: "List view" });
    await expect(viewSwitch).toHaveAttribute("aria-checked", "false");
    await userEvent.click(viewSwitch);
    await expect(viewSwitch).toHaveAttribute("aria-checked", "true");
    const list = canvas.getByRole("list", { name: "Academic resources" });
    await expect(list).toBeVisible();
    const row = within(list).getByRole("listitem");
    const question = within(row).getByRole("link", { name: /^Questions —/ });
    const answer = within(row).getByRole("link", { name: /^Answers —/ });
    await expect(question).toBeVisible();
    await expect(answer).toBeVisible();
    await expect(row.querySelector("canvas")).not.toBeInTheDocument();
    if (!window.matchMedia(viewportAtLeast("tablet")).matches) {
      await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth + 1);
      await expect(question.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      await expect(answer.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
    await expect(within(row).getByText("May 2026", { exact: true })).toBeVisible();
    const bookmark = canvas.getByRole("button", { name: "Study list for Auditing and Ethics, Audit question paper" });
    await expect(bookmark).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(bookmark);
    await expect(bookmark).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("tab", { name: "Study list (1)" }));
    const handle = canvas.getByRole("button", { name: "Reorder Auditing and Ethics, May 2026" });
    await waitFor(() => {
      handle.focus();
      expect(handle).toHaveFocus();
      expect(handle).toBeVisible();
    });
  },
};

export const Unavailable: Story = {
  args: { materials: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("Resources are temporarily unavailable");
    await expect(canvas.getByRole("button", { name: "Retry" })).toBeVisible();
  },
};

export const SingleDocument: Story = {
  args: {
    materials: meta.args.materials.map(material => ({ ...material, answers: [] })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "Open Audit question paper" })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: /^Questions —/ })).not.toBeInTheDocument();
    const placeholder = canvasElement.querySelector('[data-slot="resource-cover-placeholder"]');
    const cover = canvas.getByRole("link", { name: "Open Audit question paper" });
    await expect(placeholder).toBeInTheDocument();
    await expect(placeholder?.getBoundingClientRect().width).toEqual(cover.getBoundingClientRect().width);
    await expect(canvas.getByRole("button", { name: "Study list for Auditing and Ethics, Audit question paper" })).toBeInTheDocument();
  },
};



export const ReorderAndMultipleAnswers: Story = {
  args: {
    materials: [
      ...meta.args.materials.map(material => ({ ...material, answers: [...material.answers, { view: "/resources/library/audit-extra", download: null, original: null, label: "Part II" }] })),
      ...meta.args.materials.map(material => ({ ...material, id: "other", title: "Other question paper", attempt: "January 2026", month: "2026-01" })),
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Additional answers —/ }));
    const additional = await canvas.findByRole("menuitem", { name: "Part II" });
    await waitFor(() => expect(additional).toBeVisible());
    await userEvent.keyboard("{Escape}");
    for (const button of canvas.getAllByRole("button", { name: /^Study list for/ })) await userEvent.click(button);
    await userEvent.click(canvas.getByRole("tab", { name: "Study list (2)" }));
    const move = canvas.getByRole("button", { name: "Move Other question paper" });
    move.focus();
    await userEvent.click(move);
    const earlier = await canvas.findByRole("menuitem", { name: "Move earlier" });
    await waitFor(() => expect(earlier).toBeVisible());
    await userEvent.click(earlier);
    const saved = within(canvas.getByRole("region", { name: "Saved resources" }));
    await expect(saved.getAllByRole("button", { name: /^Reorder/ })[0]).toHaveAccessibleName("Reorder Auditing and Ethics, January 2026");
  },
};




const scrollScope = "storybook-rendering-scroll";

export const PersistScrollAtBoundary: Story = {
  args: {
    sessionScope: scrollScope,
    materials: Array.from({length:18}, (_, index) => ({...meta.args.materials[0], id:`scroll-${index}`, title:`Audit question paper ${index + 1}`, paper:null, answers:[]})),
  },
  beforeEach: () => {
    const key = resourceSessionKey(scrollScope);
    sessionStorage.removeItem(key);
    return () => sessionStorage.removeItem(key);
  },
  render: args => <div style={{height:"400px"}}><ResourcesPreview {...args}/></div>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const results = canvas.getByRole("region", {name:"Resource results"});
    const key = resourceSessionKey(scrollScope);
    await waitFor(() => expect(sessionStorage.getItem(key)).not.toBeNull());
    await userEvent.click(canvas.getByRole("switch", {name:"List view"}));
    await waitFor(() => expect(results.scrollHeight).toBeGreaterThan(results.clientHeight));
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(key) ?? "{}").layout).toBe("list"));
    const before = sessionStorage.getItem(key);
    results.scrollTop = 80;
    results.dispatchEvent(new Event("scroll"));
    await expect(results.scrollTop).toBeGreaterThan(0);
    await expect(sessionStorage.getItem(key)).toBe(before);
    window.dispatchEvent(new Event("pagehide"));
    const persisted = JSON.parse(sessionStorage.getItem(key) ?? "{}");
    await expect(persisted.scroll).toBe(results.scrollTop);
    await expect(persisted.layout).toBe("list");
  },
};


/** Exercise the actual mobile shell compatibility cascade, not just a bare page. */
export const MobileWorkspaceShell: Story = {
  tags: ["responsive-boundary"],
  render: args => <div className="app-shell app-shell--r3 app-shell--floating">
    <div className="app-main">
      <header className="topbar">CA Progress</header>
      <main className="content-wrap"><ResourcesPreview {...args}/></main>
    </div>
  </div>,
  play: async ({canvasElement}) => {
    if (window.matchMedia(viewportAtLeast("desktop")).matches) return;
    const canvas=within(canvasElement);
    const shell=canvasElement.querySelector<HTMLElement>(".app-main")!;
    const pane=canvas.getByRole("region",{name:"Resource results"});
    await waitFor(()=>expect(getComputedStyle(shell).display).toBe("flex"));
    await expect(pane.clientHeight).toBeGreaterThan(0);
    await expect(pane.scrollWidth).toBeLessThanOrEqual(pane.clientWidth+1);
    const toggle=canvas.getByRole("button",{name:"Show filters"});
    const search=canvas.getByRole("searchbox",{name:"Search resources"}).closest(".ui-input-wrap")!;
    await expect(Math.abs(toggle.getBoundingClientRect().top-search.getBoundingClientRect().top)).toBeLessThanOrEqual(4);
    await expect(shell.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth+1);
    await expect(pane.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth+1);
    await expect(toggle.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth+1);
    const height=pane.clientHeight;
    await userEvent.click(toggle);
    const dialog=await within(canvasElement.ownerDocument.body).findByRole("dialog",{name:"Resource filters"});
    await expect(dialog).toBeVisible();
    await expect(pane.clientHeight).toBe(height);
    await userEvent.click(within(dialog).getByRole("button",{name:"Done"}));
    await waitFor(()=>expect(toggle).toHaveFocus());

  },
};

/** Static real-shell fixture for reviewing the phone search and filter composition. */
export const CompactVisualReview: Story = {
  render: args => <div className="app-shell app-shell--r3 app-shell--floating">
    <div className="app-main"><header className="topbar">CA Progress</header>
      <main className="content-wrap"><ResourcesPreview {...args}/></main>
    </div>
  </div>,
};
