// This file should only contain types and implementations that can be imported by both the main and audio threads

// Web audio API identifies connections by index. We need a reliable way to map custom connection names to their indexes.
interface WISLAudioBufferInfo {
  index: number;
  label?: string;
}

export interface WISLAudioInputInfo<
  TWithScope extends boolean = boolean,
> extends WISLAudioBufferInfo {
  withScope: TWithScope;
}

export interface WISLAudioOutputInfo extends WISLAudioBufferInfo {
  channelCount: number;
}

export const FFTSizes = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192] as const;
export type FFTSize = (typeof FFTSizes)[number];

/**
 * List of reserved parameter names that nodes should not define
 */
export const reservedParamNames = ["processor"] as const;

/**
 * Reserved parameter names that nodes should not define
 */
export type ReservedParamNames = (typeof reservedParamNames)[number];

export type RejectReservedParamName<TKey extends string> = TKey extends ReservedParamNames
  ? ["Error: Parameter name is reserved", TKey]
  : TKey;

/**
 * - a-rate: parameter value updated every frame
 * - k-rate: parameter value updated every block
 */
export type AutomationRate = "a-rate" | "k-rate";

export interface DisplayConfig {
  /**
   * - `0`: linear (default, no effect)
   * - `< 0`: log of value using this base
   * - `> 0` this base to the power of value
   *
   * Step is applied before displayBase. Multiplier and offset are applied afterwards.
   */
  displayBase?: number;
  /**
   * Different from `label` member included in many interfaces.
   * `label` is what is displayed on the node.
   * `displayLabel` is the full name for tooltips and other descriptions.
   *
   * If this is not provided, consumers should fall back to `label`. `label` is
   * usually required, but if it isn't and is not provided, consumers should
   * fall back to the name of the parameter/buffer/other.
   *
   * The reason for so many labels is so we can keep our descriptions together in the config.
   * The parameter name should rarely change once defined. Having a separate `label` allows us
   * to change what the user sees while keeping the internal definition consistent.
   */
  displayLabel?: string;

  displayMultiplier?: number;
  displayOffset?: number;
  displayPrecision?: number;
  displayUnit?: string;
}

export interface NumberParamInfo {
  defaultValue: number;
  displayConfig?: DisplayConfig;
  label: string;
  max: number;
  min: number;
  step?: number;
}

export interface WISLAudioParamInfo extends NumberParamInfo {
  automationRate?: AutomationRate;
}

export interface WISLAudioProcessorConfig<
  TInputs extends Record<string, WISLAudioInputInfo<boolean>> = Record<
    string,
    WISLAudioInputInfo<boolean>
  >,
  TOutputs extends string = string,
  TParams extends string = string,
> {
  inputs: TInputs;
  name: string;
  outputs: Record<TOutputs, WISLAudioOutputInfo>;
  params: Record<TParams, WISLAudioParamInfo>;
  url: string;
}

export type GetConfigInputsWithScopes<TProcessorConfig extends WISLAudioProcessorConfig> = keyof {
  [
    K in keyof TProcessorConfig["inputs"] as TProcessorConfig["inputs"][K] extends WISLAudioInputInfo<true>
      ? K
      : never
  ]: true;
};

export interface WISLScopeArrayBuffers {
  /** Tells the processor whether to track data or not. Intended for Int32Array. */
  active: SharedArrayBuffer;
  /** The actual waveform data. Intended for Float32Array. */
  waveform: SharedArrayBuffer;
  /** Tracks where the processor last populated waveform data. Intended for Int32Array. */
  writePointer: SharedArrayBuffer;
}

export interface WISLScopeArrays {
  active: Int32Array<SharedArrayBuffer>;
  waveform: Float32Array<SharedArrayBuffer>;
  writePointer: Int32Array<SharedArrayBuffer>;
}

export const initializeWISLScopeArrays = (buffers: WISLScopeArrayBuffers): WISLScopeArrays => {
  return {
    active: new Int32Array(buffers.active),
    waveform: new Float32Array(buffers.waveform),
    writePointer: new Int32Array(buffers.writePointer),
  };
};

export const SCOPE_WAVEFORM_SAMPLES = 7000;

export interface WISLProcessorOptions {
  inputScopeBuffers?: Record<string, WISLScopeArrayBuffers>;
}

export interface WISLWorkletNodeOptions extends Omit<AudioWorkletNodeOptions, "processorOptions"> {
  processorOptions: WISLProcessorOptions;
}
