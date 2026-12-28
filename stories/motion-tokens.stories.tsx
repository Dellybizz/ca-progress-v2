import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { parseMotionTime } from "../lib/design/motion-duration.mjs";
import { Button } from "../components/ui/button";

function Example() {
  return <div className="ca:flex ca:gap-2">
    <Button>Shared button</Button>
    <span className="ca:transition-opacity">Tailwind transition</span>
  </div>;
}

const meta = { title: "Appearance/Motion tokens", component: Example } satisfies Meta<typeof Example>;
export default meta;

export const TimingAndEasing: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Shared button" });
    const utility = canvas.getByText("Tailwind transition");
    const root = canvasElement.ownerDocument.documentElement;
    const duration = (node: HTMLElement) => {
      const first = getComputedStyle(node).transitionDuration.split(",")[0].trim();
      return parseMotionTime(first);
    };

    if (root.dataset.reduceMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await expect(duration(button)).toBeLessThan(1);
      await expect(duration(utility)).toBeLessThan(1);
      return;
    }

    await expect(duration(button)).toBeCloseTo(parseMotionTime(getComputedStyle(root).getPropertyValue("--motion-fast")));
    await expect(duration(utility)).toBeCloseTo(parseMotionTime(getComputedStyle(root).getPropertyValue("--motion-base")));
    const fast = root.style.getPropertyValue("--motion-fast");
    const base = root.style.getPropertyValue("--motion-base");
    const ease = root.style.getPropertyValue("--ease-standard");
    try {
      root.style.setProperty("--motion-fast", "215ms");
      root.style.setProperty("--motion-base", "275ms");
      root.style.setProperty("--ease-standard", "linear");
      await expect(duration(button)).toBeCloseTo(215);
      await expect(duration(utility)).toBeCloseTo(275);
      await expect(getComputedStyle(button).transitionTimingFunction).toMatch(/^linear\b/);
      await expect(getComputedStyle(utility).transitionTimingFunction).toBe("linear");
    } finally {
      for (const [property, value] of [["--motion-fast", fast], ["--motion-base", base], ["--ease-standard", ease]]) {
        if (value) root.style.setProperty(property, value);
        else root.style.removeProperty(property);
      }
    }
  },
};
