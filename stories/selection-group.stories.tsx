import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { SelectionGroup } from "../components/ui/selection-group";
import { Button } from "../components/ui/button";
import type { SelectionState } from "../lib/design/selection";

function Example() {
  const [selection, setSelection] = useState<SelectionState>({keys:[], anchor:null, rangeBase:[]});
  return <><Button>Before selection</Button><SelectionGroup label="Chapters" items={[
    {id:"a",label:"Accounting"}, {id:"b",label:"Unavailable",disabled:true},
    {id:"c",label:"Law"}, {id:"d",label:"Tax"}
  ]} selection={selection} onSelectionChange={setSelection}/><Button>After selection</Button></>;
}

const meta = {title:"Interactions/Selection group",component:Example} satisfies Meta<typeof Example>;
export default meta;
export const Keyboard: StoryObj<typeof meta> = {
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const group = within(canvas.getByRole("group",{name:"Chapters"}));
    const accounting = group.getByRole("button",{name:"Accounting"});
    const law = group.getByRole("button",{name:"Law"});
    const tax = group.getByRole("button",{name:"Tax"});
    canvas.getByRole("button",{name:"Before selection"}).focus();
    await userEvent.tab();
    await expect(accounting).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(law).toHaveFocus();
    await expect(law).toHaveAttribute("aria-pressed","false");
    await userEvent.keyboard(" ");
    await expect(law).toHaveAttribute("aria-pressed","true");
    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
    await expect(tax).toHaveFocus();
    await expect(tax).toHaveAttribute("aria-pressed","true");
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    await expect(law).toHaveFocus();
    await expect(tax).toHaveAttribute("aria-pressed","false");
    await userEvent.keyboard("{Control>}a{/Control}");
    await expect(group.getByRole("status")).toHaveTextContent("3 selected");
    await expect(group.getByRole("button",{name:"Unavailable"})).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(group.getByRole("status")).toHaveTextContent("0 selected");
    await expect(law).toHaveFocus();
    await userEvent.keyboard("{Home}");
    await expect(accounting).toHaveFocus();
    await userEvent.keyboard("{End}");
    await expect(tax).toHaveFocus();
    await userEvent.tab();
    await waitFor(() => expect(canvas.getByRole("button",{name:"After selection"})).toHaveFocus());
  },
};
