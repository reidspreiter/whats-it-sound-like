import { WISLAnalyzerNode } from "./analyzer";
import { WISLScope } from "./scope";
import {
  type FFTSize,
  type GetConfigInputsWithScopes,
  type GetModulatableParams,
  PARAM_MODULATION_BUFFER_CURR_INPUT_VALUE_OFFSET,
  PARAM_MODULATION_BUFFER_ENTRY_SIZE,
  type ParamModulationType,
  ParamModulationTypeIDs,
  SCOPE_WAVEFORM_SAMPLES,
  type WISLAudioProcessorConfig,
  type WISLProcessorOptions,
  type WISLScopeArrayBuffers,
  type WISLWorkletNodeOptions,
} from "./shared";

const ANALYZE_ALL_CHANNELS_ID = -1;

export interface AnalyzerOptions {
  channel?: number;
  fftSize?: FFTSize;
}

type OutputAnalyzers<TProcessorConfig extends WISLAudioProcessorConfig> = Partial<
  Record<
    keyof TProcessorConfig["outputs"],
    { analyzers: Record<number, WISLAnalyzerNode>; splitter?: ChannelSplitterNode }
  >
>;

export class ProcessorWorkletNode<
  TProcessorConfig extends WISLAudioProcessorConfig = WISLAudioProcessorConfig,
> extends AudioWorkletNode {
  private config: WISLAudioProcessorConfig;
  private inputScopes: Record<GetConfigInputsWithScopes<TProcessorConfig>, WISLScope>;
  private outputAnalyzers: OutputAnalyzers<TProcessorConfig> = {};
  private paramModulationInfo?: Float32Array<SharedArrayBuffer>;

  constructor(context: BaseAudioContext, config: WISLAudioProcessorConfig) {
    const inputEntries = Object.entries(config.inputs);
    const outputEntries = Object.entries(config.outputs);
    const paramEntries = Object.entries(config.params);
    const modulatableParamEntries = paramEntries.filter(
      ([_, info]) => info.modulationTypeIndex !== undefined,
    );

    const inputScopes = {} as Record<GetConfigInputsWithScopes<TProcessorConfig>, WISLScope>;
    const inputScopeBuffers: Record<string, WISLScopeArrayBuffers> = {};

    for (const [name, info] of inputEntries) {
      if (info.withScope) {
        const buffers: WISLScopeArrayBuffers = {
          active: new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT),
          waveform: new SharedArrayBuffer(Float32Array.BYTES_PER_ELEMENT * SCOPE_WAVEFORM_SAMPLES),
          writePointer: new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT),
        };

        inputScopeBuffers[name] = buffers;
        inputScopes[name as GetConfigInputsWithScopes<TProcessorConfig>] = new WISLScope(buffers);
      }
    }

    const outputChannelCount = new Array<number>(outputEntries.length);

    for (const [_, info] of outputEntries) {
      outputChannelCount[info.index] = info.channelCount;
    }

    let paramModulationTypeBuffer: SharedArrayBuffer | undefined = undefined;
    let paramModulationTypesArray: Float32Array<SharedArrayBuffer> | undefined = undefined;
    if (modulatableParamEntries.length > 0) {
      paramModulationTypeBuffer = new SharedArrayBuffer(
        Float32Array.BYTES_PER_ELEMENT *
          modulatableParamEntries.length *
          PARAM_MODULATION_BUFFER_ENTRY_SIZE,
      );
      paramModulationTypesArray = new Float32Array(paramModulationTypeBuffer);

      for (const [_, info] of modulatableParamEntries) {
        paramModulationTypesArray[info.modulationTypeIndex!] =
          ParamModulationTypeIDs[info.defaultModulationType!];
      }
    }

    const processorOptions: WISLProcessorOptions = {};
    if (Object.keys(inputScopes).length > 0) {
      processorOptions.inputScopeBuffers = inputScopeBuffers;
    }

    if (paramModulationTypeBuffer !== undefined) {
      processorOptions.paramModulationBuffer = paramModulationTypeBuffer;
    }

    const options = {
      channelCount: 1,
      channelCountMode: "explicit",
      channelInterpretation: "speakers",
      numberOfInputs:
        inputEntries.length === 0 && outputEntries.length === 0 ? 1 : inputEntries.length,
      numberOfOutputs: outputEntries.length,
      outputChannelCount,
      processorOptions,
    } satisfies WISLWorkletNodeOptions;

    super(context, config.name, options);

    this.config = config;
    this.inputScopes = inputScopes;

    if (paramModulationTypesArray !== undefined) {
      this.paramModulationInfo = paramModulationTypesArray;
    }
  }

  /**
   * Get a scope for an input with a scope in the node config
   * @param name The name of the input
   */
  getInputScope(name: GetConfigInputsWithScopes<TProcessorConfig>): WISLScope {
    return this.inputScopes[name];
  }

  /**
   * Get an analyzer for a specific output.
   * @param name The name of the output
   * @param options Channel to monitor and FFT size. Defaults to monitor all channels with FFT size 2048. First channel is `1`
   */
  getOutputAnalyzer(
    name: keyof TProcessorConfig["outputs"] & string,
    options?: AnalyzerOptions,
  ): null | WISLAnalyzerNode {
    const channel = options?.channel ?? ANALYZE_ALL_CHANNELS_ID;

    const analyzer = this.outputAnalyzers[name]?.analyzers[channel];
    if (analyzer != null) {
      return analyzer;
    }

    return this.createOutputAnalyzer(name, options);
  }

  getParamModulationValue(name: GetModulatableParams<TProcessorConfig>) {
    const paramIndex = this.config.params[name].modulationTypeIndex;

    if (paramIndex !== undefined) {
      return this.paramModulationInfo![
        paramIndex + PARAM_MODULATION_BUFFER_CURR_INPUT_VALUE_OFFSET
      ];
    }
    return 0;
  }

  setParamModulationType(name: GetModulatableParams<TProcessorConfig>, value: ParamModulationType) {
    const paramIndex = this.config.params[name].modulationTypeIndex;

    if (paramIndex !== undefined) {
      this.paramModulationInfo![paramIndex] = ParamModulationTypeIDs[value];
    }
  }

  setParamValue(name: keyof TProcessorConfig["params"], value: number) {
    const param = this.parameters.get(String(name));
    if (param !== undefined) {
      param.value = value;
    }
  }

  startScopes() {
    for (const scope of Object.values(this.inputScopes)) {
      (scope as WISLScope).start();
    }
  }

  stopScopes() {
    for (const scope of Object.values(this.inputScopes)) {
      (scope as WISLScope).stop();
    }
  }

  private createOutputAnalyzer(
    name: keyof TProcessorConfig["outputs"] & string,
    options?: AnalyzerOptions,
  ): null | WISLAnalyzerNode {
    if (options?.channel != null && options?.channel < 1) {
      console.error(
        `Error creating alayzer: provided channel (${options?.channel}) must not be less than 1`,
      );
      return null;
    }

    const channel = options?.channel ? options.channel - 1 : ANALYZE_ALL_CHANNELS_ID;

    if (!(name in this.config.outputs)) {
      console.error(`Error creating analyzer: invalid output '${name}'`);
      return null;
    }

    const outputInfo = this.config.outputs[name];

    if (channel != ANALYZE_ALL_CHANNELS_ID && channel > outputInfo.channelCount - 1) {
      console.error(
        `Error creating analyser: invalid channel '${channel + 1}',  number of channels = ${outputInfo.channelCount}`,
      );
      return null;
    }

    this.outputAnalyzers[name] ??= { analyzers: {} };
    const analyzer = new WISLAnalyzerNode(this.context, { fftSize: options?.fftSize ?? 2048 });

    if (channel !== ANALYZE_ALL_CHANNELS_ID) {
      // To analyze a specific channel, we need to connect a splitter
      if (this.outputAnalyzers[name]?.splitter === undefined) {
        const splitter = new ChannelSplitterNode(this.context, {
          numberOfOutputs: outputInfo.channelCount,
        });
        this.connect(splitter, outputInfo.index);

        this.outputAnalyzers[name].splitter = splitter;
      }

      this.outputAnalyzers[name].splitter.connect(analyzer, channel);
    } else {
      this.connect(analyzer, outputInfo.index);
    }

    this.outputAnalyzers[name].analyzers[channel] = analyzer;

    return analyzer;
  }
}
