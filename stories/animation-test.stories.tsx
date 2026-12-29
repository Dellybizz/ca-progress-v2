import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { LayoutMotionGroup } from "../components/ui/layout-motion";
import { AnimationTest, CardLayoutExample } from "../app/(student)/animation-test/animation-test";

const meta = { title: "Pages/Animation test", component: AnimationTest } satisfies Meta<typeof AnimationTest>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MotionScenarios: Story = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const rail = within(canvas.getByRole("complementary", {name:"Demo filter rail"}));
    await userEvent.click(rail.getByRole("button", {name:"Hide filters"}));
    await expect(rail.getByRole("button", {name:"Show filters"})).toHaveAttribute("aria-expanded","false");
    await userEvent.click(rail.getByRole("button", {name:"Show filters"}));
    await waitFor(()=>expect(rail.getByRole("radiogroup",{name:"Group"})).toBeVisible());
    for (const [trigger,title] of [["Open modal","Modal transition"],["Open side drawer","Side drawer transition"],["Open filter sheet","Filter sheet transition"]]) {
      const button = canvas.getByRole("button",{name:trigger});
      await userEvent.click(button);
      const dialog = await body.findByRole("dialog",{name:title});
      await waitFor(()=>expect(dialog).toBeVisible());
      await userEvent.keyboard("{Escape}");
      await waitFor(()=>expect(body.queryByRole("dialog",{name:title})).not.toBeInTheDocument());
      await waitFor(()=>expect(button).toHaveFocus());
    }
    const view=canvas.getByRole("switch",{name:"List view"});
    await userEvent.click(view);
    await expect(view).toHaveAttribute("aria-checked","true");
    await userEvent.click(canvas.getByRole("button",{name:"Change progress"}));
    await expect(canvas.getByRole("progressbar",{name:"Sample progress"})).toHaveAttribute("aria-valuenow","40");
  },
};


export const LayoutReflow: Story = {
  render: () => <LayoutMotionGroup><CardLayoutExample/></LayoutMotionGroup>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = within(canvas.getByRole("list", { name: "Reflow example cards" }));
    const card = list.getAllByRole("listitem")[0];
    const trigger = canvas.getByRole("button", { name: "Rotate cards" });
    const root = canvasElement.ownerDocument.documentElement;
    const reduced = root.dataset.reduceMotion === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const transforms: string[] = [];
    const observer = new MutationObserver(() => {
      if (card.style.transform && card.style.transform !== "none") transforms.push(card.style.transform);
    });
    await waitFor(() => expect(card).toHaveAttribute("data-layout-projected", reduced ? "off" : "position"));
    observer.observe(card, { attributes: true, attributeFilter: ["style"] });
    try {
      await userEvent.click(trigger);
      const reordered = list.getAllByRole("listitem");
      await expect(reordered[2]).toBe(card);
      await expect(reordered[0]).toHaveTextContent("Law");
      await expect(trigger).toHaveFocus();
      if (!reduced) {
        await waitFor(() => expect(transforms.length).toBeGreaterThan(0));
        const matrix = new DOMMatrixReadOnly(transforms[0]);
        await expect(matrix.a).toBe(1);
        await expect(matrix.d).toBe(1);
      }
      await waitFor(() => expect(getComputedStyle(card).transform).toBe("none"));
      if (reduced) await expect(transforms).toEqual([]);
    } finally {
      observer.disconnect();
    }
  },
};
