import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { Select } from "../components/ui/select";
const meta = { title: "Controls/Select", component: Select, args: { name: "subject", label: "Subject", children: <><option value="accounts">Accounting</option><option value="law">Law</option></> } } satisfies Meta<typeof Select>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default: Story = { play: async ({canvasElement}) => { const select=within(canvasElement).getByRole("combobox", {name:"Subject"}); await userEvent.selectOptions(select,"law"); await expect(select).toHaveValue("law"); } };
export const Error: Story = { args: { error:"Choose a subject." } };
export const Disabled: Story = { args: { disabled:true } };

export const IndependentFieldIds: Story = {
  render: () => <><Select name="same" label="First subject" hint="First hint"><option>Law</option></Select><Select name="same" label="Second subject" error="Select a subject"><option>Accounts</option></Select></>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const first = canvas.getByRole("combobox", {name:"First subject"});
    const second = canvas.getByRole("combobox", {name:"Second subject"});
    await expect(first.id).not.toBe(second.id);
    await expect(first).toHaveAccessibleDescription("First hint");
    await expect(second).toHaveAttribute("aria-invalid","true");
  },
};
