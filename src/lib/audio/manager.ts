import type { WISLAudioProcessorConfig } from "./shared";

import { ProcessorWorkletNode } from "./worklet";

class AudioManager {
  get damped() {
    return this._damped;
  }
  set damped(damped: boolean) {
    if (damped === this._damped) {
      return;
    }

    this._damped = damped;

    const rampTimeSeconds = 0.5;

    // Nyquist frequency
    const maxHz = this.context.sampleRate / 2;

    if (damped) {
      clearTimeout(this.dampedTimeout);

      const now = this.context.currentTime;

      if (this.dampedFilter === undefined) {
        // If damped filter isn't undefined, the nodes are already connected correctly and we just
        // need to re-ramp to target
        this.dampedFilter = new BiquadFilterNode(this.context, {
          frequency: maxHz,
          type: "lowpass",
        });
        this.dampedFilter.connect(this.context.destination);
        this.globalGain.connect(this.dampedFilter);
        this.globalGain.disconnect(this.context.destination);
      } else {
        this.dampedFilter.frequency.cancelScheduledValues(now);
        this.dampedFilter.frequency.setValueAtTime(this.dampedFilter.frequency.value, now);
      }

      const targetHz = 250;
      const targetTime = now + rampTimeSeconds;
      this.dampedFilter.frequency.linearRampToValueAtTime(targetHz, targetTime);
    } else if (this.dampedFilter !== undefined) {
      clearTimeout(this.dampedTimeout);

      const targetTime = this.context.currentTime + rampTimeSeconds;

      this.dampedFilter.frequency.linearRampToValueAtTime(maxHz, targetTime);

      this.dampedTimeout = setTimeout(
        () => {
          this.globalGain.connect(this.context.destination);

          if (this.dampedFilter !== undefined) {
            this.globalGain.disconnect(this.dampedFilter);
            this.dampedFilter.disconnect();
            this.dampedFilter = undefined;
          }
        },
        (rampTimeSeconds + 0.05) * 1000,
      );
    }
  }
  get destination(): AudioNode {
    return this.globalGain;
  }
  get muted() {
    return this.globalGain.gain.value === 0;
  }
  set muted(mute: boolean) {
    this.globalGain.gain.value = mute ? 0 : 1;
  }

  get sampleRate() {
    return this.context.sampleRate;
  }
  private _damped: boolean;
  private context: AudioContext;
  private dampedFilter?: BiquadFilterNode;
  private dampedTimeout?: number;

  private globalGain: GainNode;

  private processors: Record<string, ProcessorWorkletNode>;

  constructor() {
    this.context = new AudioContext();
    this.globalGain = new GainNode(this.context, { gain: 1 });
    this.globalGain.connect(this.context.destination);
    this.processors = {};
    this._damped = false;
  }

  public addConnection(
    sourceNodeID: string,
    targetNodeID: string,
    sourceName: string,
    targetName: string,
    sourceConfig: WISLAudioProcessorConfig,
    targetConfig: WISLAudioProcessorConfig,
  ) {
    return this.handleConnection(
      sourceNodeID,
      targetNodeID,
      sourceName,
      targetName,
      sourceConfig,
      targetConfig,
      "add",
    );
  }

  public addProcessor(id: string, config: WISLAudioProcessorConfig) {
    if (id in this.processors) {
      console.warn(`Processor for id '${id}' already exists`);
      return this.processors[id];
    }

    try {
      const processor = new ProcessorWorkletNode(this.context, config);
      this.processors[id] = processor;
      return processor;
    } catch (e) {
      console.error(`Failed to add processor for '${id}': ${e}`);
    }
  }

  public deleteConnection(
    sourceNodeID: string,
    targetNodeID: string,
    sourceName: string,
    targetName: string,
    sourceConfig: WISLAudioProcessorConfig,
    targetConfig: WISLAudioProcessorConfig,
  ) {
    return this.handleConnection(
      sourceNodeID,
      targetNodeID,
      sourceName,
      targetName,
      sourceConfig,
      targetConfig,
      "delete",
    );
  }

  public deleteProcessor(id: string) {
    if (id in this.processors) {
      this.processors[id].disconnect();
      delete this.processors[id];
    }
  }

  /**
   * Register the audio processor module
   * @param url The path to the module registered via registerWISLProcessor
   *
   * Each processor module should only be registered once
   */
  public async registerNodeProcessor(url: string) {
    try {
      await this.context.audioWorklet.addModule(url);
    } catch (e) {
      console.error(`Failed to register processor '${url}': ${e}`);
    }
  }

  public resumeContext() {
    if (this.context.state !== "running") {
      this.context.resume();
    }
  }

  private handleConnection(
    sourceNodeID: string,
    targetNodeID: string,
    sourceName: string,
    targetName: string,
    sourceConfig: WISLAudioProcessorConfig,
    targetConfig: WISLAudioProcessorConfig,
    operation: "add" | "delete",
  ) {
    if (!(sourceNodeID in this.processors) || !(targetNodeID in this.processors)) {
      console.error(`Failed to ${operation} connection: source () and target ()`);
      return false;
    }

    const sourceIndex = sourceConfig.outputs[sourceName]?.index;
    const targetIndex = targetConfig.inputs[targetName]?.index;

    if (sourceIndex == null || targetIndex == null) {
      console.error(
        `Failed to ${operation} connection: could not convert source and target names (${sourceName}, ${targetName}) to indexes (${sourceIndex}, ${targetIndex})`,
      );
      return false;
    }

    try {
      if (operation === "add") {
        this.processors[sourceNodeID].connect(
          this.processors[targetNodeID],
          sourceIndex,
          targetIndex,
        );
      } else {
        this.processors[sourceNodeID].disconnect(
          this.processors[targetNodeID],
          sourceIndex,
          targetIndex,
        );
      }
    } catch (e) {
      console.error(`Failed to ${operation} connection: connect call failed ${e}`);
      return false;
    }

    return true;
  }
}

export const audioManager = new AudioManager();
