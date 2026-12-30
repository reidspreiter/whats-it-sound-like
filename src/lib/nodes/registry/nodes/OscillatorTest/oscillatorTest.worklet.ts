import {
  createWISLAudioProcessor,
  isConnected,
  registerWISLProcessor,
  type WISLProcessArgs,
} from "../../../../audio/process";
import { Dsp, getModulatedVal } from "../../../../audio/shared";
import { clamp } from "../../../../util";
import CONFIG from "./oscillatorTest.config";

class OscillatorTest extends createWISLAudioProcessor(CONFIG) {
  private phase = 0;

  wislProcess(args: WISLProcessArgs<typeof CONFIG>): void {
    const output = args.outputs.out[0];

    const baseSemitones = args.params.frequency[0];
    const freqModType = this.getParamModulationType("frequency");
    const freqParmConnected = isConnected(args.inputs.frequency);
    const maxFrequency = sampleRate / 2;

    for (let i = 0; i < output.length; i++) {
      const inputSemitones = freqParmConnected
        ? args.inputs.frequency[0][i] * Dsp.SIGNAL_TO_SEMITONE_MULTIPLIER
        : 0;
      const semitones = getModulatedVal(
        freqModType,
        baseSemitones,
        inputSemitones,
        CONFIG.params.frequency.min,
        CONFIG.params.frequency.max,
      );

      const frequency = clamp(Dsp.FREQ_C4 * Math.pow(2, semitones / 12), 0, maxFrequency);
      const increment = frequency / sampleRate;
      // This sin approximation is apparently faster than Math.sin but this
      // has not been verified in our environment yet
      const x = this.phase * 2.0 - 1.0;
      output[i] = 4.0 * x * (1.0 - Math.abs(x));

      this.phase += increment;
      if (this.phase >= 1.0) {
        this.phase -= 1.0;
      }
    }
  }
}

registerWISLProcessor(OscillatorTest);
