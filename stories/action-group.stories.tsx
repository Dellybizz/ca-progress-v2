import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { ActionGroup, ActionGroupItem } from "../components/ui/action-group";
import { Button } from "../components/ui/button";

function Example() {
  const [active, setActive] = useState("Grid");
  return <>
    <Button>Before choices</Button>
    <ActionGroup label="File views">
      {["Grid", "Disabled", "List"].map(value =>
        <ActionGroupItem key={value} active={active === value} disabled={value === "Disabled"}>
          <Button type="button" disabled={value === "Disabled"} aria-pressed={active === value} onClick={() => setActive(value)}>{value}</Button>
        </ActionGroupItem>)}
    </ActionGroup>
    <Button>After choices</Button>
  </>;
}

const meta = { title: "Interactions/Action group", component: Example } satisfies Meta<typeof Example>;
export default meta;
export const Keyboard: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("button", { name: "Before choices" }).focus();
    await userEvent.tab();
    const grid = canvas.getByRole("button", { name: "Grid" });
    const list = canvas.getByRole("button", { name: "List" });
    await waitFor(() => expect(grid).toHaveFocus());
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(list).toHaveFocus());
    await expect(grid).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(list).toHaveAttribute("aria-pressed", "true"));
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "After choices" })).toHaveFocus();
  },
};
