import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import { SwipeCarousel } from "../components/ui/swipe-carousel";
import { SwipeExample } from "../app/(student)/design-system-test/swipe-example";

const meta = {
  title: "Interactions/Swipe carousel",
  component: SwipeExample,
  subcomponents: { SwipeCarousel },
} satisfies Meta<typeof SwipeExample>;
export default meta;

export const Keyboard: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const previous = canvas.getByRole("button", { name: "Previous slide" });
    const next = canvas.getByRole("button", { name: "Next slide" });

    await expect(previous).toHaveAttribute("aria-disabled", "true");
    next.focus();
    await userEvent.keyboard("{Enter} ");
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Practice, 3 of 3"));
    await expect(next).toHaveFocus();
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await expect(canvas.getAllByRole("group", { name: /of 3/ })).toHaveLength(1);
    await userEvent.click(previous);
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Study, 2 of 3"));
  },
};

export const Touch: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const track = canvas.getByRole("group", { name: "Plan, 1 of 3" });
    const { x, y, width, height } = track.getBoundingClientRect();
    const clientX = x + width * 0.75;
    const clientY = y + height / 2;

    function touch(type: string, nextX: number, nextY: number) {
      const point = new window.Touch({ identifier: 1, target: track, clientX: nextX, clientY: nextY });
      const event = new window.TouchEvent(type, {
        bubbles: true, cancelable: true, changedTouches: [point],
        touches: type === "touchend" ? [] : [point],
      });
      fireEvent(track, event);
      return event.defaultPrevented;
    }

    await expect(window.getComputedStyle(track.parentElement!).touchAction).toBe("pan-y pinch-zoom");
    touch("touchstart", clientX, clientY);
    await expect(touch("touchmove", clientX - 5, clientY + 60)).toBe(false);
    touch("touchend", clientX - 5, clientY + 60);
    await expect(canvas.getByRole("status")).toHaveTextContent("Plan, 1 of 3");

    touch("touchstart", clientX, clientY);
    await expect(touch("touchmove", clientX - width / 2, clientY)).toBe(true);
    touch("touchend", clientX - width / 2, clientY);
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Study, 2 of 3"));
  },
};
