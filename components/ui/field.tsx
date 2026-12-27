"use client";

import type { ReactNode } from "react";
import { useFieldIds } from "../../lib/design/field";

type ControlAttributes = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
};

export function Field({ id, label, hint, error, className = "", describedBy, invalid, children }: {
  id?: string;
  label?: string;
  hint?: string;
  error?: string;
  className?: string;
  describedBy?: string;
  invalid?: React.AriaAttributes["aria-invalid"];
  children: (attributes: ControlAttributes) => ReactNode;
}) {
  const help = error || hint;
  const { controlId, helpId, describedBy: descriptionIds } = useFieldIds(id, help, describedBy);
  return <div data-slot="field" data-invalid={error || invalid === true ? true : undefined} className={`ui-field ${className}`}>
    {label ? <label htmlFor={controlId} data-slot="field-label" className="ui-field__label">{label}</label> : null}
    {children({ id: controlId, "aria-describedby": descriptionIds, "aria-invalid": error ? true : invalid })}
    {help ? <span id={helpId} data-slot={error ? "field-error" : "field-description"} role={error ? "alert" : undefined}
      className={`ui-field__help ${error ? "is-error" : ""}`}>{help}</span> : null}
  </div>;
}
