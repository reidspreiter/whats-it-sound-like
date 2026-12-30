<script lang="ts" module>
  import { createNodeConfig, type GetNodeType, ModulatableParameter } from "../../../node";
  import processorConfig from "./scale.config";

  export const CONFIG = createNodeConfig("Scale").withProcessor(processorConfig).build();

  export type ScaleNode = GetNodeType<typeof CONFIG>;
</script>

<script lang="ts">
  import { Jack, NodeSurface, useWISLNode } from "../../../node";

  let { id }: ScaleNode = $props();
  let { getJackProps, getModulatableParamProps } = useWISLNode<ScaleNode>(() => id);
</script>

<NodeSurface
  ><div style="display: flex; align-items: end;">
    <Jack {...getJackProps("in")} />
    <ModulatableParameter {...getModulatableParamProps("multiplier")} />
    <ModulatableParameter {...getModulatableParamProps("offset")} />
    <Jack {...getJackProps("out")} />
  </div></NodeSurface
>
