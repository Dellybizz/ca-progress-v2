import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { LoginPanel } from "@/components/auth/login-panel";

const meta = {
  title: "Authentication/Password sign-in",
  component: LoginPanel,
  args: { next: "/planner/today" },
  parameters: { nextjs: { appDirectory: true } },
} satisfies Meta<typeof LoginPanel>;
export default meta;

const fixtureAccount = "password-login-fixture";
const destination = "#password-login-confirmed";

function mockSession(accountId?: string) {
  const realFetch = globalThis.fetch;
  const url = window.location.href;
  globalThis.fetch = async (input, init) => {
    if (String(input) === "/api/v1/password-auth" && init?.method === "POST") {
      return Response.json({ authenticated: true, applicationUserId: fixtureAccount });
    }
    if (String(input) === "/api/v1/session" && init?.credentials === "same-origin" && init.cache === "no-store") {
      return accountId
        ? Response.json({ authenticated: true, user: { applicationUserId: accountId } })
        : Response.json({ authenticated: false }, { status: 401 });
    }
    return realFetch(input, init);
  };
  return () => {
    globalThis.fetch = realFetch;
    window.history.replaceState(window.history.state, "", url);
  };
}

async function submitLogin(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.type(canvas.getByLabelText("Username"), "test.learner");
  await userEvent.type(canvas.getByLabelText("Password", { exact: true }), "test-password");
  await userEvent.click(canvas.getByRole("button", { name: "Log in" }));
  return canvas;
}

export const BlockedSession: StoryObj<typeof meta> = {
  beforeEach: () => mockSession(),
  play: async ({ canvasElement }) => {
    const currentUrl = window.location.href;
    const canvas = await submitLogin(canvasElement);
    await waitFor(() => expect(canvas.getByText(/browser couldn't keep you signed in/i)).toBeVisible());
    await expect(window.location.href).toBe(currentUrl);
  },
};

export const ConfirmedSession: StoryObj<typeof meta> = {
  beforeEach: () => mockSession(fixtureAccount),
  render: () => <LoginPanel next={window.location.pathname + window.location.search + destination}/>,
  play: async ({ canvasElement }) => {
    await submitLogin(canvasElement);
    await waitFor(() => expect(window.location.hash).toBe(destination));
  },
};
