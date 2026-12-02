import type {
  NumberParamInfo,
  RejectReservedParamName,
  WISLAudioProcessorConfig,
} from "../../audio/shared";

export interface WISLNodeConfig<
  TName extends string = string,
  TNumberParamNames extends string = string,
  TGenericParams extends Record<string, GenericParamConfig<unknown>> = Record<
    string,
    GenericParamConfig<unknown>
  >,
  TProcessorConfig extends undefined | WISLAudioProcessorConfig = undefined,
> {
  name: TName;
  numberParams: Record<TNumberParamNames, NumberParamInfo>;
  params: TGenericParams;
  processor: TProcessorConfig;
}

interface _WISLNodeConfig {
  name: string;
  numberParams?: Record<string, NumberParamInfo>;
  params?: Record<string, GenericParamConfig>;
  processor?: WISLAudioProcessorConfig;
}

export interface GenericParamConfig<T = unknown> {
  defaultValue: T;
}

class NodeConfigBuilder<
  TName extends string = string,
  TNumberParamNames extends string = never,
  TGenericParams extends Record<string, GenericParamConfig<unknown>> = Record<
    string,
    GenericParamConfig<unknown>
  >,
  TProcessorConfig extends WISLAudioProcessorConfig = never,
> {
  private data: _WISLNodeConfig = { name: "", numberParams: {}, params: {} };

  constructor(name?: TName, existingData?: _WISLNodeConfig) {
    if (existingData) {
      this.data = existingData;
    } else if (name) {
      this.data.name = name;
    }
  }

  /**
   * Add a persistent node parameter that can be used with knobs
   */
  addNumberParam<const TKey extends string>(
    name: RejectReservedParamName<TKey>,
    config: NumberParamInfo,
  ) {
    const numberParams = { ...this.data.numberParams };

    if (typeof name === "string") {
      numberParams[name] = config;
    }

    return new NodeConfigBuilder<TName, TKey | TNumberParamNames, TGenericParams, TProcessorConfig>(
      undefined,
      {
        ...this.data,
        numberParams,
      },
    );
  }

  /**
   * Add a persistent node parameter
   */
  addParam<const TKey extends string, T>(
    name: RejectReservedParamName<TKey>,
    config: GenericParamConfig<T>,
  ) {
    const params = { ...this.data.params };

    if (typeof name === "string") {
      params[name] = config;
    }

    return new NodeConfigBuilder<
      TName,
      TNumberParamNames,
      Record<TKey, GenericParamConfig<T>> & TGenericParams,
      TProcessorConfig
    >(undefined, {
      ...this.data,
      params,
    });
  }

  build(): WISLNodeConfig<TName, TNumberParamNames, TGenericParams, TProcessorConfig> {
    return this.data as WISLNodeConfig<TName, TNumberParamNames, TGenericParams, TProcessorConfig>;
  }

  /**
   * Add the node's corresponding audio processor config, if it has one
   * @param config The audio processor config
   */
  withProcessor<const TProcessorConfig extends WISLAudioProcessorConfig>(config: TProcessorConfig) {
    return new NodeConfigBuilder<TName, TNumberParamNames, TGenericParams, TProcessorConfig>(
      undefined,
      {
        ...this.data,
        processor: config,
      },
    );
  }
}

/**
 *
 * @param name The node name. This should never change. If changed, all existing projects using the
 * old name will fail to initialize the node on reload.
 */
export const createNodeConfig = <const TName extends string>(name: TName) => {
  return new NodeConfigBuilder<TName>(name);
};
