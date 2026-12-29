import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AnimationTest } from "../app/(student)/animation-test/animation-test";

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
