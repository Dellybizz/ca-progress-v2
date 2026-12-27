import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { FilterDropdown } from "../components/progress/progress-tracker";
function Example(){
 const [value,setValue]=useState("all");
 return <><FilterDropdown label="Completion" value={value} options={[{value:"all",label:"All chapters"},{value:"done",label:"Completed"}]} onChange={setValue}/><input aria-label="Outside progress filter"/></>;
}
const meta={title:"Controls/Progress filter",component:Example} satisfies Meta<typeof Example>;
export default meta;
export const Dismissal:StoryObj<typeof meta>={
 play:async({canvasElement})=>{
  const canvas=within(canvasElement),trigger=canvas.getByRole("combobox",{name:"Completion"});
  trigger.focus();
  await userEvent.keyboard("{ArrowDown}");
  await waitFor(()=>expect(canvas.getByRole("listbox")).toBeVisible());
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await expect(trigger).toHaveTextContent("Completed");
  await userEvent.keyboard("{Enter}");
  await userEvent.keyboard("{Escape}");
  await waitFor(()=>expect(canvas.queryByRole("listbox")).not.toBeInTheDocument());
  await expect(trigger).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  const outside=canvas.getByRole("textbox",{name:"Outside progress filter"});
  await userEvent.click(outside);
  await waitFor(()=>expect(canvas.queryByRole("listbox")).not.toBeInTheDocument());
  await expect(outside).toHaveFocus();
 }
};
