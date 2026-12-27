import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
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
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Course" }), "foundation");
    await expect(canvas.getByText("No matching resources")).toBeVisible();
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Course" }), "intermediate");
    await expect(canvas.queryByRole("combobox", { name: "Subject" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("combobox", { name: "Attempt" })).not.toBeInTheDocument();
    for (const label of ["Questions", "Answers"]) {
      const link = canvas.getByRole("link", { name: label });
      await expect(link).toBeVisible();
      await expect(link.querySelector("canvas")).toBeInTheDocument();
      await userEvent.hover(link);
      const tooltip = await within(canvasElement.ownerDocument.body).findByRole("tooltip", { name: label });
      await waitFor(() => expect(tooltip).toBeVisible());
      await userEvent.unhover(link);
    }
    await userEvent.click(canvas.getByRole("button", { name: "More filters" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Filter resources" });
    await userEvent.selectOptions(within(sheet).getByRole("combobox", { name: "Group" }), "Group II");
    await userEvent.selectOptions(within(sheet).getByRole("combobox", { name: "Subject" }), "Auditing and Ethics");
    await userEvent.selectOptions(within(sheet).getByRole("combobox", { name: "Attempt" }), "May 2026");
    await userEvent.click(within(sheet).getByRole("button", { name: "Apply filters" }));
    await expect(canvas.getByRole("button", { name: "Remove filter Audit" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Remove filter May 2026" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Remove filter Group II" }));
    const search = canvas.getByRole("searchbox", { name: "Search resources" });
    await userEvent.type(search, "unmatched");
    await expect(canvas.getByText("No matching resources")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Clear filters" }));
    await expect(canvas.getByRole("link", { name: "Questions" })).toHaveAttribute("href",
      "/resources/library/audit-preview?from=%2Fresources-preview&label=Resources+preview");
    await expect(canvas.getByRole("button", { name: "Study list for Auditing and Ethics, Audit question paper" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Card view" }));
    await userEvent.click(within(canvasElement.ownerDocument.body).getByRole("menuitem", { name: "List view" }));
    const list = canvas.getByRole("list", { name: "Academic resources" });
    await expect(list).toBeVisible();
    const row = within(list).getByRole("listitem");
    const question = within(row).getByRole("link", { name: "Questions" });
    const answer = within(row).getByRole("link", { name: "Answers" });
    await expect(question.querySelector("canvas")).toBeInTheDocument();
    await expect(answer.querySelector("canvas")).toBeInTheDocument();
    await expect(within(row).getByRole("heading", { name: "May 2026" }).getBoundingClientRect().left)
      .toBeGreaterThanOrEqual(answer.getBoundingClientRect().right);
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
    await expect(canvas.queryByRole("link", { name: "Questions" })).not.toBeInTheDocument();
    const placeholder = canvasElement.querySelector('[data-slot="resource-cover-placeholder"]');
    const cover = canvas.getByRole("link", { name: "Open Audit question paper" });
    await expect(placeholder).toBeInTheDocument();
    await expect(placeholder?.getBoundingClientRect().width).toEqual(cover.getBoundingClientRect().width);
    await expect(canvas.getByRole("button", { name: "Study list for Auditing and Ethics, Audit question paper" })).toBeInTheDocument();
  },
};
