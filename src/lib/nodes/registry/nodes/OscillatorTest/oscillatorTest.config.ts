import { createProcessorConfig, Dsp } from "../../../../audio/shared";
import { SEMITONES_PER_OCTAVE } from "../../../../audio/shared/dsp";
import url from "./oscillatorTest.worklet.ts?worker&url";

const knobSemitoneRange = 76;

export default createProcessorConfig("oscillator-test", url)
  .addOutput("out")
  // 76 semitones above and below C4
  .addModulatableParam("frequency", {
    param: {
      defaultValue: 0,
      displayConfig: {
        displayBase: Dsp.FREQ_SEMITONE,
        displayLabel: "Frequency",
        displayMultiplier: Dsp.FREQ_C4,
        displayUnit: "Hz",
      },
      label: "Freq",
      max: knobSemitoneRange,
      min: -knobSemitoneRange,
      modulationPercRatio:
        (Dsp.SIGNAL_OCTAVE_RANGE * SEMITONES_PER_OCTAVE * 0.5) / knobSemitoneRange,
    },
  })
  .build();
