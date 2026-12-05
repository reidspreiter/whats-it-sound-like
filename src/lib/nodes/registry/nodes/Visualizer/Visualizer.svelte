<script lang="ts" module>
  import { createNodeConfig, type GetNodeType } from "../../../node";
  import processorConfig from "./visualizer.config";

  const drawOscilloscope = (
    ctx: CanvasRenderingContext2D,
    inputState: InputState,
    pixelsPerSample: number,
    waveform: Float32Array<ArrayBuffer>,
    waveformOffset: number = 0,
    gain: number = 1,
    offset: number = 0,
    color = "red",
    stopAtEdge: boolean = false,
  ): boolean => {
    if (waveformOffset >= waveform.length) {
      return false;
    }

    ctx.beginPath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;

    const { height, width } = ctx.canvas;
    const toY = (val: number) => {
      const valAdjusted = val * gain + offset;
      return ((1 - (valAdjusted + 1) / 2) * height) / 2 + height / 4;
    };

    // Start cleanly at the initial sample when beginning at x <= 0
    if (inputState.x <= 0) {
      inputState.y = toY(waveform[waveformOffset]);
    }
    ctx.moveTo(inputState.x, inputState.y);

    let currentX = inputState.x;
    let moveToNextPoint = false;
    let reachedEdge = false;

    // When samples share pixels, draw a min/max envelope per pixel column
    if (pixelsPerSample < 1) {
      let bucketX = Math.floor(currentX);
      let minVal = Infinity;
      let maxVal = -Infinity;

      for (let i = waveformOffset; i < waveform.length; i++) {
        const val = waveform[i];
        if (val < minVal) {
          minVal = val;
        }

        if (val > maxVal) {
          maxVal = val;
        }

        currentX += pixelsPerSample;
        const nextBucketX = Math.floor(currentX);

        if (nextBucketX !== bucketX || i === waveform.length - 1) {
          const yMin = toY(maxVal);
          const yMax = toY(minVal);

          if (maxVal > inputState.max) {
            inputState.max = maxVal;
          }

          if (minVal < inputState.min) {
            inputState.min = minVal;
          }

          if (moveToNextPoint) {
            ctx.moveTo(bucketX, yMin);
            moveToNextPoint = false;
          } else {
            ctx.lineTo(bucketX, yMin);
          }
          ctx.lineTo(bucketX, yMax);

          minVal = Infinity;
          maxVal = -Infinity;
          bucketX = nextBucketX;

          if (bucketX >= width) {
            if (stopAtEdge) {
              reachedEdge = true;
              break;
            }
            ctx.stroke();
            ctx.beginPath();
            moveToNextPoint = true;
            currentX %= width;
            bucketX = Math.floor(currentX);
          }
        }
      }
    } else {
      // Draw sample by sample when we are zoomed in enough for each sample to get a pixel
      for (let i = waveformOffset; i < waveform.length; i++) {
        const x = currentX;
        const rawY = waveform[i];

        if (rawY > inputState.max) {
          inputState.max = rawY;
        }

        if (rawY < inputState.min) {
          inputState.min = rawY;
        }

        const y = toY(waveform[i]);

        if (moveToNextPoint) {
          ctx.moveTo(x, y);
          moveToNextPoint = false;
        } else {
          ctx.lineTo(x, y);
        }

        currentX += pixelsPerSample;

        if (currentX >= width) {
          if (stopAtEdge) {
            reachedEdge = true;
            break;
          }
          ctx.stroke();
          ctx.beginPath();
          moveToNextPoint = false;
          currentX %= width;
        }
      }
    }

    ctx.stroke();
    inputState.x = currentX;
    inputState.y = toY(waveform.at(-1) ?? 0);

    return reachedEdge;
  };

  type TriggerSource = "1" | "2";
  type TriggerSlope = "falling-edge" | "rising-edge";
  type TriggerMode = "disabled" | TriggerSlope;

  export interface InputState {
    max: number;
    min: number;
    x: number;
    y: number;
  }

  export interface ScopeState {
    in1: InputState;
    in2: InputState;
    isSweeping: boolean;
    msSinceLastTrigger: number;
    prevSample?: number;
    triggerMode: TriggerMode;
    triggerSource: TriggerSource;
    triggerThreshold: number;
  }

  const findTriggerIndex = (
    waveform: Float32Array<ArrayBuffer>,
    level: number,
    slope: TriggerSlope,
    preferredMinRemainingSamples: number,
    prevSample?: number,
  ): null | { fractionalOffset: number; index: number } => {
    const isCrossing = (prev: number, curr: number): boolean =>
      slope === "rising-edge" ? prev < level && curr >= level : prev > level && curr <= level;

    const getFraction = (prev: number, curr: number): number => {
      const delta = curr - prev;
      return delta === 0 ? 0 : (level - prev) / delta;
    };

    // Prefer the most recent trigger that still has enough samples to fill the screen
    const latestFullStart = Math.max(0, waveform.length - preferredMinRemainingSamples);

    for (let i = latestFullStart; i >= 1; i--) {
      if (isCrossing(waveform[i - 1], waveform[i])) {
        return { fractionalOffset: getFraction(waveform[i - 1], waveform[i]), index: i };
      }
    }

    // Check boundary between the previous frame's last sample and index 0
    if (latestFullStart === 0 && prevSample !== undefined && waveform.length > 0) {
      if (isCrossing(prevSample, waveform[0])) {
        return { fractionalOffset: getFraction(prevSample, waveform[0]), index: 0 };
      }
    }

    // Otherwise, fall back to the latest trigger near the end of the buffer (continues next frame)
    for (let i = waveform.length - 1; i > latestFullStart; i--) {
      if (isCrossing(waveform[i - 1], waveform[i])) {
        return { fractionalOffset: getFraction(waveform[i - 1], waveform[i]), index: i };
      }
    }

    return null;
  };

  export const drawDoubleOscilloscope = (
    fgCanvas: HTMLCanvasElement,
    bgCanvas: HTMLCanvasElement,
    state: ScopeState,
    msPerScreen: number,
    waveform1?: Float32Array<ArrayBuffer>,
    waveform2?: Float32Array<ArrayBuffer>,
    mult1: number = 1,
    mult2: number = 1,
    offset1: number = 0,
    offset2: number = 0,
  ) => {
    const bgCtx = bgCanvas.getContext("2d");
    const fgCtx = fgCanvas.getContext("2d");
    if (!fgCtx || !bgCtx) {
      return;
    }

    // Always draw the threshold line
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    let thresholdY = state.triggerThreshold;
    if (state.triggerSource === "1") {
      thresholdY = thresholdY * mult1 + offset1;
    } else {
      thresholdY = thresholdY * mult2 + offset2;
    }
    thresholdY = ((1 - (thresholdY + 1) / 2) * bgCanvas.height) / 2 + bgCanvas.height / 4;

    if (thresholdY >= 0 && thresholdY <= bgCanvas.height) {
      bgCtx.beginPath();
      bgCtx.moveTo(0, thresholdY);
      bgCtx.lineTo(bgCanvas.width, thresholdY);
      bgCtx.lineWidth = 2;
      bgCtx.strokeStyle = "#5c5c5c";
      bgCtx.stroke();
    }

    if (waveform1 === undefined && waveform2 === undefined) {
      fgCtx.globalCompositeOperation = "source-over";
      fgCtx.clearRect(0, 0, fgCanvas.width, fgCanvas.height);
      state.isSweeping = false;
      state.prevSample = undefined;
      state.in1.max = 0;
      state.in1.min = 0;
      state.in2.max = 0;
      state.in2.min = 0;
      return;
    }

    const maxLen = Math.max(waveform1?.length ?? 0, waveform2?.length ?? 0);
    if (maxLen === 0) {
      return;
    }

    const { height, width } = fgCanvas;
    const msPerSample = 1000 / audioManager.sampleRate;
    const maxSamplesOnScreen = Math.max(1, Math.floor(msPerScreen / msPerSample));
    const pixelsPerSample = width / maxSamplesOnScreen;

    // Free running scope with no trigger
    if (state.triggerMode === "disabled") {
      state.isSweeping = false;
      const samplesToDraw = Math.min(maxLen, maxSamplesOnScreen);
      const offsetW1 = waveform1 ? Math.max(0, waveform1.length - samplesToDraw) : 0;
      const offsetW2 = waveform2 ? Math.max(0, waveform2.length - samplesToDraw) : 0;
      const pixelsToPopulate = samplesToDraw * pixelsPerSample;

      const lastXPixel = waveform1 ? state.in1.x : state.in2.x;
      const clearStart = Math.floor(lastXPixel);
      const clearEnd = Math.ceil(lastXPixel + pixelsToPopulate) + 1;

      fgCtx.globalCompositeOperation = "source-over";
      if (clearEnd > width) {
        fgCtx.clearRect(clearStart, 0, width - clearStart, height);
        fgCtx.clearRect(0, 0, clearEnd - width, height);
      } else {
        fgCtx.clearRect(clearStart, 0, clearEnd - clearStart, height);
      }

      if (waveform1) {
        drawOscilloscope(
          fgCtx,
          state.in1,
          pixelsPerSample,
          waveform1,
          offsetW1,
          mult1,
          offset1,
          "#0b7fec",
          false,
        );

        fgCtx.globalCompositeOperation = "screen";

        // If we are only drawing one signal, update the second wave position so it matches
        // the next time a second signal is connected
        if (!waveform2) {
          state.in2.x = state.in1.x;
          state.in2.max = 0;
          state.in2.min = 0;
        }
      }

      if (waveform2) {
        drawOscilloscope(
          fgCtx,
          state.in2,
          pixelsPerSample,
          waveform2,
          offsetW2,
          mult2,
          offset2,
          "#ec0b7c",
          false,
        );

        if (!waveform1) {
          state.in1.x = state.in2.x;
          state.in1.max = 0;
          state.in1.min = 0;
        }
      }

      return;
    }

    // Trigger mode
    const trigBuffer = state.triggerSource === "1" ? waveform1 : waveform2;
    const frameDurationMs = maxLen * msPerSample;
    let startSampleIndex = 0;

    // If we aren't currently writing scope contents, look for trigger
    if (!state.isSweeping) {
      const match = trigBuffer
        ? findTriggerIndex(
            trigBuffer,
            state.triggerThreshold,
            state.triggerMode,
            maxSamplesOnScreen,
            state.prevSample,
          )
        : null;

      // Forces a trigger if no crossing happens within 1 screen duration
      const timedOut = state.msSinceLastTrigger >= msPerScreen;

      if (!match && !timedOut) {
        state.msSinceLastTrigger += frameDurationMs;

        // Hold the previous waveform on screen until triggered
        state.prevSample = trigBuffer?.at(-1);
        return;
      }

      // Start a fresh sweep now that we found a match or timed out
      state.isSweeping = true;
      state.msSinceLastTrigger = 0;
      startSampleIndex = match ? match.index : Math.max(0, maxLen - maxSamplesOnScreen);

      // Shift X backward by the fractional crossing so high frequencies stay locked
      const subSampleX = match ? -match.fractionalOffset * pixelsPerSample : 0;
      state.in1.x = subSampleX;
      state.in2.x = subSampleX;
    }

    state.prevSample = trigBuffer?.at(-1);

    // Align shorter buffers if one channel has slightly fewer samples
    const w1Start = waveform1 ? Math.max(0, startSampleIndex - (maxLen - waveform1.length)) : 0;
    const w2Start = waveform2 ? Math.max(0, startSampleIndex - (maxLen - waveform2.length)) : 0;

    let finishedSweep = false;
    fgCtx.globalCompositeOperation = "source-over";

    // Calculate how many samples will actually be drawn in this frame
    const samplesRemainingInBuffer = maxLen - startSampleIndex;
    const currentX = waveform1 ? state.in1.x : state.in2.x;
    const samplesUntilEdge = Math.ceil((width - currentX) / pixelsPerSample);
    const samplesToDraw = Math.min(samplesRemainingInBuffer, samplesUntilEdge);

    if (samplesToDraw > 0) {
      const clearStart = Math.max(0, Math.floor(currentX));
      const clearEnd = Math.min(width, Math.ceil(currentX + samplesToDraw * pixelsPerSample) + 1);

      fgCtx.globalCompositeOperation = "source-over";
      fgCtx.clearRect(clearStart, 0, clearEnd - clearStart, height);
    }

    if (waveform1) {
      finishedSweep =
        drawOscilloscope(
          fgCtx,
          state.in1,
          pixelsPerSample,
          waveform1,
          w1Start,
          mult1,
          offset1,
          "#0b7fec",
          true,
        ) || finishedSweep;

      fgCtx.globalCompositeOperation = "screen";

      if (!waveform2) {
        state.in2.x = state.in1.x;
      }
    }

    if (waveform2) {
      finishedSweep =
        drawOscilloscope(
          fgCtx,
          state.in2,
          pixelsPerSample,
          waveform2,
          w2Start,
          mult2,
          offset2,
          "#ec0b7c",
          true,
        ) || finishedSweep;

      if (!waveform1) {
        state.in1.x = state.in2.x;
      }
    }

    if (finishedSweep) {
      state.isSweeping = false;
    }
  };

  const drawFrequencySpectrum = (
    ctx: CanvasRenderingContext2D,
    freq: Float32Array<ArrayBuffer>,
    color = "red",
  ) => {
    ctx.beginPath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    const { height, width } = ctx.canvas;

    for (let i = 0; i < freq.length; i++) {
      const value = freq[i];
      const normalizedMagnitude = Math.max(0, (value + 100) / 100);
      const pointHeight = normalizedMagnitude * height;
      const x = (i / (freq.length - 1)) * width;
      const y = height - pointHeight - 10;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.stroke();
  };

  const drawDoubleFrequencySpectrum = (
    canvas: HTMLCanvasElement,
    freq1?: Float32Array<ArrayBuffer>,
    freq2?: Float32Array<ArrayBuffer>,
  ) => {
    const ctx = canvas?.getContext("2d");
    const draw1 = freq1 !== undefined;
    const draw2 = freq2 !== undefined;

    if (ctx) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "black";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (draw1) {
        drawFrequencySpectrum(ctx, freq1, "#79B8F4");

        // Use screen so overlapping waves have a different color
        ctx.globalCompositeOperation = "screen";
      }

      if (draw2) {
        drawFrequencySpectrum(ctx, freq2);
      }
    }
  };

  export const CONFIG = createNodeConfig("Visualizer")
    .withProcessor(processorConfig)
    .addNumberParam("offset1", {
      defaultValue: 1,
      displayConfig: { displayLabel: "Offset 1" },
      label: "Ofst 1",
      max: 1,
      min: -1,
    })
    .addNumberParam("offset2", {
      defaultValue: -1,
      displayConfig: { displayLabel: "Offset 2" },
      label: "Ofst 2",
      max: 1,
      min: -1,
    })
    .addNumberParam("mult1", {
      defaultValue: 0,
      displayConfig: { displayBase: 10, displayLabel: "Multiplier 1" },
      label: "Mult 1",
      max: 1,
      min: -1,
    })
    .addNumberParam("mult2", {
      defaultValue: 0,
      displayConfig: { displayBase: 10, displayLabel: "Multiplier 2" },
      label: "Mult 2",
      max: 1,
      min: -1,
    })
    // Use negative log scale for time so turning the knob to the right causes the screen to zoom
    .addNumberParam("time", {
      defaultValue: -Math.log2(5e-1),
      displayConfig: {
        displayBase: 0.5,
        displayLabel: "Time",
        displayMultiplier: 1000,
        displayUnit: "ms/screen",
      },
      label: "Time",
      max: -Math.log2(5e-3),
      min: -Math.log2(5e1),
    })
    .addNumberParam("triggerThreshold", {
      defaultValue: 0,
      displayConfig: { displayLabel: "Threshold" },
      label: "Thresh",
      max: 1,
      min: -1,
    })
    .addNumberParam("fftSize", {
      defaultValue: Math.log2(2048),
      displayConfig: { displayBase: 2, displayUnit: "samples" },
      label: "Detail",
      max: Math.log2(8192),
      min: Math.log2(32),
      step: 1,
    })
    .addParam("mode", { defaultValue: "scope" as "scope" | "spectrum" })
    .addParam("triggerMode", {
      defaultValue: "disabled" as TriggerMode,
    })
    .addParam("triggerSource", { defaultValue: "1" as TriggerSource })
    .build();

  export type VisualizerNode = GetNodeType<typeof CONFIG>;
</script>

<script lang="ts">
  import { useNodeConnections } from "@xyflow/svelte";
  import { untrack } from "svelte";

  import { audioManager } from "../../../../audio";
  import { Icon } from "../../../../components";
  import { Jack, Knob, NodeSurface, Switch, SwitchHousing, useWISLNode } from "../../../node";

  let { data, id }: VisualizerNode = $props();
  let { displayOnly, getJackProps, getKnobProps, setParam, useAnimation, useDisplayValue } =
    useWISLNode<VisualizerNode>(() => id);
  let fgCanvas = $state<HTMLCanvasElement | null>(null);
  let bgCanvas = $state<HTMLCanvasElement | null>(null);
  let in1Data = $state<HTMLParagraphElement | null>(null);
  let in2Data = $state<HTMLParagraphElement | null>(null);
  let in1Connected = $state(false);
  let in2Connected = $state(false);

  const time = useDisplayValue("time");
  const fftSize = useDisplayValue("fftSize");
  const mult1 = useDisplayValue("mult1");
  const mult2 = useDisplayValue("mult2");

  const processor = $derived(data.processor);
  const mode = $derived(data.mode);
  const triggerMode = $derived(data.triggerMode);
  const triggerSource = $derived(data.triggerSource);
  const analyzer1 = $derived(processor.getOutputAnalyzer("out1"));
  const analyzer2 = $derived(processor.getOutputAnalyzer("out2"));

  const scopeState: ScopeState = {
    in1: { max: 0, min: 0, x: 0, y: 0 },
    in2: { max: 0, min: 0, x: 0, y: 0 },
    isSweeping: false,
    msSinceLastTrigger: 0,
    triggerMode: "disabled",
    triggerSource: "1",
    triggerThreshold: 0,
  };
  const dataTargetFrames = 10;
  let frameCounter = dataTargetFrames;

  $effect(() => {
    scopeState.triggerThreshold = data.triggerThreshold;
    scopeState.triggerSource = data.triggerSource;
    scopeState.triggerMode = data.triggerMode;
  });

  const connections = useNodeConnections();
  $effect(() => {
    const _connections = connections.current;

    untrack(() => {
      in1Connected = false;
      in2Connected = false;

      for (const connection of _connections) {
        if (connection.target === id) {
          if (connection.targetHandle === getJackProps("in1").name) {
            in1Connected = true;
          } else if (connection.targetHandle === getJackProps("in2").name) {
            in2Connected = true;
          }
        }
      }
    });
  });

  if (!displayOnly) {
    $effect(() => {
      if (fgCanvas && bgCanvas && in1Data && in2Data) {
        useAnimation(() => {
          if (fgCanvas && bgCanvas && in1Data && in2Data) {
            if (mode === "scope") {
              drawDoubleOscilloscope(
                fgCanvas,
                bgCanvas,
                scopeState,
                time.current,
                in1Connected ? processor.getInputScope("in1").readNew() : undefined,
                in2Connected ? processor.getInputScope("in2").readNew() : undefined,
                mult1.current,
                mult2.current,
                data.offset1,
                data.offset2,
              );

              frameCounter++;

              if (frameCounter >= dataTargetFrames) {
                frameCounter = 0;

                const in1 = scopeState.in1;
                const in2 = scopeState.in2;
                const pp1 = (in1.max - in1.min).toFixed(2);
                const pp2 = (in2.max - in2.min).toFixed(2);

                // Safe to update dom since the paragraph tags have no children
                // eslint-disable-next-line svelte/no-dom-manipulating
                in1Data.textContent = `[1] pp ${pp1}  max ${in1.max.toFixed(2)}  min ${in1.min.toFixed(2)}`;
                // eslint-disable-next-line svelte/no-dom-manipulating
                in2Data.textContent = `[2] pp ${pp2}  max ${in2.max.toFixed(2)}  min ${in2.min.toFixed(2)}`;
              }
            } else {
              drawDoubleFrequencySpectrum(
                fgCanvas,
                in1Connected ? analyzer1?.getSmoothedFloatFrequencyData() : undefined,
                in2Connected ? analyzer2?.getSmoothedFloatFrequencyData() : undefined,
              );
            }
          }
        });
      }
    });

    $effect(() => {
      if (mode === "scope") {
        processor.startScopes();
      } else {
        processor.stopScopes();
      }
    });

    $effect(() => {
      if (analyzer1) {
        analyzer1.fftSize = fftSize.current;
      }

      if (analyzer2) {
        analyzer2.fftSize = fftSize.current;
      }
    });
  }
</script>

<NodeSurface>
  <div class="canvas-wrapper">
    <canvas bind:this={bgCanvas} id="bg-canvas" width={1280} height={720}></canvas>
    <canvas bind:this={fgCanvas} id="fg-canvas" width={1280} height={720}></canvas>
  </div>
  <div class="data">
    <p bind:this={in1Data} class="in-data"></p>
    <p bind:this={in2Data} class="in-data"></p>
  </div>
  <div class="settings">
    <div class="core">
      <SwitchHousing label="Style">
        <Switch
          checked={mode === "scope"}
          onchange={(checked) => setParam("mode", checked ? "scope" : "spectrum")}
          ><Icon name="wave-sine" /></Switch
        >
        <Switch
          checked={mode === "spectrum"}
          onchange={(checked) => setParam("mode", checked ? "spectrum" : "scope")}
          ><Icon name="equalizer" /></Switch
        >
      </SwitchHousing>
      <div class="jacks">
        <Jack {...getJackProps("in1")} />
        <Jack {...getJackProps("in2")} />
        <Jack {...getJackProps("out1")} />
        <Jack {...getJackProps("out2")} />
      </div>
    </div>
    {#if mode === "scope"}
      <div style="display: flex; flex-direction: column;">
        <div style="display: flex;">
          <Knob {...getKnobProps("mult1")} />
          <Knob {...getKnobProps("mult2")} />
          <Knob {...getKnobProps("offset1")} />
          <Knob {...getKnobProps("offset2")} />
          <Knob {...getKnobProps("time")} />
        </div>
        <fieldset class="trigger-settings">
          <legend><p>Trigger</p></legend>
          <Knob {...getKnobProps("triggerThreshold")} />
          <SwitchHousing switchHeight="23px" switchWidth="23px" switchZ="6px" label="Mode">
            <Switch
              checked={triggerMode === "disabled"}
              onchange={(checked) => setParam("triggerMode", checked ? "disabled" : "rising-edge")}
              ><Icon name="prohibit" /></Switch
            >
            <Switch
              checked={triggerMode === "rising-edge"}
              onchange={(checked) =>
                setParam("triggerMode", checked ? "rising-edge" : "falling-edge")}
              ><Icon name="arrow-up-right" /></Switch
            >
            <Switch
              checked={triggerMode === "falling-edge"}
              onchange={(checked) =>
                setParam("triggerMode", checked ? "falling-edge" : "rising-edge")}
              ><Icon name="arrow-down-right" /></Switch
            >
          </SwitchHousing>
          <SwitchHousing switchHeight="23px" switchWidth="23px" switchZ="6px" label="Source">
            <Switch
              checked={triggerSource === "1"}
              onchange={(checked) => setParam("triggerSource", checked ? "1" : "2")}>1</Switch
            >
            <Switch
              checked={triggerSource === "2"}
              onchange={(checked) => setParam("triggerSource", checked ? "2" : "1")}>2</Switch
            >
          </SwitchHousing>
        </fieldset>
      </div>
    {:else}
      <Knob {...getKnobProps("fftSize")} />
    {/if}
  </div>
</NodeSurface>

<style>
  .settings {
    display: flex;
    align-items: left;
    width: 100%;
    margin: 5px 0px;
  }
  .data {
    background: var(--color-analog-well);
    margin: 0;
    width: 376px;
    margin-bottom: 4px;
    border-radius: 0px 0px 4px 4px;
    border-top: 1px solid var(--color-bg-surface-side);
    padding: 2px 0px;
    display: flex;
  }
  .in-data {
    flex: auto;
    white-space: pre-wrap;
    font-size: 8px;
    color: var(--color-text-primary-shadowed);
    margin: 0px 2px;
  }
  .trigger-settings {
    border: 1px solid var(--color-surface-border);
    border-radius: 4px;
    display: flex;
    align-items: end;
    justify-content: center;
    padding: 0;
    margin: 10px 10px 0px 10px;
  }
  .canvas-wrapper {
    position: relative;
    width: 376px;
    height: 180px;
    margin-top: 4px;
  }
  .canvas-wrapper canvas {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    border-radius: 4px 4px 0px 0px;
  }
  #bg-canvas {
    z-index: 1;
    background: var(--color-analog-well);
  }
  #fg-canvas {
    z-index: 2;
    background: transparent;
  }
  .core {
    border-right: 2px solid var(--color-surface-border);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .jacks {
    margin-top: 6px;
    display: grid;
    grid-template-columns: repeat(2, max-content);
  }
</style>
