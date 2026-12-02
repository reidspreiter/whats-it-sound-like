import { createProcessorConfig } from "../../../../audio/shared";
import url from "./visualizer.worklet.ts?worker&url";

export default createProcessorConfig("visualizer", url)
  .addInput("in1", { label: "In 1", withScope: true })
  .addInput("in2", { label: "In 2", withScope: true })
  .addOutput("out1", { label: "Out 1" })
  .addOutput("out2", { label: "Out 2" })
  .build();
