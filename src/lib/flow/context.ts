import type { SvelteMap } from "svelte/reactivity";

import { createContext } from "svelte";

import type { JackType } from "../nodes";

/**
 * Stores jack connection counts
 * Use this instead of svelteFlow alternative to reduce state updates
 * required to have multiple listeners of connection events.
 *
 * Key format: `<node id>-<jack type>-<handle id | ''>
 */
export type ConnectionCountMap = SvelteMap<string, number>;

export const getJackConnectionContextKey = (
  nodeId: string,
  type: JackType,
  handleId: null | string | undefined,
) => {
  return `${nodeId}-${type}-${handleId ?? ""}`;
};

export const [getJackConnectionContext, setJackConnectionContext] =
  createContext<ConnectionCountMap>();
