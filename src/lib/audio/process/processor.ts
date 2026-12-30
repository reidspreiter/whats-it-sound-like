import {
  type GetConfigInputsWithScopes,
  type GetModulatableParams,
  initializeWISLScopeArrays,
  PARAM_MODULATION_BUFFER_CURR_INPUT_VALUE_OFFSET,
  PARAM_MODULATION_BUFFER_ENTRY_SIZE,
  type ParamModulationTypeID,
  type WISLAudioProcessorConfig,
  type WISLProcessorOptions,
  type WISLScopeArrays,
} from "../shared";

/**
 * Array of arrays for each input containing arrays for each channel.
 *
 * If an input is not connected, WebAudioInputs[name] will be empty.
 */
type WebAudioInputs = Float32Array[][];

/**
 * Array of arrays for each output containing arrays for each channel.
 *
 * If an output is not connected, WebAudioOutputs[name] will be empty.
 */
type WebAudioOutputs = Float32Array[][];

/**
 * If the parameter automation rate is a-rate, the array contains <block-size> values.
 *
 * If k-rate, the array only contains one value.
 */
type WebAudioParams = Record<string, Float32Array>;

interface WebAudioParamDescriptor {
  /**
   * Defaults to a-rate
   */
  automationRate?: AutomationRate;

  defaultValue?: number;
  maxValue?: number;
  minValue?: number;
  name: string;
}

export interface WebAudioOptions {
  numberOfInputs: number;
  numberOfOutputs: number;

  /**
   * Length must match numberOfOutputs
   */
  outputChannelCount?: number[];

  /**
   * Initial values of each parameter
   */
  parameterData?: Record<string, number>;

  /**
   * Data passed from AudioWorkletNode to the audio thread
   */
  processorOptions: WISLProcessorOptions;
}

export type WISLInputs<T> = { [K in keyof T]: Float32Array[] };
export type WISLOutputs<T> = { [K in keyof T]: Float32Array[] };
export type WISLParams<T> = { [K in keyof T]: Float32Array };
export type WISLProcessArgs<C extends WISLAudioProcessorConfig> = {
  inputs: WISLInputs<C["inputs"]>;
  outputs: WISLOutputs<C["outputs"]>;
  params: WISLParams<C["params"]>;
};

export const isConnected = (connection: Float32Array[]) => connection.length > 0;

export abstract class BaseWISLAudioProcessor<
  C extends WISLAudioProcessorConfig = WISLAudioProcessorConfig,
> extends AudioWorkletProcessor {
  static readonly config: WISLAudioProcessorConfig;

  static get parameterDescriptors(): WebAudioParamDescriptor[] {
    return Object.entries(this.config.params ?? {}).map(([name, info]) => ({
      automationRate: info.automationRate,
      defaultValue: info.defaultValue,
      maxValue: info.max,
      minValue: info.min,
      name,
    }));
  }

  private inputIndexMap: string[];
  private inputScopes?: Record<GetConfigInputsWithScopes<C>, WISLScopeArrays>;
  private outputIndexMap: string[];
  private paramIndexMap?: GetModulatableParams<C>[];
  private paramModulationInfo?: Float32Array<SharedArrayBuffer>;
  private processArgs: WISLProcessArgs<C>;

  constructor(options: WebAudioOptions) {
    super(options);

    // Config must be set statically via createWISLAudioProcessor() and looked up here.
    // Cannot set in constructor because web audio API relies on static parameterDescriptors().
    const config = (this.constructor as typeof BaseWISLAudioProcessor).config as C;

    this.processArgs = {
      inputs: {} as WISLInputs<C["inputs"]>,
      outputs: {} as WISLOutputs<C["outputs"]>,
      params: {} as WISLParams<C["params"]>,
    };

    const inputEntries = Object.entries(config.inputs ?? {});
    this.inputIndexMap = new Array<string>(inputEntries.length);
    for (const [name, info] of inputEntries) {
      (this.processArgs.inputs as Record<string, unknown>)[name] = new Float32Array([]);
      this.inputIndexMap[info.index] = name;
    }

    const outputEntries = Object.entries(config.outputs ?? {});
    this.outputIndexMap = new Array<string>(outputEntries.length);
    for (const [name, info] of outputEntries) {
      (this.processArgs.outputs as Record<string, unknown>)[name] = new Float32Array([]);
      this.outputIndexMap[info.index] = name;
    }

    for (const [name, buffers] of Object.entries(
      options.processorOptions.inputScopeBuffers ?? {},
    )) {
      this.inputScopes ??= {} as Record<GetConfigInputsWithScopes<C>, WISLScopeArrays>;
      this.inputScopes[name as GetConfigInputsWithScopes<C>] = initializeWISLScopeArrays(buffers);
    }

    const paramEntries = Object.entries(config.params);
    if (options.processorOptions.paramModulationBuffer !== undefined) {
      this.paramModulationInfo = new Float32Array(options.processorOptions.paramModulationBuffer);
      this.paramIndexMap = new Array(
        this.paramModulationInfo.length / PARAM_MODULATION_BUFFER_ENTRY_SIZE,
      );

      for (const [name, info] of paramEntries) {
        if (info.modulationTypeIndex !== undefined) {
          this.paramIndexMap[info.modulationTypeIndex / PARAM_MODULATION_BUFFER_ENTRY_SIZE] =
            name as GetModulatableParams<C>;
        }
      }
    }
  }

  getParamModulationType(name: GetModulatableParams<C>): ParamModulationTypeID {
    const config = (this.constructor as typeof BaseWISLAudioProcessor).config as C;
    return this.paramModulationInfo![
      config.params[name].modulationTypeIndex!
    ] as ParamModulationTypeID;
  }

  process(inputs: WebAudioInputs, outputs: WebAudioOutputs, params: WebAudioParams): boolean {
    for (let i = 0; i < inputs.length; i++) {
      const inputName = this.inputIndexMap[i];

      if (this.inputScopes !== undefined && inputName in this.inputScopes) {
        const arrays = this.inputScopes[inputName as GetConfigInputsWithScopes<C>];

        if (arrays.active[0] === 1 && isConnected(inputs[i])) {
          const inputData = inputs[i][0];
          const waveform = arrays.waveform;
          const bufferLength = waveform.length;
          const inputLength = inputData.length;
          let writePointer = arrays.writePointer[0];
          const spaceUntilEnd = bufferLength - writePointer;

          if (inputLength <= spaceUntilEnd) {
            waveform.set(inputData, writePointer);
            writePointer += inputLength;
            if (writePointer === bufferLength) {
              writePointer = 0;
            }
          } else {
            waveform.set(inputData.subarray(0, spaceUntilEnd), writePointer);
            const remaining = inputLength - spaceUntilEnd;
            waveform.set(inputData.subarray(spaceUntilEnd), 0);
            writePointer = remaining;
          }

          arrays.writePointer[0] = writePointer;
        }
      }

      (this.processArgs.inputs as Record<string, unknown>)[inputName] = inputs[i];
    }

    for (let i = 0; i < outputs.length; i++) {
      (this.processArgs.outputs as Record<string, unknown>)[this.outputIndexMap[i]] = outputs[i];
    }
    (this.processArgs.params as Record<string, unknown>) = params;

    if (this.paramModulationInfo !== undefined && this.paramIndexMap !== undefined) {
      for (let i = 0; i < this.paramIndexMap.length; i++) {
        const name = this.paramIndexMap[i];
        this.paramModulationInfo[
          i * PARAM_MODULATION_BUFFER_ENTRY_SIZE + PARAM_MODULATION_BUFFER_CURR_INPUT_VALUE_OFFSET
        ] = this.processArgs.inputs[name][0]?.[0] ?? 0;
      }
    }

    this.wislProcess(this.processArgs);
    return true;
  }

  abstract wislProcess(args: WISLProcessArgs<C>): void;
}

export function createWISLAudioProcessor<const C extends WISLAudioProcessorConfig>(config: C) {
  abstract class ConfiguredWISLAudioProcessor extends BaseWISLAudioProcessor<C> {
    static override readonly config: C = config;
  }

  return ConfiguredWISLAudioProcessor;
}

export const registerWISLProcessor = <
  // Capture the specific constructor type being passed in
  TProcessor extends {
    readonly config: WISLAudioProcessorConfig;
    new (options: WebAudioOptions): InstanceType<TProcessor>;
  },
>(
  processorConstructor: TProcessor,
) => {
  // Fully safe! TypeScript extracts the literal type 'C' straight from the class static property
  const config = processorConstructor.config;

  // @ts-expect-error registerProcessor accessed in the AudioWorkletGlobalScope
  registerProcessor(config.name, processorConstructor);
};
