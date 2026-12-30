<script module lang="ts">
  export const JACK_DIAMETER_PX = 12;
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  import { Handle, Position } from "@xyflow/svelte";

  import { getNodeRenderContext } from "../nodeRenderContext";

  export type JackType = "input" | "output";
  type HandleType = "source" | "target";

  export interface JackProps {
    children?: Snippet;
    /**
     * The name displayed on the node surface. Defaults to `name`
     */
    label?: string;
    name: string;
    type: JackType;
  }

  let { children, label, name, type }: JackProps = $props();
  const _label = $derived(label === undefined ? name : label);

  let context = getNodeRenderContext();

  const handleType = $derived<HandleType>(type === "input" ? "target" : "source");
  const handleStyle = $derived(
    `position: absolute; background: var(--color-analog-well); height: ${JACK_DIAMETER_PX}px; width: ${JACK_DIAMETER_PX}px; border-radius: 50%; top: 50%; transform: translate(-50%, -50%);`,
  );
</script>

<div class="jack-wrapper">
  <div class="jack">
    {#if !context.visualOnly}
      <Handle style={handleStyle} id={name} type={handleType} position={Position.Top} />
    {:else}
      <div style={handleStyle}></div>
    {/if}
    {@render children?.()}
  </div>
  <p>{_label}</p>
</div>

<style>
  p {
    margin: 0;
    margin-top: 2px;
  }

  .jack-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 2px;
  }

  .jack {
    position: relative;
    padding: 10px;
    border: 1px solid var(--color-surface-border);
    border-radius: 50%;
  }
</style>
