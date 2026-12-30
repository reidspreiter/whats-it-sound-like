import {
  PARAM_MODULATION_BUFFER_ENTRY_SIZE,
  type ParamModulationType,
  type RejectReservedParamName,
  type WISLAudioInputInfo,
  type WISLAudioOutputInfo,
  type WISLAudioParamInfo,
  type WISLAudioProcessorConfig,
} from ".";

type Prettify<T> = { [K in keyof T]: T[K] } & {};

interface WISLAudioInputConfig<TWithScope extends boolean> {
  label?: string;
  withScope?: TWithScope;
}

interface WISLAudioParamConfig extends Omit<
  Omit<WISLAudioParamInfo, "defaultModulationType">,
  "modulationTypeIndex"
> {}

interface WISLModulatableAudioParamConfig<
  TModulationType extends ParamModulationType,
> extends WISLAudioParamConfig {
  defaultModulationType?: TModulationType;
}

class ProcessorConfigBuilder<
  TInputs extends Record<string, WISLAudioInputInfo<boolean>> = {},
  TOutputs extends string = never,
  TParams extends Record<string, WISLAudioParamInfo<ParamModulationType | undefined>> = {},
> {
  private data: WISLAudioProcessorConfig = {
    inputs: {},
    name: "",
    outputs: {},
    params: {},
    url: "",
  };

  constructor(name?: string, url?: string, existingData?: WISLAudioProcessorConfig) {
    if (existingData) {
      this.data = existingData;
    } else if (name && url) {
      this.data.name = name;
      this.data.url = url;
    }
  }

  /**
   * Add an input to the processor
   * @param key The name of the input
   * @param config Optional configuration
   * @param config.withScope Initialize a scope for this input
   * @param config.label Label to be displayed on the output jack
   */
  addInput<const TKey extends string, TWithScope extends boolean = false>(
    key: TKey,
    config?: WISLAudioInputConfig<TWithScope>,
  ) {
    const inputIndex = Object.keys(this.data.inputs).length;
    const withScope = (config?.withScope ?? false) as TWithScope;

    const nextInputs = {
      ...this.data.inputs,
      [key]: {
        index: inputIndex,
        label: config?.label,
        withScope,
      } as WISLAudioInputInfo<TWithScope>,
    };

    type NextInputs = Prettify<Record<TKey, WISLAudioInputInfo<TWithScope>> & TInputs>;

    return new ProcessorConfigBuilder<NextInputs, TOutputs, TParams>(undefined, undefined, {
      ...this.data,
      inputs: nextInputs,
    });
  }

  /**
   * Add an audio parameter to the processor and also add an input on the processor with
   * the same name to allow for easy parameter modulation.
   */
  addModulatableParam<
    const TKey extends string,
    TDefaultModulationType extends ParamModulationType,
    TWithScope extends boolean = false,
  >(
    key: RejectReservedParamName<TKey>,
    config: {
      input?: WISLAudioInputConfig<TWithScope>;
      param: WISLModulatableAudioParamConfig<TDefaultModulationType>;
    },
  ) {
    const nextModulationIndex =
      Object.values(this.data.params).filter((v) => v.modulationTypeIndex !== undefined).length *
      PARAM_MODULATION_BUFFER_ENTRY_SIZE;

    const defaultModulationType = config.param.defaultModulationType ?? "additive";

    const paramConfig: WISLAudioParamInfo<ParamModulationType> = {
      ...config.param,
      defaultModulationType,
      modulationTypeIndex: nextModulationIndex,
    };

    const instance = this.addInput(key as string, config.input).addParam(
      key,
      // Cast here so we can reuse addParam method without exposing modulation-specific config
      paramConfig as unknown as WISLAudioParamConfig,
    );

    type NextInputs = Prettify<Record<TKey, WISLAudioInputInfo<TWithScope>> & TInputs>;

    type NextParams = Prettify<Record<TKey, WISLAudioParamInfo<TDefaultModulationType>> & TParams>;

    return instance as ProcessorConfigBuilder<NextInputs, TOutputs, NextParams>;
  }

  /**
   * Add an output to the processor
   * @param key The name of the output
   * @param config Optional configuration
   * @param config.channelCount Number of channels the output supports. Defaults to 1
   * @param config.label Label to be displayed on the output jack
   */
  addOutput<const TKey extends string>(
    key: TKey,
    config?: { channelCount?: number; label?: string },
  ) {
    const outputIndex = Object.keys(this.data.outputs).length;
    const nextOutputs = {
      ...this.data.outputs,
      [key]: {
        channelCount: config?.channelCount ?? 1,
        index: outputIndex,
        label: config?.label,
      } as WISLAudioOutputInfo,
    };

    return new ProcessorConfigBuilder<TInputs, TKey | TOutputs, TParams>(undefined, undefined, {
      ...this.data,
      outputs: nextOutputs,
    });
  }

  /**
   * Add an audio parameter to the processor
   * @param key The name of the parameter
   * @param config Parameter configuration
   */
  addParam<const TKey extends string>(
    key: RejectReservedParamName<TKey>,
    config: WISLAudioParamConfig,
  ) {
    const nextParams = { ...this.data.params };

    if (typeof key === "string") {
      nextParams[key] = config as WISLAudioParamInfo;
    }

    type NextParams = Prettify<Record<TKey, WISLAudioParamInfo> & TParams>;

    return new ProcessorConfigBuilder<TInputs, TOutputs, NextParams>(undefined, undefined, {
      ...this.data,
      params: nextParams,
    });
  }

  build(): WISLAudioProcessorConfig<TInputs, TOutputs, TParams> {
    return this.data as WISLAudioProcessorConfig<TInputs, TOutputs, TParams>;
  }
}

export const createProcessorConfig = (name: string, url: string) => {
  return new ProcessorConfigBuilder(name, url);
};
