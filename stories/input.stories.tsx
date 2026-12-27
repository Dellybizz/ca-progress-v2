import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { Input } from "../components/ui/input";
import { Icon } from "../components/ui/icon";
const meta = { title: "Controls/Input", component: Input, args: { label: "Search chapters", name: "chapter", placeholder: "Type a chapter name", hint: "Search all subjects." } } satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { play: async ({canvasElement}) => { const input=within(canvasElement).getByRole("textbox", {name:/^Search chapters/}); await userEvent.type(input,"Accounting"); await expect(input).toHaveValue("Accounting"); } };
export const Error: Story = { args: { label: "Email", type: "email", error: "Enter a valid email address.", defaultValue: "invalid" } };
export const LeadingIcon: Story = { args: { leading: <Icon name="search" size="small"/> } };
export const Disabled: Story = { args: { disabled: true } };

export const IndependentFieldIds: Story = {
  render: () => <><p id="external-field-help">Shared guidance.</p><Input name="same" label="First field" hint="First hint" aria-describedby="external-field-help"/><Input name="same" label="Second field" error="Second error" aria-invalid={false}/></>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const first = canvas.getByRole("textbox", {name:"First field"});
    const second = canvas.getByRole("textbox", {name:"Second field"});
    await expect(first.id).not.toBe(second.id);
    await expect(first).toHaveAccessibleDescription("Shared guidance. First hint");
    await expect(second).toHaveAccessibleDescription("Second error");
    await expect(second).toHaveAttribute("aria-invalid","true");
  },
};
