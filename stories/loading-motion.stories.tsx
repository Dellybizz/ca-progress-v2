import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../components/ui/button";
import { Progress } from "../components/ui/progress";
import { LoadingRegion, Skeleton } from "../components/ui/skeleton";

function Example() {
  const [value, setValue] = useState<number | null>(null);

  return <>
    <LoadingRegion label="Loading preview"><Skeleton /></LoadingRegion>
    <Button isLoading loadingLabel="Saving">Save</Button>
    <Progress label="File prepared" value={value} max={4} showValue />
    <Button onClick={() => setValue(value === null ? 0 : value + 1)}>Receive progress</Button>
  </>;
}

const meta = { title: "Feedback/Loading and progress motion", component: Example } satisfies Meta<typeof Example>;
export default meta;

export const ProgressUpdates: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const root = canvasElement.ownerDocument.documentElement;
    const reduced = root.dataset.reduceMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const progress = canvas.getByRole("progressbar", { name: "File prepared" });
    const fill = progress.querySelector<HTMLElement>("[data-slot=progress-indicator]")!;
    const spinner = canvas.getByRole("button", { name: "Saving" }).querySelector(".ui-button__spinner")!;
    const skeleton = canvasElement.querySelector("[data-slot=skeleton]")!;
    await expect(canvas.getByRole("status")).toHaveTextContent("Loading preview");
    await expect(progress).not.toHaveAttribute("aria-valuenow");
    await expect(canvas.queryByText("0%")).not.toBeInTheDocument();
    await expect(getComputedStyle(spinner).animationName).toBe(reduced ? "none" : "ca-loading-spin");
    await expect(getComputedStyle(skeleton, "::after").animationName).toBe(reduced ? "none" : "ca-loading-shimmer");
    await expect(getComputedStyle(fill).animationName).toBe(reduced ? "none" : "ca-loading-progress");
    if (reduced) await expect(fill.getBoundingClientRect().width).toBeGreaterThan(0);

    const receive = canvas.getByRole("button", { name: "Receive progress" });
    await userEvent.click(receive);
    await expect(progress).toHaveAttribute("aria-valuenow", "0");
    await expect(getComputedStyle(fill).animationName).toBe("none");
    await expect(getComputedStyle(fill).transitionProperty).toBe(reduced ? "none" : "width");
    await userEvent.click(receive);
    await expect(progress).toHaveAttribute("aria-valuenow", "1");
    await expect(progress).toHaveAttribute("aria-valuemax", "4");
    await expect(canvas.getByText("25%")).toBeVisible();
    await waitFor(() => expect(fill.getBoundingClientRect().width / progress.getBoundingClientRect().width).toBeCloseTo(.25, 2));
    await expect(receive).toHaveFocus();
  },
};
