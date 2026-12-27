import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AppShell } from "../components/shell/app-shell";

const meta = {
  title: "Application/Workspace layout",
  component: AppShell,
  args: {
    viewer: { authenticated: false, label: "Guest", initial: "G" },
    children: <h1>Workspace preview</h1>,
  },
  parameters: { nextjs: { navigation: { pathname: "/dashboard" } } },
} satisfies Meta<typeof AppShell>;
export default meta;

type Story = StoryObj<typeof meta>;
export const Student: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const skip = canvas.getByRole("link", { name: "Skip to content" });
    const main = canvas.getByRole("main");
    skip.focus();
    await expect(skip).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(main).toHaveFocus();
  },
};

export const Operations: Story = {
  args: { area: "admin" },
  parameters: { nextjs: { navigation: { pathname: "/admin" } } },
  play: async ({ canvasElement }) => {
    const desktop = canvasElement.querySelector(".desktop-sidebar");
    await expect(desktop?.querySelector('[data-sidebar="content"] nav')).toBeInTheDocument();
    await expect(desktop?.querySelector('[data-sidebar="footer"] .shell-identity')).toBeInTheDocument();
  },
};
