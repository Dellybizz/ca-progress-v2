import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FloatingNavigation } from "../components/shell/floating-navigation";

function Example(){ return <><input aria-label="Outside navigation"/><FloatingNavigation/></>; }
const meta={title:"Application/Navigation disclosure",component:Example,parameters:{nextjs:{navigation:{pathname:"/dashboard"}}}} satisfies Meta<typeof Example>;
export default meta;
export const ImmediateCollections: StoryObj<typeof meta> = {
  play: async ({canvasElement}) => {
    const canvas=within(canvasElement);
    const dock=canvas.getByRole("navigation",{name:"Student main navigation"});
    const resources=within(dock).getByRole("link",{name:"Resources"});
    // Next is mocked in Storybook: the pending click exercises the actual dock.
    await userEvent.click(resources);
    await waitFor(()=>expect(dock).toHaveAttribute("data-instant","true"));
    await expect(dock).toHaveAttribute("data-slide","false");
    await expect(resources).toHaveAttribute("data-selected","true");
    await userEvent.click(within(dock).getByRole("link",{name:"Planner"}));
    await expect(dock).toHaveAttribute("data-slide","false");
  },
};
export const Dismissal:StoryObj<typeof meta>={
  play:async({canvasElement})=>{
    const canvas=within(canvasElement);
    const opener=canvas.getByRole("button",{name:"People"});
    opener.focus();
    await userEvent.keyboard("{Enter}");
    const panel=await canvas.findByRole("region",{name:"People"});
    within(panel).getAllByRole("link")[0].focus();
    await userEvent.keyboard("{Escape}");
    await waitFor(()=>expect(canvas.queryByRole("region",{name:"People"})).not.toBeInTheDocument());
    await expect(opener).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(()=>expect(canvas.getByRole("region",{name:"People"})).toBeVisible());
    const outside=canvas.getByRole("textbox",{name:"Outside navigation"});
    await userEvent.click(outside);
    await waitFor(()=>expect(canvas.queryByRole("region",{name:"People"})).not.toBeInTheDocument());
    await expect(outside).toHaveFocus();
  },
};
