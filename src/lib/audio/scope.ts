import {
  initializeWISLScopeArrays,
  type WISLScopeArrayBuffers,
  type WISLScopeArrays,
} from "./shared";

export class WISLScope {
  private arrays: WISLScopeArrays;
  /** Internal array to prevent allocating a new array for each readNew() call */
  private newData: Float32Array<ArrayBuffer>;

  private readPointer = 0;

  constructor(buffers: WISLScopeArrayBuffers) {
    this.arrays = initializeWISLScopeArrays(buffers);
    this.newData = new Float32Array(this.arrays.waveform.length);
  }

  /**
   * Get data populated in the scope since the last read.
   * This method returns a reference, so calling again will overwrite the
   * previously returned data.
   */
  readNew() {
    if (this.arrays.active[0] === 1) {
      const writePointer = this.arrays.writePointer[0];
      const isDataWrapped = writePointer < this.readPointer;
      const newDataLength =
        writePointer >= this.readPointer
          ? writePointer - this.readPointer
          : this.arrays.waveform.length - this.readPointer + writePointer;

      const firstHalf = this.arrays.waveform.subarray(
        this.readPointer,
        isDataWrapped ? this.arrays.waveform.length : writePointer,
      );
      this.newData.set(firstHalf);

      if (isDataWrapped) {
        const secondHalf = this.arrays.waveform.subarray(0, writePointer);
        this.newData.set(secondHalf, firstHalf.length);
      }

      this.readPointer = writePointer;
      return this.newData.subarray(0, newDataLength);
    } else {
      return this.newData.subarray(0, 0);
    }
  }

  /**
   * Tell the processor to start populating data in the scope
   */
  start() {
    this.arrays.active[0] = 1;
  }

  /**
   * Tell the processor to stop populating data in the scope
   */
  stop() {
    this.arrays.active[0] = 0;
  }
}
