import { useNodesData, useSvelteFlow } from "@xyflow/svelte";

import type {
  GetModulatableParams,
  ParamModulationType,
  WISLAudioProcessorConfig,
} from "../../audio/shared";
import type { JackProps, JackType, KnobProps, ModulatableParameterProps } from "./components";

import {
  type GenericParamConfig,
  getDisplayValue,
  getNodeRenderContext,
  type MergeParams,
  type WISLNode,
  type WISLNodeConfig,
  type WISLNodeData,
} from ".";
import { nodeRegistry } from "../registry";

const useAnimation = (animate: FrameRequestCallback) => {
  let frame: null | number = null;

  const stop = () => {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };

  const start = () => {
    const _animate: FrameRequestCallback = (time) => {
      animate(time);
      frame = requestAnimationFrame(_animate);
    };
    frame = requestAnimationFrame(_animate);
  };

  $effect(() => {
    start();

    return stop;
  });
};

type GetParams<TNode extends WISLNode> =
  TNode extends WISLNode<
    string,
    infer TNumberParamNames extends string,
    infer TGenericParams extends Record<string, GenericParamConfig>,
    infer TProcessorConfig extends undefined | WISLAudioProcessorConfig
  >
    ? MergeParams<TProcessorConfig, TNumberParamNames, TGenericParams>
    : Record<string, unknown>;

type _GetModulatableParamNames<TNode extends WISLNode> =
  TNode extends WISLNode<
    string,
    string,
    Record<string, GenericParamConfig>,
    infer TProcessorConfig extends undefined | WISLAudioProcessorConfig
  >
    ? TProcessorConfig extends WISLAudioProcessorConfig
      ? GetModulatableParams<TProcessorConfig>
      : never
    : never;

type GetNumericParams<TNode extends WISLNode> =
  TNode extends WISLNode<
    string,
    infer TNumberParamNames extends string,
    infer _ extends Record<string, GenericParamConfig>,
    infer TProcessorConfig extends undefined | WISLAudioProcessorConfig
  >
    ? {
        [
          K in
            | TNumberParamNames
            | (TProcessorConfig extends { params?: infer TParams }
                ? Extract<keyof TParams, string>
                : never)
        ]: number;
      }
    : Record<string, unknown>;

interface WISLNodeUtilities<TNode extends WISLNode = WISLNode> {
  displayOnly: boolean;
  getJackProps: <
    TName extends (TNode extends WISLNode<
      string,
      never,
      Record<string, GenericParamConfig>,
      infer TProcessorConfig extends WISLAudioProcessorConfig
    >
      ? keyof TProcessorConfig["inputs"] | keyof TProcessorConfig["outputs"]
      : never),
  >(
    name: TName,
  ) => JackProps;
  getKnobProps: <TName extends keyof GetNumericParams<TNode>>(name: string & TName) => KnobProps;
  getModulatableParamProps: <TName extends _GetModulatableParamNames<TNode>>(
    name: TName,
  ) => ModulatableParameterProps;
  setParam: <TName extends keyof GetParams<TNode>>(
    name: string & TName,
    value: GetParams<TNode>[TName],
  ) => void;
  setParamModulationType: <TName extends _GetModulatableParamNames<TNode>>(
    name: TName,
    type: ParamModulationType,
  ) => void;
  useAnimation: typeof useAnimation;
  useDisplayValue: <TName extends keyof GetNumericParams<TNode>>(
    name: string & TName,
  ) => {
    readonly current: number;
  };
}

export function useWISLNode<TNode extends WISLNode = WISLNode>(
  getId: () => string,
): WISLNodeUtilities<TNode> {
  const id = $derived(getId());
  const context = getNodeRenderContext();

  // Default no-ops for error cases or visual render contexts that don't rely on complete functionality
  const utilities: WISLNodeUtilities<TNode> = {
    displayOnly: false,
    getJackProps: (name) => {
      return { name, type: "output" };
    },
    getKnobProps: (name) => {
      return { defaultValue: 0.5, label: name, max: 1, min: 0, value: 0.5 };
    },
    getModulatableParamProps: (name) => {
      return {
        defaultModulationType: "additive",
        jackProps: { name, type: "input" },
        knobProps: { defaultValue: 0.5, label: name, max: 1, min: 0, value: 0.5 },
        modulationType: "additive",
        nodeId: id,
      };
    },
    setParam: () => {},
    setParamModulationType: () => {},
    useAnimation,
    useDisplayValue: () => ({ current: 0 }),
  };

  if (context.visualOnly) {
    utilities.displayOnly = true;
    return utilities;
  }

  const { updateNodeData } = useSvelteFlow();
  const nodeData = useNodesData<TNode>(id);

  if (nodeData.current === null) {
    console.error(`Failed to get data for utilities for node '${id}'`);
    return utilities;
  }

  const data = $derived(nodeData.current.data);
  const type = nodeData.current.type;

  if (type === undefined) {
    console.error(`Failed to get data for utilities for undefined node type '${id}'`);
    return utilities;
  }

  const nodeConfig = nodeRegistry[type]?.config as unknown as
    undefined | WISLNodeConfig<string, string, {}, WISLAudioProcessorConfig>;
  if (nodeConfig === undefined) {
    console.error(`Failed to get node config for type '${type}'`);
    return utilities;
  }

  utilities.getJackProps = (name) => {
    let type = "unknown";
    let label: string | undefined = undefined;

    if (nodeConfig.processor !== undefined) {
      if (name in nodeConfig.processor.inputs) {
        type = "input";
        label = nodeConfig.processor.inputs[name].label;
      } else if (name in nodeConfig.processor.outputs) {
        type = "output";
        label = nodeConfig.processor.outputs[name].label;
      }
    }

    if (type === "unknown") {
      console.error(`Failed to determine jack type for ${type}.${name}`);
      type = "output";
    }

    return { label, name, type: type as JackType };
  };

  utilities.getKnobProps = (name) => {
    const param =
      nodeConfig.processor !== undefined && name in nodeConfig.processor.params
        ? nodeConfig.processor.params[name]
        : name in nodeConfig.numberParams
          ? nodeConfig.numberParams[name]
          : undefined;

    return {
      defaultValue: param?.defaultValue,
      displayConfig: param?.displayConfig,
      label: param?.label ?? name,
      max: param?.max ?? 1,
      min: param?.min ?? 0,
      step: param?.step,
      get value() {
        return data[name] as number;
      },
      set value(v) {
        if (param) {
          utilities.setParam(name, v as GetParams<TNode>[typeof name]);
        }
      },
    } satisfies KnobProps;
  };

  utilities.setParamModulationType = (name, type) => {
    data.processor?.setParamModulationType(name, type);

    updateNodeData(id, { options: { modulation: { [name]: { modulationType: type } } } });
  };

  utilities.getModulatableParamProps = (name) => {
    let defaultModulationType = nodeConfig.processor.params[name].defaultModulationType;

    if (defaultModulationType === undefined) {
      console.error(`Default modulation type for ${name} is false`);
      defaultModulationType = "additive";
    }

    return {
      defaultModulationType,
      jackProps: utilities.getJackProps(name),
      knobProps: utilities.getKnobProps(name),
      modulationPercRatio: nodeConfig.processor.params[name].modulationPercRatio,
      get modulationType() {
        return (data as WISLNodeData<{}, WISLAudioProcessorConfig>).options.modulation[name]
          .modulationType;
      },
      set modulationType(v) {
        utilities.setParamModulationType(name, v);
      },
      nodeId: id,
      processor: data.processor,
    } satisfies ModulatableParameterProps;
  };

  utilities.useDisplayValue = (name) => {
    const param =
      nodeConfig.processor !== undefined && name in nodeConfig.processor.params
        ? nodeConfig.processor.params[name]
        : name in nodeConfig.numberParams
          ? nodeConfig.numberParams[name]
          : undefined;

    // Use $derived internally to prevent triggering state updates when the value doesn't change
    const value = $derived(getDisplayValue(data[name] as number, param?.displayConfig));

    return {
      get current() {
        return value;
      },
    };
  };

  utilities.setParam = (key, value) => {
    if (nodeConfig.processor !== undefined && key in nodeConfig.processor.params) {
      data.processor?.setParamValue(key, value as number);
    }

    updateNodeData(id, { [key]: value });
  };

  return utilities;
}
