"use client";

import type { ComponentProps } from "react";
import { useFieldIds } from "../../lib/design/field";

export function Select({ label, hint, error, className = "", children, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...props }: ComponentProps<"select"> & { label?: string; hint?: string; error?: string }) {
  const help = error || hint;
  const { controlId, helpId, describedBy: descriptionIds } = useFieldIds(id, help, describedBy);
  return (
    <div data-slot="field" className={`ui-field ${className}`}>
      {label ? <label htmlFor={controlId} data-slot="field-label" className="ui-field__label">{label}</label> : null}
      <select {...props} data-slot="native-select" id={controlId} className={`ui-select ${error ? "is-error" : ""}`} aria-invalid={error ? true : invalid} aria-describedby={descriptionIds}>{children}</select>
      {help ? <span data-slot="field-description" id={helpId} className={`ui-field__help ${error ? "is-error" : ""}`}>{help}</span> : null}
    </div>
  );
}
