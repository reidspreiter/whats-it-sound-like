<script module lang="ts">
  export const MAX_KNOB_ANGLE = 120;
</script>

<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";

  import { onMount } from "svelte";

  import {
    type DisplayConfig,
    PARAM_MODULATION_MULTIPLIER_MAX,
    PARAM_MODULATION_MULTIPLIER_MIN,
    PARAM_MODULATION_MULTIPLIER_RANGE,
  } from "../../../audio/shared";
  import { IconButton, Popper, Surface, TextField, tooltip } from "../../../components";
  import { addKeybindHint, preferences, removeKeybindHint } from "../../../state";
  import { clamp } from "../../../util";
  import { DEFAULT_DISPLAY_PRECISION, getDisplayValueString, revertDisplayValue } from "../param";

  export interface KnobProps {
    defaultValue?: number;
    displayConfig?: DisplayConfig;
    indicatorProps?: HTMLAttributes<HTMLSpanElement>;
    isMultiplier?: boolean;
    knobProps?: HTMLAttributes<HTMLDivElement>;
    knobSize?: number;
    label?: string;
    max: number;
    min: number;
    rangeRef?: null | SVGCircleElement;
    sensitivity?: number;
    step?: number;
    value: number;
  }

  let {
    defaultValue,
    displayConfig,
    indicatorProps,
    isMultiplier,
    knobProps,
    knobSize = 40,
    label,
    max,
    min,
    rangeRef = $bindable(undefined),
    sensitivity = 1,
    step,
    value = $bindable(),
  }: KnobProps = $props();

  let percent = $state(0.5);
  let valueMenuOpen = $state(false);

  const rawSensitivity = $derived(sensitivity / 200);
  const displayValue = $derived(
    isMultiplier
      ? (percent * PARAM_MODULATION_MULTIPLIER_RANGE - PARAM_MODULATION_MULTIPLIER_MAX).toFixed(
          DEFAULT_DISPLAY_PRECISION,
        )
      : getDisplayValueString(value, step, displayConfig),
  );

  let ptrLockDoubleClickTimeoutRef: null | number = null;
  let knobRef: HTMLDivElement;

  const setPercent = (p: number) => {
    const newValue = min + (max - min) * p;
    const newValueStepped =
      step === undefined || step === 0 ? newValue : Math.round(newValue / step) * step;
    percent = p;
    value = newValueStepped;
  };

  const setValue = (v: number) => {
    if (step !== undefined && step !== 0) {
      v = Math.round(v / step) * step;
    }

    v = clamp(v, min, max);
    const newPercent = (v - min) / (max - min);
    percent = newPercent;
    value = v;
  };

  onMount(() => {
    setValue(value);
  });

  const onDrag = (e: PointerEvent) => {
    if (preferences.knobRotationStyle === "absolute-rotary") {
      const rect = knobRef.getBoundingClientRect();
      const knobCenterX = rect.width / 2 + rect.left;
      const knobCenterY = rect.height / 2 + rect.top;
      const angleFromVertical =
        Math.atan2(-e.clientX + knobCenterX, -e.clientY + knobCenterY) * (180 / Math.PI);
      const newPercent =
        (clamp(-angleFromVertical, -MAX_KNOB_ANGLE, MAX_KNOB_ANGLE) + MAX_KNOB_ANGLE) /
        (MAX_KNOB_ANGLE * 2);

      setPercent(newPercent);
    } else {
      const deltaY = -e.movementY;
      const _sensitivity = e.ctrlKey ? rawSensitivity / 7 : rawSensitivity;
      const newPercent = clamp(deltaY * _sensitivity + percent, 0, 1);

      setPercent(newPercent);
    }
  };

  const startDragging = (e: PointerEvent) => {
    valueMenuOpen = false;
    knobRef.onpointermove = onDrag;

    if (preferences.knobRotationStyle === "linear-ptr-lock") {
      const promise = knobRef.requestPointerLock();

      if (promise) {
        promise.then();
      }
    } else {
      knobRef.setPointerCapture(e.pointerId);
    }
  };

  const stopDragging = (e: PointerEvent) => {
    knobRef.onpointermove = null;
    if (preferences.knobRotationStyle === "linear-ptr-lock") {
      document.exitPointerLock();
    } else {
      knobRef.releasePointerCapture(e.pointerId);
    }
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      setValue(defaultValue);
    }
  };

  const handlePointerDown = (e: PointerEvent) => {
    // Ignore right click for context menu
    if (e.button === 2) {
      return;
    }

    // Double click does not work with pointer lock mode so we need to track it ourselves
    if (preferences.knobRotationStyle === "linear-ptr-lock" && defaultValue !== undefined) {
      if (ptrLockDoubleClickTimeoutRef !== null) {
        handleDoubleClick();
        clearTimeout(ptrLockDoubleClickTimeoutRef);
        ptrLockDoubleClickTimeoutRef = null;
      } else {
        ptrLockDoubleClickTimeoutRef = setTimeout(() => {
          ptrLockDoubleClickTimeoutRef = null;
        }, 300);
      }
    }

    startDragging(e);
    e.preventDefault();
  };
</script>

<div class="knob-wrapper" style:--knob-size="{knobSize}px">
  <div class="knob-menu">
    <IconButton
      name="keyboard"
      description={valueMenuOpen ? undefined : "Set exact value"}
      iconProps={{ size: "8px" }}
      onclick={() => (valueMenuOpen = true)}
    />
    <Popper bind:open={valueMenuOpen} side="top">
      <Surface>
        <div>
          {displayConfig?.displayLabel ?? label}:<TextField
            value={displayValue}
            onchange={(e) => {
              let newValue = Number(e.currentTarget.value);

              if (isNaN(newValue)) {
                newValue = defaultValue ?? value;
              } else if (isMultiplier) {
                const multiplierPercent = clamp(
                  (newValue - PARAM_MODULATION_MULTIPLIER_MIN) / PARAM_MODULATION_MULTIPLIER_RANGE,
                  0,
                  1,
                );
                newValue = (max - min) * multiplierPercent + min;
              } else {
                newValue = revertDisplayValue(newValue, displayConfig);
              }

              setValue(newValue);
              valueMenuOpen = false;
            }}
          />
          {displayConfig?.displayUnit ?? ""}
        </div>
      </Surface>
    </Popper>
  </div>
  <div style="position: relative;">
    <svg class="arc fill" viewBox="0 0 120 120">
      <!-- r="58" leaves a buffer for the stroke width. -->
      <!-- 
      Set to pathLength 150 so stroke dasharray values of 100 map to 240 degrees
      of the circle so we can do percentage-based animations.
      -->
      <circle cx="60" cy="60" r="58" pathLength="150" />
    </svg>
    <svg class="arc range" viewBox="0 0 120 120">
      <circle bind:this={rangeRef} cx="60" cy="60" r="58" pathLength="150" />
    </svg>
    <div
      bind:this={knobRef}
      class="knob nodrag"
      {...knobProps}
      onpointerdown={handlePointerDown}
      onpointerup={stopDragging}
      ondblclick={handleDoubleClick}
      onmouseenter={() => {
        addKeybindHint("initialize-knob", {
          description: "Initialize knob",
          keybind: ["dbl-click"],
        });
        if (preferences.knobRotationStyle !== "absolute-rotary") {
          addKeybindHint("knob-fine-drag", {
            description: "Fine drag",
            keybind: ["Ctrl", "Left-Click"],
          });
        }
      }}
      onmouseleave={() => {
        removeKeybindHint("initialize-knob");
        removeKeybindHint("knob-fine-drag");
      }}
      style:--knob-rotation="{240 * percent - 120}deg"
      use:tooltip={{
        essential: true,
        text: `${displayConfig?.displayLabel ?? label}: ${displayValue} ${displayConfig?.displayUnit ?? ""}`,
      }}
    >
      <span class="knob-indicator" {...indicatorProps}></span>
    </div>
  </div>
  <p>{label}</p>
</div>

<style>
  .knob-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
    padding: 2px 10px;
  }

  .knob-menu {
    position: absolute;
    top: 0px;
    right: 0px;
    margin: 0;
    display: none;
  }

  .knob-wrapper:hover .knob-menu {
    display: block;
  }

  .arc {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(150deg);

    width: calc(var(--knob-size) + 5px);
    height: calc(var(--knob-size) + 5px);

    pointer-events: none;
  }

  .arc,
  .fill circle {
    fill: none;
    stroke: var(--color-surface-border);
    stroke-width: 1;
    stroke-dasharray: 100 100;
  }

  .range-arc,
  .range circle {
    fill: none;
    stroke: var(--color-highlight-pink);
    stroke-width: 0;
    stroke-linecap: round;
    stroke-dasharray: 0 100;
    stroke-dashoffset: 0;
  }

  .knob {
    width: var(--knob-size);
    height: var(--knob-size);
    border-radius: 50%;
    background: var(--color-bg-surface);
    box-shadow: 
      /* Reflective border on edges for bevelled effect */
      inset -1px 0 1px 1px rgba(100, 100, 100, 0.6),
      /* Soft inner shadow from border edges */ inset 0 0 8px 8px rgba(100, 100, 100, 0.1),
      /* Outer shadow */ -6px 8px 16px rgba(0, 0, 0, 0.25);
    position: relative;
  }

  .knob-indicator {
    content: "";
    display: block;
    position: absolute;
    top: 0;
    left: 47%;
    width: 6%;
    height: 24%;
    border-radius: 10%;
    transform: rotate(var(--knob-rotation));
    transform-origin: 50% calc(var(--knob-size) / 2);
    background: var(--color-highlight-blue);
  }
</style>
