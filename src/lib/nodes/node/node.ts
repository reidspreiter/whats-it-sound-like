import type { Node, NodeOrigin, XYPosition } from "@xyflow/svelte";

import type { GenericParamConfig, WISLNodeConfig } from "./config";

import { audioManager, type ProcessorWorkletNode } from "../../audio";
import {
  type GetModulatableParams,
  type ParamModulationType,
  type WISLAudioProcessorConfig,
} from "../../audio/shared";
import { prop } from "../../util";
import { nodeRegistry } from "../registry";

export type GetNodeType<
  TConfig extends WISLNodeConfig<
    string,
    string,
    Record<string, GenericParamConfig>,
    undefined | WISLAudioProcessorConfig
  >,
> = WISLNode<
  TConfig["name"],
  keyof TConfig["numberParams"] & string,
  TConfig["params"],
  TConfig["processor"]
>;

type LiteralKeys<T> = keyof {
  [P in keyof T as string extends P ? never : P]: unknown;
};

export type MergeParams<
  TProcessorConfig extends undefined | WISLAudioProcessorConfig,
  TNumberParamNames extends string,
  TGenericParams extends Record<string, GenericParamConfig>,
> = {
  [
    K in
      | LiteralKeys<TGenericParams>
      | TNumberParamNames
      | (TProcessorConfig extends { params?: infer TParams }
          ? Extract<keyof TParams, string>
          : never)
  ]: K extends LiteralKeys<TGenericParams>
    ? TGenericParams[K]["defaultValue"]
    : // Do this string check to prevent default node types with generic param
      // types of `unknown` from collapsing to number
      string extends K
      ? TGenericParams[string]["defaultValue"]
      : number;
};

export type WISLNode<
  TName extends string = string,
  TNumberParamNames extends string = never,
  TGenericParams extends Record<string, GenericParamConfig> = Record<string, GenericParamConfig>,
  TProcessorConfig extends undefined | WISLAudioProcessorConfig =
    undefined | WISLAudioProcessorConfig,
> = Node<
  WISLNodeData<MergeParams<TProcessorConfig, TNumberParamNames, TGenericParams>, TProcessorConfig>,
  TName
>;

export type JsonifiedNodeData = Record<string, unknown> & { options: Record<string, unknown> };

export interface JsonifiedNode {
  data: JsonifiedNodeData;
  id: string;
  measured?: {
    height?: number;
    width?: number;
  };
  origin?: NodeOrigin;
  position: XYPosition;
  type: string;
  zIndex?: number;
}

export type WISLNodeData<
  TParams extends Record<string, unknown> = {},
  TProcessorConfig extends undefined | WISLAudioProcessorConfig = undefined,
> = TParams &
  (TProcessorConfig extends WISLAudioProcessorConfig
    ? { processor: ProcessorWorkletNode<TProcessorConfig> }
    : { processor?: undefined }) & { [key: string]: unknown } & {
    options: WISLNodeOptions<TProcessorConfig>;
  };

export interface WISLNodeParamOptions {
  modulationType: ParamModulationType;
}

export type WISLNodeOptions<
  TProcessorConfig extends undefined | WISLAudioProcessorConfig = undefined,
> = TProcessorConfig extends WISLAudioProcessorConfig
  ? { modulation: Record<GetModulatableParams<TProcessorConfig>, WISLNodeParamOptions> }
  : {};

/**
 * Initializes node data and processor. Nodes should not be placed on the flow without passing through this function.
 *
 * @param node A valid node
 * @returns ['node' with updated data, boolean: true if node was initialized successfully]
 */
export const initializeNode = (
  node: WISLNode,
  visualOnly: boolean = false,
): [WISLNode, boolean] => {
  if (!(node.type in nodeRegistry)) {
    console.error(`Failed to initialize node: type '${node.type}' is not registered`);
    return [node, false];
  }

  const config = nodeRegistry[node.type].config;

  node.data.options ??= {};

  // Initialize param reflections to their defaults if they aren't defined yet
  for (const [name, info] of Object.entries(config.numberParams)) {
    if (!Object.hasOwn(node.data, name)) {
      node.data[name] = info.defaultValue;
    }
  }

  for (const [name, info] of Object.entries(config.params)) {
    if (!Object.hasOwn(node.data, name)) {
      node.data[name] = info.defaultValue;
    }
  }

  if (config.processor !== undefined) {
    const data = node.data as WISLNodeData<{}, WISLAudioProcessorConfig>;

    if (!visualOnly) {
      node.data.processor = audioManager.addProcessor(node.id, config.processor);

      if (node.data.processor === undefined) {
        return [node, false];
      }
    }

    for (const [name, info] of Object.entries(
      (config.processor as WISLAudioProcessorConfig).params,
    )) {
      if (!Object.hasOwn(node.data, name)) {
        node.data[name] = info.defaultValue;
      }

      if (info.defaultModulationType !== undefined) {
        data.options.modulation ??= {};
        const modulation = data.options.modulation as Record<string, WISLNodeParamOptions>;
        modulation[name] ??= { modulationType: info.defaultModulationType };

        if (!Object.hasOwn(modulation[name], prop<WISLNodeParamOptions>("modulationType"))) {
          modulation[name].modulationType = info.defaultModulationType;
        }

        node.data.processor?.setParamModulationType(name as never, modulation[name].modulationType);
      }
    }
  }

  return [node, true];
};

export const deleteNode = (node: WISLNode) => {
  audioManager.deleteProcessor(node.id);
};

export const jsonifyNode = (node: WISLNode) => {
  const jsonData = {} as JsonifiedNodeData;

  if (node.type in nodeRegistry) {
    const config = nodeRegistry[node.type].config;

    for (const name of Object.keys(config.numberParams)) {
      jsonData[name] = node.data[name];
    }

    for (const name of Object.keys(config.params)) {
      jsonData[name] = node.data[name];
    }

    const nodeOptionsKey = prop<WISLNodeData>("options");
    jsonData[nodeOptionsKey] = node.data[nodeOptionsKey];

    if (config.processor !== undefined) {
      for (const name of Object.keys((config.processor as WISLAudioProcessorConfig).params)) {
        jsonData[name] = node.data[name];
      }
    }
  } else {
    console.error(`Failed to jsonify node: type '${node.type}' is not registered`);
  }

  return {
    data: jsonData,
    id: node.id,
    measured: node.measured,
    origin: node.origin,
    position: node.position,
    type: node.type,
    zIndex: node.zIndex,
  } satisfies JsonifiedNode;
};
