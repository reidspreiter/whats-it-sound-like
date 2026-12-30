import {
  createWISLAudioProcessor,
  isConnected,
  registerWISLProcessor,
  type WISLProcessArgs,
} from "../../../../audio/process";
import { getModulatedVal } from "../../../../audio/shared";
import CONFIG from "./scale.config";

class Scale extends createWISLAudioProcessor(CONFIG) {
  wislProcess(args: WISLProcessArgs<typeof CONFIG>): void {
    if (!isConnected(args.outputs.out)) {
      return;
    }

    const output = args.outputs.out[0];
    const input = args.inputs.in[0];

    const baseOffset = args.params.offset[0];
    const offsetInput = args.inputs.offset[0];
    const offsetModType = this.getParamModulationType("offset");

    const baseMultiplier = args.params.multiplier[0];
    const multiplierInput = args.inputs.multiplier[0];
    const multiplierModType = this.getParamModulationType("multiplier");

    for (let i = 0; i < output.length; i++) {
      const inputOffset = offsetInput?.[i] ?? 0;
      const offset = getModulatedVal(
        offsetModType,
        baseOffset,
        inputOffset,
        CONFIG.params.offset.min,
        CONFIG.params.offset.max,
      );

      const inputMultiplier = multiplierInput?.[i] ?? 0;
      const multiplier = getModulatedVal(
        multiplierModType,
        baseMultiplier,
        inputMultiplier,
        CONFIG.params.multiplier.min,
        CONFIG.params.multiplier.max,
      );

      const outVal = (input?.[i] ?? 0) * multiplier + offset;
      output[i] = outVal;
    }
  }
}

registerWISLProcessor(Scale);
