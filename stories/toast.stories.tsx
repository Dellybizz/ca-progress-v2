import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../components/ui/button";
import { Toast, useNotifications } from "../components/ui/toast";
const meta={title:"Feedback/Toast",component:Toast,args:{title:"Changes saved",description:"Your study preferences are up to date.",tone:"success",onDismiss:fn()}} satisfies Meta<typeof Toast>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Success:Story={play:async ({canvasElement,args})=>{await userEvent.click(within(canvasElement).getByRole("button",{name:"Dismiss notification"}));await expect(args.onDismiss).toHaveBeenCalledTimes(1);}};
export const Neutral:Story={args:{tone:"neutral",title:"Study reminder"}};
export const Danger:Story={args:{tone:"danger",title:"Save failed",description:"Try again."}};

function QueueExample() {
  const notifications = useNotifications();
  return <><Button onClick={() => {
    for (const id of ["one", "two", "three", "four"]) notifications.show({ id, title: "Notification " + id });
  }}>Queue four notifications</Button>
  {notifications.visible.map(item => <Toast key={item.id} title={item.title} onDismiss={() => notifications.dismiss(item.id)}/>)}</>;
}

export const Queue: Story = {
  render: () => <QueueExample/>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Queue four notifications" }));
    await waitFor(() => expect(canvas.getAllByRole("status")).toHaveLength(3));
    await expect(canvas.queryByText("Notification four")).not.toBeInTheDocument();
    await userEvent.click(canvas.getAllByRole("button", { name: "Dismiss notification" })[0]);
    await waitFor(() => expect(canvas.getByText("Notification four")).toBeVisible());
  },
};
