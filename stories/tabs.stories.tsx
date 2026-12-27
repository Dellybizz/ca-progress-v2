import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { Tabs } from "../components/ui/tabs";
const meta={ title:"Navigation/Tabs", component:Tabs, args:{items:[{value:"overview",label:"Overview",content:<p>Study overview</p>},{value:"resources",label:"Resources",content:<p>Study resources</p>},{value:"practice",label:"Practice",content:<p>Practice questions</p>}]}} satisfies Meta<typeof Tabs>;
export default meta;
type Story=StoryObj<typeof meta>;
export const KeyboardNavigation:Story={play:async ({canvasElement})=>{const canvas=within(canvasElement);await userEvent.click(canvas.getByRole("tab",{name:"Overview"}));await userEvent.keyboard("{ArrowRight}");await expect(canvas.getByRole("tab",{name:"Resources"})).toHaveAttribute("aria-selected","true");await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Study resources");}};

export const RetainedPanelState: Story = {
  args: {items:[{value:"one",label:"First",content:<input aria-label="Draft" defaultValue=""/>},{value:"two",label:"Second",content:<p>Other panel</p>}]},
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox",{name:"Draft"}),"Keep this draft");
    await userEvent.click(canvas.getByRole("tab",{name:"Second"}));
    await expect(canvas.queryByRole("textbox",{name:"Draft"})).not.toBeInTheDocument();
    await userEvent.keyboard("{Home}");
    await expect(canvas.getByRole("tab",{name:"First"})).toHaveFocus();
    await expect(canvas.getByRole("textbox",{name:"Draft"})).toHaveValue("Keep this draft");
  },
};
