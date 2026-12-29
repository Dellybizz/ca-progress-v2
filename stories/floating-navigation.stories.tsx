import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FloatingNavigation } from "../components/shell/floating-navigation";
import { nextDockPresentation } from "../lib/shell/page-motion-eligibility";

function Example(){ return <><input aria-label="Outside navigation"/><FloatingNavigation/></>; }
const meta={title:"Application/Navigation disclosure",component:Example,parameters:{nextjs:{navigation:{pathname:"/dashboard"}}}} satisfies Meta<typeof Example>;
export default meta;
export const ImmediateCollections: StoryObj<typeof meta> = {
  parameters:{nextjs:{navigation:{pathname:"/resources"}}},
  play: async ({canvasElement}) => {
    const canvas=within(canvasElement);
    const dock=canvas.getByRole("navigation",{name:"Student main navigation"});
    await expect(dock).toHaveAttribute("data-instant","true");
    await expect(dock).toHaveAttribute("data-slide","false");
    await expect(within(dock).getByRole("link",{name:"Resources"})).toHaveAttribute("aria-current","page");
    let state={requested:0,index:0,slide:false,path:"/dashboard",instant:false};
    for(const [index,path] of [[5,"/resources"],[4,"/planner"],[3,"/progress"],[0,"/dashboard"]] as const){
      state=nextDockPresentation(state,index,path);
      await expect(state).toMatchObject({index,path,instant:true,slide:false});
    }
    await expect(nextDockPresentation(state,2,"/study")).toMatchObject({instant:false,slide:true});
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
