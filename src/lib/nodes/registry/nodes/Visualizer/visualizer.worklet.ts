import {
  createWISLAudioProcessor,
  isConnected,
  registerWISLProcessor,
  type WISLProcessArgs,
} from "../../../../audio/process";
import CONFIG from "./visualizer.config";

class Visualizer extends createWISLAudioProcessor(CONFIG) {
  wislProcess(args: WISLProcessArgs<typeof CONFIG>): void {
    const in1 = args.inputs.in1[0];
    const in2 = args.inputs.in2[0];
    const out1 = args.outputs.out1[0];
    const out2 = args.outputs.out2[0];

    if (isConnected(args.inputs.in1)) {
      out1.set(in1);
    }

    if (isConnected(args.inputs.in2)) {
      out2.set(in2);
    }
  }
}

registerWISLProcessor(Visualizer);
