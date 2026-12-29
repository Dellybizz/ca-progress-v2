import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useLayoutEffect, useState } from "react";
import { pageMotionAllowed } from "../lib/shell/page-motion-eligibility";
import { Button } from "../components/ui/button";
import { beginPageCapture, interruptPageCapture, prefersImmediatePage, recordPageCommit } from "../lib/shell/page-transition";

const first = "overview";
const second = "study";

function Example() {
  const [section, setSection] = useState(first);
  useLayoutEffect(() => {
    recordPageCommit(document, second);
    recordPageCommit(document, first);
    return () => interruptPageCapture(document);
  }, []);
  useLayoutEffect(() => { recordPageCommit(document, section); }, [section]);

  function switchPage() {
    const next = section === first ? second : first;
    const update = () => setSection(next);
    if (!beginPageCapture(document, window, next, update)) update();
  }
  return <>
    <Button onClick={switchPage}>Switch sample page</Button>
    <main data-page-transition-content><h2>{section === first ? "Sample overview" : "Sample study page"}</h2></main>
  </>;
}

const meta = { title: "Navigation/Page transition", component: Example } satisfies Meta<typeof Example>;
export default meta;

export const CommittedNavigation: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const search = new URLSearchParams();
    for (const path of ["/resources", "/resources-preview", "/resources/library", "/planner", "/planner/today"]) {
      await expect(pageMotionAllowed(path, search)).toBe(false);
    }
    await expect(pageMotionAllowed("/progress", search)).toBe(true);
    await expect(pageMotionAllowed("/dashboard", search)).toBe(true);
    const canvas = within(canvasElement);
    const doc = canvasElement.ownerDocument;
    const root = doc.documentElement;
    const button = canvas.getByRole("button", { name: "Switch sample page" });
    const usesNative = typeof doc.startViewTransition === "function" && !prefersImmediatePage(doc, window);
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver(records => changes.push(...records));
    observer.observe(root, { attributes: true, attributeFilter: ["data-native-page-transition"] });
    try {
      await userEvent.click(button);
      await waitFor(() => expect(canvas.getByRole("heading", { name: "Sample study page" })).toBeVisible());
      await expect(button).toHaveFocus();
      await waitFor(() => expect(root).not.toHaveAttribute("data-native-page-transition"));
      if (usesNative) await expect(changes.length).toBeGreaterThan(0);
      else await expect(changes).toHaveLength(0);
    } finally {
      observer.disconnect();
    }
  },
};
