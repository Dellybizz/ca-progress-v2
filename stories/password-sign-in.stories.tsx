import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { LoginPanel } from "@/components/auth/login-panel";

const meta = {
  title: "Authentication/Password sign-in",
  component: LoginPanel,
  args: { next: "/planner/today" },
  parameters: { nextjs: { appDirectory: true } },
} satisfies Meta<typeof LoginPanel>;
export default meta;

export const BrowserSubmission: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const submit = canvas.getByRole("button", { name: "Log in" });
    const form = submit.closest("form");
    if (!form) throw new Error("Password form is missing");
    await expect(form).toHaveAttribute("action", "/auth/password");
    await expect(form).toHaveAttribute("method", "post");
    const submitted: FormData[] = [];
    form.addEventListener("submit", event => {
      event.preventDefault();
      submitted.push(new FormData(form));
    }, { once: true });

    await userEvent.type(canvas.getByLabelText("Username"), "test.learner");
    await userEvent.type(canvas.getByLabelText("Password", { exact: true }), "test-password");
    await userEvent.click(submit);
    await expect(submitted[0]?.get("username")).toBe("test.learner");
    await expect(submitted[0]?.get("password")).toBe("test-password");
    await expect(submitted[0]?.get("remember")).toBe("on");
    await expect(submitted[0]?.get("next")).toBe("/planner/today");
  },
};

export const BlockedSession: StoryObj<typeof meta> = {
  args: { initialError: "This browser couldn't keep you signed in. Allow cookies for CA Progress and try again." },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(/browser couldn't keep you signed in/i);
    await expect(canvas.getByRole("button", { name: "Log in" })).toBeEnabled();
  },
};
