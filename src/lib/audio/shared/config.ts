import type {
  RejectReservedParamName,
  WISLAudioInputInfo,
  WISLAudioOutputInfo,
  WISLAudioParamInfo,
  WISLAudioProcessorConfig,
} from ".";

type Prettify<T> = { [K in keyof T]: T[K] } & {};

class ProcessorConfigBuilder<
  TInputs extends Record<string, WISLAudioInputInfo<boolean>> = {},
  TOutputs extends string = never,
  TParams extends string = never,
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
    config?: { label?: string; withScope?: TWithScope },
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
    config: WISLAudioParamInfo,
  ) {
    const nextParams = { ...this.data.params };

    if (typeof key === "string") {
      nextParams[key] = config;
    }

    return new ProcessorConfigBuilder<TInputs, TOutputs, TKey | TParams>(undefined, undefined, {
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
