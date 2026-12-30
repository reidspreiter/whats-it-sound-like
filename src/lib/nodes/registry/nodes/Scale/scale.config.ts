import { createProcessorConfig } from "../../../../audio/shared";
import url from "./scale.worklet.ts?worker&url";

export default createProcessorConfig("scale", url)
  .addOutput("out")
  .addInput("in")
  .addModulatableParam("offset", {
    param: {
      defaultValue: 0,
      displayConfig: { displayLabel: "Offset" },
      label: "Ofst",
      max: 1,
      min: -1,
    },
  })
  .addModulatableParam("multiplier", {
    param: {
      defaultValue: 1,
      displayConfig: { displayLabel: "Multiplier" },
      label: "Mult",
      max: 10,
      min: -10,
    },
  })
  .build();
