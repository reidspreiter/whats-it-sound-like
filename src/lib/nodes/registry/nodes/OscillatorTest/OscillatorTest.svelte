<script lang="ts" module>
  import { createNodeConfig, type GetNodeType, ModulatableParameter } from "../../../node";
  import processorConfig from "./oscillatorTest.config";

  export const CONFIG = createNodeConfig("Oscillator Test").withProcessor(processorConfig).build();

  export type OscillatorTestNode = GetNodeType<typeof CONFIG>;
</script>

<script lang="ts">
  import { Jack, NodeSurface, useWISLNode } from "../../../node";

  let { id }: OscillatorTestNode = $props();
  let { getJackProps, getModulatableParamProps } = useWISLNode<OscillatorTestNode>(() => id);
</script>

<NodeSurface
  ><div>
    <ModulatableParameter {...getModulatableParamProps("frequency")} />
    <Jack {...getJackProps("out")} />
  </div></NodeSurface
>
