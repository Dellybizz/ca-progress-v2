<script lang="ts" module>
  // Adapted from the shadcn-svelte registry Button (MIT); variant engine and classes
  // are bundled from the same CA Progress module used in React.
  import { buttonVariants } from './component-variants.js';
  import type { ButtonSize, ButtonVariant } from './component-contract';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  export type ButtonProps = HTMLButtonAttributes & {
    ref?: HTMLButtonElement | null;
    variant?: ButtonVariant;
    size?: ButtonSize;
  };
</script>

<script lang="ts">
  import './button.css';
  let {
    class: className,
    variant = 'primary',
    size = 'md',
    ref = $bindable(null),
    type = 'button',
    disabled,
    children,
    ...restProps
  }: ButtonProps = $props();
</script>

<button
  {...restProps}
  bind:this={ref}
  data-slot="button"
  data-variant={variant}
  data-size={size}
  class={buttonVariants({ variant, size, className })}
  {type}
  {disabled}
>
  <span>{@render children?.()}</span>
</button>
