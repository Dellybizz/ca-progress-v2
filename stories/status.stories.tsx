import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { LoadingRegion, Skeleton } from "../components/ui/skeleton";
import { StatusState } from "../components/ui/status-state";
import { Button } from "../components/ui/button";
const meta={title:"Feedback/Status state",component:StatusState,args:{state:"error",title:"Unable to load resources",description:"Check the connection and try again.",action:<Button>Retry</Button>}} satisfies Meta<typeof StatusState>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Error:Story={};
export const Offline:Story={args:{state:"offline",title:"You're offline"}};
export const Stale:Story={args:{state:"stale",title:"Update available"}};

function ErrorRecovery() {
  const [state, setState] = useState<"error" | "loading" | "ready">("error");
  if (state === "error") return <StatusState state="error" title="Unable to load resources" description="Retry without losing your existing work." action={<Button onClick={() => setState("loading")}>Retry</Button>}/>;
  if (state === "loading") return <><LoadingRegion label="Retrying resources"><Skeleton/></LoadingRegion><Button onClick={() => setState("ready")}>Complete sample retry</Button></>;
  return <p role="status">Resources loaded</p>;
}
export const RetryRecovery: Story = {
  render: () => <ErrorRecovery/>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("Unable to load resources");
    await userEvent.click(canvas.getByRole("button",{name:"Retry"}));
    const status = canvas.getByText("Retrying resources", { selector: '[role="status"]' });
    await expect(status.closest("[aria-busy=true]")).toBeNull();
    await expect(canvasElement.querySelector("[data-slot=loading-state]")).toHaveAttribute("aria-busy", "true");
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button",{name:"Complete sample retry"}));
    await expect(canvas.getByRole("status")).toHaveTextContent("Resources loaded");
  },
};
