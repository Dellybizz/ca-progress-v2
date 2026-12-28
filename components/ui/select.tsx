"use client";

import type { ComponentProps } from "react";
import { useInteractionMotion } from "../../lib/design/interaction-motion";
import { Field } from "./field";
import { Icon } from "./icon";
import { Menu } from "./popover";

export function Select({ label, hint, error, className, children, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...props }: ComponentProps<"select"> & { label?: string; hint?: string; error?: string }) {
  return <Field {...{ id, label, hint, error, className, describedBy, invalid }}>
    {attributes => <select {...props} {...attributes} data-slot="native-select" className={`ui-select ${error ? "is-error" : ""}`}>{children}</select>}
  </Field>;
}

/** Themed controlled filter picker. Native Select remains available for form submission. */
export function MenuSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}) {
  const interactionRef = useInteractionMotion<HTMLButtonElement>();
  const selected = options.find(([key]) => key === value)?.[1] ?? label;
  return <Field label={label}>{attributes => <>
    <span id={attributes.id + "-selection"} className="ca:sr-only">{selected}</span>
    <Menu label={label} matchTriggerWidth items={options.map(([key, text]) => ({
      id: key, label: text, checked: key === value, onSelect: () => onChange(key),
    }))} trigger={({ open, toggle, controlsId, onKeyDown }) =>
      <button {...attributes} ref={interactionRef} type="button" className="ui-select ui-menu-select"
        aria-label={label} aria-describedby={attributes.id + "-selection"} aria-haspopup="menu"
        aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}>
        <span>{selected}</span><Icon name="chevronDown" size="small" />
      </button>
    } />
  </>}</Field>;
}
