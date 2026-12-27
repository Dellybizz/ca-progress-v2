"use client";

import type { ComponentProps } from "react";
import { Field } from "./field";

export function Textarea({ label, hint, error, className, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...props }: ComponentProps<"textarea"> & { label?: string; hint?: string; error?: string }) {
  return <Field {...{ id, label, hint, error, className, describedBy, invalid }}>
    {attributes => <textarea {...props} {...attributes} data-slot="textarea" className={`ui-field__control ${error ? "is-error" : ""}`}/>}
  </Field>;
}
