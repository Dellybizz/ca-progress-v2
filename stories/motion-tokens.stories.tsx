import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { parseMotionTime } from "../lib/design/motion-duration.mjs";
import { Button } from "../components/ui/button";
import { Icon } from "../components/ui/icon";
import { ViewerFullscreenButton } from "../components/viewers/viewer-fullscreen-button";
import { Tabs } from "../components/ui/tabs";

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


function FeedbackControls() {
  const [saved, setSaved] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  return <>
    <Button variant="ghost" aria-pressed={saved} onClick={() => setSaved(value => !value)}>
      <Icon name="bookmark" data-selection-indicator="" /> Bookmark
    </Button>
    <Button disabled>Unavailable</Button>
    <div className="ca-viewer-actions">
      <ViewerFullscreenButton active={fullscreen} onToggle={() => setFullscreen(value => !value)} />
    </div>
    <Tabs items={[
      { value: "questions", label: "Questions", content: <p>Question papers</p> },
      { value: "answers", label: "Answers", content: <p>Suggested answers</p> },
    ]} />
  </>;
}

export const InteractionFeedback: StoryObj<typeof meta> = {
  render: () => <FeedbackControls />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Bookmark" });
    const disabled = canvas.getByRole("button", { name: "Unavailable" });
    const questions = canvas.getByRole("tab", { name: "Questions" });
    const answers = canvas.getByRole("tab", { name: "Answers" });
    const indicator = button.querySelector("svg")!;
    const bounds = button.getBoundingClientRect();
    const pointer = (element: Element, type: string, pointerType: string) =>
      element.dispatchEvent(new PointerEvent(type, { pointerType, pointerId: 1, bubbles: true, isPrimary: true }));

    pointer(button, "pointerenter", "mouse");
    await expect(button).toHaveAttribute("data-interaction-hover");
    pointer(button, "pointerleave", "mouse");
    await expect(button).not.toHaveAttribute("data-interaction-hover");

    pointer(button, "pointerenter", "touch");
    await expect(button).not.toHaveAttribute("data-interaction-hover");
    pointer(button, "pointerdown", "touch");
    await expect(button).toHaveAttribute("data-interaction-press");
    await expect(button.getBoundingClientRect().width).toBe(bounds.width);
    await expect(button.getBoundingClientRect().height).toBe(bounds.height);
    pointer(canvasElement, "pointercancel", "touch");
    await expect(button).not.toHaveAttribute("data-interaction-press");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    pointer(button, "pointerenter", "mouse");
    await expect(button).not.toHaveAttribute("data-interaction-hover");
    pointer(disabled, "pointerdown", "mouse");
    await expect(disabled).not.toHaveAttribute("data-interaction-press");
    pointer(canvasElement, "pointerup", "mouse");

    button.focus();
    await userEvent.keyboard(" ");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(getComputedStyle(indicator).fill).toBe(getComputedStyle(indicator).color));
    await userEvent.keyboard("{Enter}");
    await expect(button).toHaveAttribute("aria-pressed", "false");

    const fullscreen = canvas.getByRole("button", { name: "Enter full screen" });
    await expect(fullscreen).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(fullscreen);
    const exit = canvas.getByRole("button", { name: "Exit full screen" });
    await expect(exit).toHaveAttribute("aria-pressed", "true");
    await expect(exit).not.toHaveAttribute("data-interaction-press");

    questions.focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(answers).toHaveFocus();
    await expect(answers).toHaveAttribute("aria-selected", "true");
    await expect(questions).toHaveAttribute("aria-selected", "false");
    await waitFor(() => expect(getComputedStyle(answers, "::after").opacity).toBe("1"));
    await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Suggested answers");

    const root = canvasElement.ownerDocument.documentElement;
    const reduced = root.dataset.reduceMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const selectionTiming = parseMotionTime(getComputedStyle(answers, "::after").transitionDuration);
    if (reduced) await expect(selectionTiming).toBeLessThan(1);
    else await expect(selectionTiming).toBeCloseTo(parseMotionTime(getComputedStyle(root).getPropertyValue("--motion-fast")));
  },
};
