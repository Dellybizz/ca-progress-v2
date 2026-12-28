import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { checkAccessibility } from "./check-accessibility";
import { Field } from "../components/ui/field";
import { Textarea } from "../components/ui/textarea";
import { SampleForm } from "../app/(student)/design-system-test/sample-form";

function Examples() {
  return <>
    <Field label="Shared field" hint="This hint is linked to the control.">{props => <input {...props}/>}</Field>
    <Textarea label="Notes example" hint="A shared multiline input." rows={2}/>
    <SampleForm/>
  </>;
}
const meta = { title: "Controls/Field and form", component: Examples } satisfies Meta<typeof Examples>;
export default meta;
export const ValidateAndReset: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const formElement = within(canvasElement).getByRole("form", { name: "Sample study form" });
    const form = within(formElement);
    await userEvent.click(form.getByRole("button", { name: "Submit sample form" }));
    const name = form.getByRole("textbox", { name: "Sample name" });
    await waitFor(() => expect(name).toHaveAccessibleDescription("Enter at least two characters."));
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveFocus();
    await checkAccessibility(formElement);
    await userEvent.keyboard("Demo");
    await userEvent.selectOptions(form.getByRole("combobox", { name: "Sample form subject" }), "accounts");
    await userEvent.click(form.getByRole("button", { name: "Submit sample form" }));
    await waitFor(() => expect(form.getByRole("status")).toHaveTextContent("Sample saved for Demo."));
    await userEvent.click(form.getByRole("button", { name: "Reset sample form" }));
    await waitFor(() => expect(name).toHaveValue(""));
    await expect(form.queryByRole("status")).not.toBeInTheDocument();
  },
};
