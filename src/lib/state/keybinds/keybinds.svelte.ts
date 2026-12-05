import { SvelteSet } from "svelte/reactivity";

import type { BooleanMap } from "../../util";

export type Keybind = string[];

export interface Keybinds {
  addEdgeOnTop: Keybind;
  deleteSelected: Keybind;
  deleteTopCable: Keybind;
  mute: Keybind;
  selectCableEdge: Keybind;
}

/**
 * Keys to press to perform an action.
 *
 * Keybind state does not handle click events. These are easier to trigger
 * from component-specific event listeners.
 */
export const keybinds = $state<Keybinds>({
  addEdgeOnTop: ["Control"],
  deleteSelected: ["Backspace"],
  deleteTopCable: ["Shift"],
  mute: ["m"],
  selectCableEdge: ["e"],
});

type KeybindActionType = "press" | "toggle";

/**
 * If a keybind does not have a corresponding keybind action, it is treated as
 * if it was set to "toggle"
 */
const keybindActions: Partial<Record<keyof Keybinds, KeybindActionType>> = {
  mute: "toggle",
};

/**
 * Which keybind-related keys are currently pressed
 */
export const keysPressed = new SvelteSet<string>();

/**
 * Which keys have keybinds associated with them
 */
export const keyboundKeys = new SvelteSet<string>(Object.values(keybinds).flat());

const makeKeybindFlags = (kb: Keybinds) => {
  const res: Record<string, false> = {};
  for (const keybind in kb) {
    res[keybind] = false;
  }
  return res as BooleanMap<Keybinds>;
};

/**
 * What keybind actions are active
 */
export const keybindFlags = $state<BooleanMap<Keybinds>>(makeKeybindFlags(keybinds));

/**
 * Indicates if a keybind is pressed or not. Pressed is different than active. Active
 * respects the keybind's action, pressed is whether or not the keybind is pressed.
 */
const keybindsPressed: BooleanMap<Keybinds> = makeKeybindFlags(keybinds);

const updateKeybindFlags = () => {
  for (const key in keybinds) {
    const _key = key as keyof Keybinds;
    const pressed = keybinds[_key].every((v) => keysPressed.has(v));
    const prevPressed = keybindsPressed[_key];

    const action = keybindActions[_key];
    switch (action) {
      case "toggle":
        if (!prevPressed && pressed) {
          keybindFlags[_key] = !keybindFlags[_key];
        }
        break;
      case "press":
      default:
        keybindFlags[_key] = pressed;
    }

    keybindsPressed[_key] = pressed;
  }
};

$effect.root(() => {
  $effect(() => {
    const _ = keysPressed.size;
    updateKeybindFlags();
  });
});
