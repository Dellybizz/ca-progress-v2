import axe from "axe-core";
import { expect } from "storybook/test";

/** Check a production control while the interactive state is still visible. */
export async function checkAccessibility(scope: HTMLElement) {
  const { violations } = await axe.run(scope, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
  });
  await expect(violations.map(({ id, help, nodes }) => ({
    rule: id,
    help,
    targets: nodes.map(node => ({ selector: node.target, detail: node.failureSummary })),
  }))).toEqual([]);
}
