<script lang="ts">
  import type { Snippet } from "svelte";

  interface SwitchProps {
    checked?: boolean;
    children?: Snippet;
    divRef?: HTMLDivElement;
    onchange?: (checked: boolean) => void;
  }

  let {
    checked = $bindable(false),
    children,
    divRef = $bindable(),
    onchange,
  }: SwitchProps = $props();
</script>

<div bind:this={divRef} class="switch-module">
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <!--
   Safe to ignore these warnings. We add a click handler to label to stop click events from propagating
   to Svelte Flow's selection handler while getting the benefits of Svelte's click handler optimizations and simplicity.
  -->
  <label class="switch-btn nodrag" onclick={(e) => e.stopPropagation()}>
    <input type="checkbox" bind:checked class="switch-input" onchange={() => onchange?.(checked)} />
    <div
      class="face top top-contents"
      style={checked ? "--color-text-primary: var(--color-text-primary-shadowed);" : ""}
    >
      {@render children?.()}
    </div>
    <span class="face front"></span>
  </label>
</div>

<style>
  .switch-module {
    position: relative;
    width: var(--switch-width);
    height: var(--switch-height);
    user-select: none;
  }

  .switch-input {
    display: none;
  }

  .switch-btn {
    position: absolute;
    top: calc(var(--switch-z) * -0.5);
    width: 100%;
    height: 100%;
    cursor: pointer;
  }

  .top-contents {
    display: inline-flex;
    justify-content: center;
    align-items: center;
  }

  .face {
    position: absolute;
    width: 100%;
    box-sizing: border-box;
    transition: transform 0.1s;
  }

  .face.top {
    height: 100%;
    background: var(--color-bg-surface);
    box-shadow: 
      /* Reflective border on edges for bevelled effect */
      inset -2px 0 1px 1px rgba(100, 100, 100, 0.6),
      /* Soft inner shadow from border edges */ inset 0 0 8px 8px rgba(100, 100, 100, 0.1),
      /* Outer shadow */ -6px 8px 16px rgba(0, 0, 0, 0.25);
    z-index: 2;
  }

  .face.front {
    height: var(--switch-z);
    bottom: calc(var(--switch-z) * -1);
    background: var(--color-bg-surface-side);
    /* Shadow between switch housing and side of switch */
    box-shadow: inset 0 -1px 2px rgba(0, 0, 0, 0.25);
    z-index: 1;
  }

  .switch-input:checked ~ .face.top {
    transform: translateY(calc(var(--switch-z) * 0.5));
    background: var(--color-bg-surface-shadowed);
    border-bottom-color: var(--color-bg-surface-side);
    box-shadow:
      /* Softer reflective bevelled edges */
      inset -1px 0 1px 1px rgba(100, 100, 100, 0.4),
      /* Soft inner shadow from border edges */ inset 0 0 8px 8px rgba(100, 100, 100, 0.1),
      /* Outer shadow */ -6px 8px 16px rgba(0, 0, 0, 0.06);
  }

  .switch-input:checked ~ .face.front {
    transform: scaleY(calc(var(--switch-z) * 0.5));
  }
</style>
