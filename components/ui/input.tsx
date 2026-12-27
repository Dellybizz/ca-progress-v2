"use client";

import type { ComponentProps, ReactNode } from "react";
import { Field } from "./field";

export function Input({ label, hint, error, leading, className, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...props }: ComponentProps<"input"> & { label?: string; hint?: string; error?: string; leading?: ReactNode }) {
  return <Field {...{ id, label, hint, error, className, describedBy, invalid }}>
    {attributes => <span className={`ui-input-wrap ${error ? "is-error" : ""}`}>
      {leading ? <span className="ui-input-leading" aria-hidden="true">{leading}</span> : null}
      <input {...props} {...attributes} data-slot="input" className="ui-input"/>
    </span>}
  </Field>;
}
