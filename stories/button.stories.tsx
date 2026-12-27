import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { Button } from "../components/ui/button";

const meta = { title: "Controls/Button", component: Button, args: { children: "Save changes", onClick: fn() }, argTypes: { variant: { control: "select", options: ["primary", "secondary", "ghost", "danger"] }, size: { control: "select", options: ["sm", "md", "lg"] } } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Primary: Story = { play: async ({ canvasElement, args }) => { await userEvent.click(within(canvasElement).getByRole("button", { name: "Save changes" })); await expect(args.onClick).toHaveBeenCalledTimes(1); } };
export const Secondary: Story = { args: { variant: "secondary" } };
export const Ghost: Story = { args: { variant: "ghost" } };
export const Danger: Story = { args: { variant: "danger", children: "Delete draft" } };
export const Loading: Story = { args: { isLoading: true, loadingLabel: "Saving…" }, play: async ({canvasElement}) => { await expect(within(canvasElement).getByRole("button", {name: "Saving…"})).toBeDisabled(); } };
export const Disabled: Story = { args: { disabled: true } };
export const Small: Story = { args: { size: "sm" } };
export const Large: Story = { args: { size: "lg" } };
