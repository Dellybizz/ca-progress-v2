import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { LoadingRegion, Skeleton } from "../components/ui/skeleton";
const meta={title:"Feedback/Skeleton",component:Skeleton,args:{width:"100%",height:16}} satisfies Meta<typeof Skeleton>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const LoadingCard:Story={render:()=> <LoadingRegion className="ca:grid ca:gap-3" label="Loading study overview"><Skeleton width="60%" height={24}/><Skeleton/><Skeleton width="80%"/></LoadingRegion>, play: async ({canvasElement}) => {
  const state = within(canvasElement).getByRole("status");
  await expect(state).toHaveTextContent("Loading study overview");
  await expect(state.closest("[aria-busy=true]")).toBeNull();
  const busy = canvasElement.querySelector("[data-slot=loading-state]");
  await expect(busy).toHaveAttribute("aria-busy", "true");
  const skeletons = canvasElement.querySelectorAll("[data-slot=skeleton]");
  await expect(skeletons).toHaveLength(3);
  for (const skeleton of skeletons) {
    await expect(skeleton).toHaveAttribute("aria-hidden", "true");
    const doc = skeleton.ownerDocument;
    if (doc.documentElement.dataset.reduceMotion === "true" || doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await expect(getComputedStyle(skeleton, "::after").display).toBe("none");
    }
  }
}};
