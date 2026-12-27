// Framework-neutral component contract. Both React and the separately compiled Notes app consume it.
export const buttonClasses = {
  variant: { primary: "ui-button--primary", secondary: "ui-button--secondary", ghost: "ui-button--ghost", danger: "ui-button--danger" },
  size: { sm: "ui-button--sm", md: "ui-button--md", lg: "ui-button--lg" },
} as const;

export type ButtonVariant = keyof typeof buttonClasses.variant;
export type ButtonSize = keyof typeof buttonClasses.size;
