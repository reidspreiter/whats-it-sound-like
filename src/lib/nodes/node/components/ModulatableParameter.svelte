<script lang="ts" module>
  const modulationTypeIcons: Record<ParamModulationType, IconName> = {
    additive: "plus",
    direct: "arrow-down",
    maximum: "greater-than-or-equal",
    minimum: "less-than-or-equal",
    multiplicative: "x",
  };

  interface ModulationTypeMenuConfig {
    description: string[];
  }

  const modulationMenuConfigs: Record<ParamModulationType, ModulationTypeMenuConfig> = {
    additive: {
      description: [
        "The input signal is added to the knob value.",
        "If no input is connected, the knob value is used directly.",
      ],
    },
    direct: { description: ["The knob value is ignored and the input signal is used directly."] },
    maximum: {
      description: [
        "The input signal is used directly but is clamped to never exceed the knob value.",
      ],
    },
    minimum: {
      description: [
        "The input signal is used directly but is clamped to never fall below the knob value.",
      ],
    },
    multiplicative: {
      description: [
        "The input signal is multiplied by the knob value.",
        "The knob supports a range of -10 to 10.",
      ],
    },
  };
</script>

<script lang="ts">
  import { untrack } from "svelte";

  import type { ProcessorWorkletNode } from "../../../audio";
  import type { JackProps } from "./Jack.svelte";
  import type { KnobProps } from "./Knob.svelte";

  import {
    getModulatedVal,
    type ParamModulationType,
    ParamModulationTypeIDs,
  } from "../../../audio/shared";
  import {
    Icon,
    IconButton,
    type IconName,
    Menu,
    MenuDivider,
    MenuItem,
    Popper,
    Radio,
  } from "../../../components";
  import { getJackConnectionContext, getJackConnectionContextKey } from "../../../flow";
  import Jack from "./Jack.svelte";
  import Knob from "./Knob.svelte";

  export interface ModulatableParameterProps {
    defaultModulationType: ParamModulationType;
    jackProps: JackProps;
    knobProps: KnobProps;
    modulationPercRatio?: number;
    modulationType: ParamModulationType;
    nodeId: string;
    processor?: ProcessorWorkletNode;
  }

  let {
    defaultModulationType,
    jackProps,
    knobProps,
    modulationPercRatio = 1,
    modulationType = $bindable(),
    nodeId,
    processor,
  }: ModulatableParameterProps = $props();

  let paramConfigOpen = $state(false);
  let rangeRef = $state<null | SVGCircleElement>(null);

  const paramName = $derived(jackProps.name);
  const displayLabel = $derived.by(() => {
    const displayLabelProp = knobProps.displayConfig?.displayLabel;
    switch (modulationType) {
      case "direct":
        return "N/A (Direct)";
      case "maximum":
        return `Max ${displayLabelProp}`;
      case "minimum":
        return `Min ${displayLabelProp}`;
      case "multiplicative":
        return "Multiplier";
      default:
        return displayLabelProp;
    }
  });
  const displayConfig = $derived({ ...knobProps.displayConfig, displayLabel });

  const jackConnectionContext = getJackConnectionContext();
  const isJackConnected = $derived(
    jackConnectionContext.has(getJackConnectionContextKey(nodeId, jackProps.type, paramName)),
  );

  $effect(() => {
    if (rangeRef === null || processor === undefined || !isJackConnected) {
      return;
    }

    let animationFrame: number;
    const rangeElem = rangeRef;
    const proc = processor;
    const modulationTypeID = ParamModulationTypeIDs[modulationType];
    const inverseKnobRange = 1 / (knobProps.max - knobProps.min);
    const minAnchor = 0.5 - 0.5 * modulationPercRatio;

    rangeElem.style.strokeWidth = "3";

    function animateParamModulation() {
      const knobPerc = (knobProps.value - knobProps.min) * inverseKnobRange;

      const inputVal = proc.getParamModulationValue(paramName as never);
      let inputPerc = inputVal * modulationPercRatio;

      // Default anchor to center of knob area
      let anchorPerc = 0.5;
      let knobValue = knobPerc;

      switch (modulationTypeID) {
        case ParamModulationTypeIDs.additive:
          anchorPerc = knobPerc;
          inputPerc *= 0.5;
          break;
        case ParamModulationTypeIDs.direct:
          inputPerc = (inputPerc + 1) / 2;
          break;
        case ParamModulationTypeIDs.maximum:
          inputPerc = (inputPerc + 1) / 2;
          anchorPerc = Math.min(knobPerc, minAnchor);
          break;
        case ParamModulationTypeIDs.minimum:
          inputPerc = (inputPerc + 1) / 2;
          anchorPerc = Math.max(knobPerc, minAnchor);
          break;
        case ParamModulationTypeIDs.multiplicative:
          inputPerc = inputPerc;
          break;
      }

      let targetPerc = getModulatedVal(modulationTypeID, knobValue, inputPerc, 0, 1);

      if (modulationTypeID === ParamModulationTypeIDs.multiplicative) {
        targetPerc = targetPerc * 0.5 + 0.5;
      }

      let dashOffset = anchorPerc;
      if (targetPerc < anchorPerc) {
        dashOffset = Math.max(targetPerc, 0);
        targetPerc = Math.min(anchorPerc - targetPerc, anchorPerc);
      } else {
        targetPerc = Math.min(1 - dashOffset, targetPerc - anchorPerc);
      }

      rangeElem.style.strokeDashoffset = `-${dashOffset * 100}`;
      rangeElem.style.strokeDasharray = `${targetPerc * 100} 150`;

      animationFrame = requestAnimationFrame(animateParamModulation);
    }

    animationFrame = requestAnimationFrame(animateParamModulation);
    return () => {
      rangeElem.style.strokeWidth = "0";
      cancelAnimationFrame(animationFrame);
    };
  });

  $effect(() => {
    const _ = modulationType;
    untrack(() => {
      paramConfigOpen = false;
    });
  });
</script>

<div class="wrapper">
  <Knob
    {...knobProps}
    {displayConfig}
    isMultiplier={modulationType === "multiplicative"}
    bind:rangeRef
    label=""
  />
  <div class="line"></div>
  <Jack {...jackProps} label={knobProps.label}>
    <div class="param-menu">
      <IconButton
        name={modulationTypeIcons[modulationType]}
        description={paramConfigOpen ? undefined : "Set modulation type"}
        iconProps={{ size: "8px" }}
        onclick={() => (paramConfigOpen = true)}
      />
      <Popper bind:open={paramConfigOpen} side="top">
        <Menu>
          <MenuItem type="text">
            Set how the parameter knob value and input signal are handled.
          </MenuItem>
          <MenuDivider />
          {#each Object.entries(modulationMenuConfigs) as [type, config], i (i)}
            <MenuItem
              onclick={() => (modulationType = type as ParamModulationType)}
              style="display: flex;"
            >
              <Radio bind:group={modulationType} value={type} />
              <div>
                <div class="config-title">
                  <Icon name={modulationTypeIcons[type as ParamModulationType]} />
                  {`${type[0].toUpperCase() + type.slice(1)}${defaultModulationType === type ? " (default)" : ""}`}
                </div>
                {#each config.description as text, j (j)}
                  <p>{text}</p>
                {/each}
              </div>
            </MenuItem>
          {/each}
        </Menu>
      </Popper>
    </div>
  </Jack>
</div>

<style>
  .line {
    background: var(--color-surface-border);
    width: 1px;
    height: 12px;
    margin: -7px 0px;
  }
  .wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }
  .config-title {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .param-menu {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    right: -60%;
    display: none;
  }
  .wrapper:hover .param-menu {
    display: block;
  }
  p {
    font-size: 12px;
  }
</style>
