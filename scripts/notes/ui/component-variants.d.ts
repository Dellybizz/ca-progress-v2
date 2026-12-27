import type { ButtonVariant, ButtonSize } from "./component-contract";
import type { HTMLButtonAttributes } from "svelte/elements";
export function buttonVariants(options?: { variant?: ButtonVariant; size?: ButtonSize; className?: HTMLButtonAttributes["class"] }): string;
