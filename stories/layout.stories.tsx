import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { AdaptiveGrid, ResponsiveFieldGroup, ResponsiveField } from "../components/ui/layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { containerWidths } from "../lib/design/responsive";

function LayoutExample() {
  const [width, setWidth] = useState(containerWidths["layout-row"] - 1);
  const [value, setValue] = useState("");
  return <div className="ca:grid ca:min-w-0 ca:gap-3">
    <div className="ca:flex ca:flex-wrap ca:gap-2">
      <Button onClick={() => setWidth(containerWidths["layout-row"] - 1)}>Narrow</Button>
      <Button onClick={() => setWidth(containerWidths["layout-row"])}>At breakpoint</Button>
      <Button onClick={() => setWidth(960)}>Wide</Button>
      <Button onClick={() => setWidth(280)}>Compact</Button>
    </div>
    {/* Synthetic geometry control for the real shared components. */}
    <div data-testid="layout-panel" style={{width, maxWidth:"100%"}}>
      <ResponsiveFieldGroup>
        <ResponsiveField data-testid="responsive-field"><span>Study context</span><Input name="chapter" label="Chapter" value={value} onChange={e => setValue(e.target.value)}/></ResponsiveField>
      </ResponsiveFieldGroup>
      <AdaptiveGrid layout="metrics" data-testid="metrics">
        {["Accounting", "Law", "Tax", "Audit"].map(title => <Card key={title}><CardHeader title={title}/><CardBody>Study progress</CardBody></Card>)}
      </AdaptiveGrid>
      <Card><CardHeader title="Long study progress heading" action={<Button>Review progress</Button>}/><CardBody>All actions remain available.</CardBody></Card>
    </div>
  </div>;
}
const meta = { title: "Layout/Adaptive content", component: LayoutExample, tags: ["responsive-boundary"] } satisfies Meta<typeof LayoutExample>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ReflowAndState: Story = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const panel = canvas.getByTestId("layout-panel");
    const field = canvas.getByTestId("responsive-field");
    const grid = canvas.getByTestId("metrics");
    const input = canvas.getByRole("textbox", {name:"Chapter"});
    const columns = () => getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const check = async () => {
      const width = panel.getBoundingClientRect().width;
      await expect(getComputedStyle(field).flexDirection).toBe(width >= containerWidths["layout-row"] ? "row" : "column");
      await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth + 1);
      await expect(canvas.getByRole("button",{name:"Review progress"})).toBeVisible();
    };
    await waitFor(check);
    await userEvent.type(input, "Module 2");
    await userEvent.click(canvas.getByRole("button",{name:"At breakpoint"}));
    await waitFor(check);
    await expect(input).toHaveValue("Module 2");
    await userEvent.click(canvas.getByRole("button",{name:"Wide"}));
    await waitFor(check);
    const wideColumns = columns();
    await userEvent.click(canvas.getByRole("button",{name:"Compact"}));
    await waitFor(async () => { await check(); await expect(columns()).toBe(1); });
    await expect(wideColumns).toBeGreaterThanOrEqual(columns());
    await expect(input).toHaveValue("Module 2");
    await expect(canvas.getByRole("button",{name:"Review progress"})).toBeEnabled();
  },
};

export const IntrinsicFill: Story = {
  render: () => <div style={{width:960,maxWidth:"100%"}} className="ca:grid ca:gap-3"><AdaptiveGrid layout="metrics" flow="fit" data-testid="fit"><Card><CardBody>One</CardBody></Card><Card><CardBody>Two</CardBody></Card></AdaptiveGrid><AdaptiveGrid layout="metrics" flow="fill" equalRows density="compact" data-testid="fill"><Card><CardBody>One</CardBody></Card><Card><CardBody>Two</CardBody></Card></AdaptiveGrid></div>,
  play: async ({canvasElement}) => {
    const canvas=within(canvasElement);
    const fit=canvas.getByTestId("fit");
    const fill=canvas.getByTestId("fill");
    await expect(fit).toHaveAttribute("data-auto-cols","auto-fit");
    await expect(fill).toHaveAttribute("data-auto-cols","auto-fill");
    await expect(fill).toHaveAttribute("data-equal-rows","true");
    await expect(fill.childElementCount).toBe(2);
    await expect(fit.childElementCount).toBe(2);
    await expect(fill.scrollWidth).toBeLessThanOrEqual(fill.clientWidth+1);
  },
};
