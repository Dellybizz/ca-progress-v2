import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { LoadingRegion } from "../components/ui/skeleton";
import { checkAccessibility } from "./check-accessibility";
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
    const canvas = within(canvasElement);
    if (getComputedStyle(desktop!).display === "none") {
      await expect(canvas.queryByRole("separator", { name: "Resize operations sidebar" })).not.toBeInTheDocument();
      return;
    }
    const separator = canvas.getByRole("separator", { name: "Resize operations sidebar" });
    const width = desktop!.getBoundingClientRect().width;
    separator.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(desktop!.getBoundingClientRect().width).toBeGreaterThan(width));
  
  },
};

export const LoadingWorkspace: Story = {
  args: { children: <LoadingRegion label="Loading workspace"><h1>Workspace preview</h1></LoadingRegion> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("main")).toHaveLength(1);
    const status = canvas.getAllByRole("status").find(node => node.textContent === "Loading workspace");
    await expect(status).toBeInTheDocument();
    await expect(status?.closest("[aria-busy=true]")).toBeNull();
    const skip = canvas.getByRole("link", { name: "Skip to content" });
    skip.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("main")).toHaveFocus();
    await checkAccessibility(canvasElement);
  },
};
