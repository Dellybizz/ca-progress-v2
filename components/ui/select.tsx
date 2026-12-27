"use client";

import type { ComponentProps } from "react";
import { Field } from "./field";

export function Select({ label, hint, error, className, children, id, "aria-describedby": describedBy, "aria-invalid": invalid, ...props }: ComponentProps<"select"> & { label?: string; hint?: string; error?: string }) {
  return <Field {...{ id, label, hint, error, className, describedBy, invalid }}>
    {attributes => <select {...props} {...attributes} data-slot="native-select" className={`ui-select ${error ? "is-error" : ""}`}>{children}</select>}
  </Field>;
}
