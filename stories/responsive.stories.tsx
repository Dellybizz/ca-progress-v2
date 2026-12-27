import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { DataTable } from "../components/ui/data-view";
import { Button } from "../components/ui/button";
import { viewportWidths, containerWidths, viewportAtLeast } from "../lib/design/responsive";

const rows = [{ id: 1, name: "Accounting", status: "Reviewed" }];
function ResponsiveExample() {
  const [width, setWidth] = useState(containerWidths["data-table"] - 1);
  return <div className="ca:grid ca:gap-3 ca:min-w-0">
    <div data-testid="tablet" className="ca:hidden ca:tablet:block">Tablet layout</div>
    <div data-testid="desktop" className="ca:hidden ca:desktop:block">Desktop layout</div>
    <div data-testid="wide" className="ca:hidden ca:wide:block">Wide layout</div>
    <div className="ca:flex ca:flex-wrap ca:gap-2">
      <Button onClick={() => setWidth(containerWidths["data-table"] - 1)}>Narrow panel</Button>
      <Button onClick={() => setWidth(containerWidths["data-table"])}>Expand panel</Button>
    </div>
    {/* Measured synthetic fixture, not production layout styling. */}
    <div data-testid="panel" style={{ width, maxWidth: "100%" }}>
      <DataTable caption="Example resources" rows={rows} rowKey={row => row.id}
        columns={[{ key: "name", label: "Subject", render: row => row.name, priority: "primary" },
          { key: "status", label: "Status", render: row => row.status }]}/>
    </div>
  </div>;
}
const meta = { title: "Foundation/Responsive boundaries", component: ResponsiveExample, tags: ["responsive-boundary"] } satisfies Meta<typeof ResponsiveExample>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ViewportAndContainer: Story = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    for (const role of ["tablet","desktop","wide"] as const) {
      const expected = window.matchMedia(viewportAtLeast(role)).matches;
      await expect(expected).toBe(window.innerWidth >= viewportWidths[role]);
      if(expected) await expect(canvas.getByTestId(role)).toBeVisible();
      else await expect(canvas.getByTestId(role)).not.toBeVisible();
    }
    const panel = canvas.getByTestId("panel");
    const table = canvas.getByRole("table",{name:"Example resources"});
    const row = table.querySelector("tbody tr")!;
    const label = row.querySelector('[data-slot="table-cell-label"]')!;
    const check = async () => {
      const width = panel.getBoundingClientRect().width;
      const available = panel.parentElement!.getBoundingClientRect().width;
      const wide = width >= containerWidths["data-table"];
      await expect(width).toBeLessThanOrEqual(available + 1);
      await expect(table).toBeVisible();
      await expect(getComputedStyle(row).display).toBe(wide ? "table-row" : "grid");
      if(wide) await expect(label).not.toBeVisible();
      else await expect(label).toBeVisible();
      await expect(canvas.getByRole("table",{name:"Example resources"})).toBe(table);
      await expect(table.querySelectorAll("tbody tr").length).toBe(rows.length);
    };
    await waitFor(check);
    await userEvent.click(canvas.getByRole("button",{name:"Expand panel"}));
    await waitFor(check);
    await userEvent.click(canvas.getByRole("button",{name:"Narrow panel"}));
    await waitFor(check);
  },
};

