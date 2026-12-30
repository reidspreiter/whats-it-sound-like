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
export const reservedParamNames = ["processor", "options"] as const;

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

// Values must be uint8 to fit in array buffer
export const ParamModulationTypeIDs = {
  additive: 0x00,
  direct: 0x01,
  maximum: 0x04,
  minimum: 0x03,
  multiplicative: 0x02,
} as const;

export type ParamModulationType = keyof typeof ParamModulationTypeIDs;
export type ParamModulationTypeID = (typeof ParamModulationTypeIDs)[ParamModulationType];

export const PARAM_MODULATION_MULTIPLIER_MIN = -10;
export const PARAM_MODULATION_MULTIPLIER_MAX = 10;
export const PARAM_MODULATION_MULTIPLIER_RANGE =
  PARAM_MODULATION_MULTIPLIER_MAX - PARAM_MODULATION_MULTIPLIER_MIN;

export const getModulatedVal = (
  type: ParamModulationTypeID,
  baseVal: number,
  inputVal: number,
  paramMin: number,
  paramMax: number,
) => {
  switch (type) {
    case ParamModulationTypeIDs.additive:
      return baseVal + inputVal;
    case ParamModulationTypeIDs.direct:
      return inputVal;
    case ParamModulationTypeIDs.maximum:
      return Math.min(baseVal, inputVal);
    case ParamModulationTypeIDs.minimum:
      return Math.max(baseVal, inputVal);
    case ParamModulationTypeIDs.multiplicative:
      return (
        (((baseVal - paramMin) / (paramMax - paramMin)) * PARAM_MODULATION_MULTIPLIER_RANGE -
          PARAM_MODULATION_MULTIPLIER_MAX) *
        inputVal
      );
    default:
      return baseVal;
  }
};

export interface WISLAudioParamInfo<
  TModulationType extends ParamModulationType | undefined = undefined,
> extends NumberParamInfo {
  automationRate?: AutomationRate;
  defaultModulationType: TModulationType;
  /**
   * Ratio to convert signal (-1 to 1) to the audio parameter's unit.
   * Defaults to the parameter's max value.
   */
  modulationPercRatio?: number;

  modulationTypeIndex: TModulationType extends undefined ? undefined : number;
}

export interface WISLAudioProcessorConfig<
  TInputs extends Record<string, WISLAudioInputInfo<boolean>> = Record<
    string,
    WISLAudioInputInfo<boolean>
  >,
  TOutputs extends string = string,
  TParams extends Record<string, WISLAudioParamInfo<ParamModulationType | undefined>> = Record<
    string,
    WISLAudioParamInfo<ParamModulationType | undefined>
  >,
> {
  inputs: TInputs;
  name: string;
  outputs: Record<TOutputs, WISLAudioOutputInfo>;
  params: TParams;
  url: string;
}

export type GetConfigInputsWithScopes<TProcessorConfig extends WISLAudioProcessorConfig> = keyof {
  [
    K in keyof TProcessorConfig["inputs"] as TProcessorConfig["inputs"][K] extends WISLAudioInputInfo<true>
      ? K
      : never
  ]: true;
};

export type GetModulatableParams<TProcessorConfig extends WISLAudioProcessorConfig> = keyof {
  [
    K in keyof TProcessorConfig["params"] as TProcessorConfig["params"][K] extends WISLAudioParamInfo<ParamModulationType>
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

/**
 * Tracks the param modulation type for applicable params.
 * Aligned for `Float32Array`.
 *
 * Only params marked with addModulatableParam are stored here.
 *
 * Layout:
 * | modulation type | current input value | modulation type...
 * The modulation index stored with params accesses the
 * modulation type field for the param.
 */
export type ParamModulationBuffer = SharedArrayBuffer;
export const PARAM_MODULATION_BUFFER_ENTRY_SIZE = 2;
export const PARAM_MODULATION_BUFFER_CURR_INPUT_VALUE_OFFSET = 1;

export interface WISLProcessorOptions {
  inputScopeBuffers?: Record<string, WISLScopeArrayBuffers>;
  paramModulationBuffer?: ParamModulationBuffer;
}

export interface WISLWorkletNodeOptions extends Omit<AudioWorkletNodeOptions, "processorOptions"> {
  processorOptions: WISLProcessorOptions;
}
