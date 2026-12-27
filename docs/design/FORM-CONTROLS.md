# Design 3.02 — Buttons, inputs, selectors and forms

The shared button keeps the foundation's Shadcn variants and Radix slot.
The shared field follows Shadcn's field, label, description and alert slots.
Input, native select and textarea preserve native keyboard and submission
behavior and use the same label association, description IDs and error
announcement. Existing shared-control consumers receive these changes.
Study Profile privacy uses the shared textarea for its public bio.

The demo under Controls on /design-system-test follows Mantine's field-level
validation and focus-first-error pattern with native FormData. It contains no
real profile writes. Existing production APIs remain the source of form
validation for signed-in actions.
