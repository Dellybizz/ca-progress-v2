import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { EmptyState } from "../components/ui/empty-state";
import { Button } from "../components/ui/button";
const meta={title:"Feedback/Empty state",component:EmptyState,args:{title:"No study sessions",description:"Start a study session to track progress.",action:<Button>Start session</Button>}} satisfies Meta<typeof EmptyState>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Compact:Story={args:{compact:true}};

function FilterRecovery() {
  const [empty, setEmpty] = useState(true);
  return empty ? <EmptyState announce title="No matching resources" description="Clear the filters to show the sample results." action={<Button onClick={() => setEmpty(false)}>Clear filters</Button>}/>
    : <p role="status">Resources restored</p>;
}
export const FilterEmptyRecovery: Story = {
  render: () => <FilterRecovery/>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent("No matching resources");
    const clear = canvas.getByRole("button", {name:"Clear filters"});
    await expect(within(canvas.getByRole("status")).queryByRole("button")).not.toBeInTheDocument();
    clear.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("status")).toHaveTextContent("Resources restored");
  },
};
