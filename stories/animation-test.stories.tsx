import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { viewportAtLeast } from "../lib/design/responsive";
import { motionMode } from "../lib/design/motion-policy.mjs";
import { LayoutMotionGroup } from "../components/ui/layout-motion";
import { AnimationTest, CardLayoutExample } from "../app/(student)/animation-test/animation-test";

const meta = { title: "Pages/Animation test", component: AnimationTest } satisfies Meta<typeof AnimationTest>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MotionScenarios: Story = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    if(window.matchMedia(viewportAtLeast("desktop")).matches){
    const rail = within(canvas.getByRole("complementary", {name:"Demo filter rail"}));
    await userEvent.click(rail.getByRole("button", {name:"Hide filters"}));
    await expect(rail.getByRole("button", {name:"Show filters"})).toHaveAttribute("aria-expanded","false");
    await userEvent.click(rail.getByRole("button", {name:"Show filters"}));
    await waitFor(()=>expect(rail.getByRole("radiogroup",{name:"Group"})).toBeVisible());
    }else{
      const trigger=canvas.getByRole("button",{name:"Show filters"});
      await userEvent.click(trigger);
      const dialog=await body.findByRole("dialog",{name:"Demo filter rail"});
      await expect(within(dialog).getByRole("radiogroup",{name:"Group"})).toBeVisible();
      await userEvent.click(within(dialog).getByRole("button",{name:"Done"}));
      await waitFor(()=>expect(dialog).not.toBeInTheDocument());
    }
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
    const reduceProjection = motionMode(canvasElement.ownerDocument) !== "full";
    const transforms: string[] = [];
    const observer = new MutationObserver(() => {
      if (card.style.transform && card.style.transform !== "none") transforms.push(card.style.transform);
    });
    await waitFor(() => expect(card).toHaveAttribute("data-layout-projected", reduceProjection ? "off" : "position"));
    observer.observe(card, { attributes: true, attributeFilter: ["style"] });
    try {
      await userEvent.click(trigger);
      const reordered = list.getAllByRole("listitem");
      await expect(reordered[2]).toBe(card);
      await expect(reordered[0]).toHaveTextContent("Law");
      await expect(trigger).toHaveFocus();
      if (!reduceProjection) {
        await waitFor(() => expect(transforms.length).toBeGreaterThan(0));
        const matrix = new DOMMatrixReadOnly(transforms[0]);
        await expect(matrix.a).toBe(1);
        await expect(matrix.d).toBe(1);
      }
      await waitFor(() => expect(getComputedStyle(card).transform).toBe("none"));
      if (reduceProjection) await expect(transforms).toEqual([]);
    } finally {
      observer.disconnect();
    }
  },
};

export const LightweightMotion: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const root = canvasElement.ownerDocument.documentElement;
    const preview = canvas.getByRole("button", { name: "Preview lightweight motion" });
    await userEvent.click(preview);
    try {
      const reduced = root.dataset.motionMode === "reduced";
      await waitFor(() => expect(canvas.getByText(`Motion mode: ${reduced ? "Reduced" : "Lightweight"}`)).toBeVisible());
      const cards = within(canvas.getByRole("list", { name: "Reflow example cards" }));
      const card = cards.getAllByRole("listitem")[0];
      await expect(card).toHaveAttribute("data-layout-projected", "off");
      await userEvent.click(canvas.getByRole("button", { name: "Rotate cards" }));
      await expect(cards.getAllByRole("listitem")[2]).toBe(card);
      await userEvent.click(canvas.getByRole("button", { name: "Show loading" }));
      const loading = canvas.getByRole("progressbar", { name: "Preparing sample" });
      const fill = loading.firstElementChild!;
      await expect(getComputedStyle(fill).animationName).toBe("none");
      await expect(fill.getBoundingClientRect().width).toBeGreaterThan(0);
      await expect(loading).not.toHaveAttribute("aria-valuenow");
      await userEvent.click(canvas.getByRole("button", { name: "Change progress" }));
      await expect(canvas.getByRole("progressbar", { name: "Sample progress" })).toHaveAttribute("aria-valuenow", "40");
    } finally {
      await userEvent.click(preview);
    }
    await waitFor(() => expect(root).not.toHaveAttribute("data-motion-preview"));
  },
};
