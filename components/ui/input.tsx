"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFieldIds } from "../../lib/design/field";

export function Input({ label, hint, error, leading, className = "", id, "aria-describedby": describedBy, "aria-invalid": invalid, ...props }: ComponentProps<"input"> & { label?: string; hint?: string; error?: string; leading?: ReactNode }) {
  const help = error || hint;
  const { controlId, helpId, describedBy: descriptionIds } = useFieldIds(id, help, describedBy);
  return (
    <div data-slot="field" className={`ui-field ${className}`}>
      {label ? <label htmlFor={controlId} data-slot="field-label" className="ui-field__label">{label}</label> : null}
      <span className={`ui-input-wrap ${error ? "is-error" : ""}`}>
        {leading ? <span className="ui-input-leading" aria-hidden="true">{leading}</span> : null}
        <input {...props} data-slot="input" id={controlId} className="ui-input" aria-invalid={error ? true : invalid} aria-describedby={descriptionIds} />
      </span>
      {help ? <span data-slot="field-description" id={helpId} className={`ui-field__help ${error ? "is-error" : ""}`}>{help}</span> : null}
    </div>
  );
}
