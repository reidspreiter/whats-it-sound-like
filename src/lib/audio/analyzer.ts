// Internally allocate and manage arrays to reduce caller overhead
interface AnalyzerArrays {
  floatFrequencyDataArray?: Float32Array<ArrayBuffer>;
  floatTimeDomainDataArray?: Float32Array<ArrayBuffer>;
  smoothedFloatFrequencyDataArray?: Float32Array<ArrayBuffer>;
}

export class WISLAnalyzerNode extends AnalyserNode {
  private arrays: AnalyzerArrays = {};

  getFloatFrequencyData(): Float32Array<ArrayBuffer>;
  getFloatFrequencyData(array: Float32Array<ArrayBuffer>): void;
  getFloatFrequencyData(array?: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> | void {
    const _array = array ?? this.getArray("floatFrequencyDataArray", this.frequencyBinCount);
    super.getFloatFrequencyData(_array);
    if (array === undefined) {
      return _array;
    }
  }

  getFloatTimeDomainData(): Float32Array<ArrayBuffer>;
  getFloatTimeDomainData(array: Float32Array<ArrayBuffer>): void;
  getFloatTimeDomainData(array?: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> | void {
    const _array = array ?? this.getArray("floatTimeDomainDataArray", this.fftSize);

    super.getFloatTimeDomainData(_array);
    if (array === undefined) {
      return _array;
    }
  }

  /**
   * Get the root mean square. Average level of a changing signal over time
   */
  getRMS() {
    const data = this.getFloatTimeDomainData();

    let sumOfSquares = 0;
    for (let i = 0; i < data.length; i++) {
      sumOfSquares += data[i] * data[i];
    }

    return Math.sqrt(sumOfSquares / data.length);
  }

  /**
   * A smoothed logarithmic reallocation of frequency buckets that is a much better representation
   * than the default getFloatFrequencyData()
   */
  getSmoothedFloatFrequencyData() {
    const freqs = this.getFloatFrequencyData();
    const logData = this.getArray("smoothedFloatFrequencyDataArray", freqs.length);
    const length = logData.length;
    const maxLog = Math.log(length);
    const step = maxLog / length;

    // Reallocate frequencies into log buckets
    for (let i = 0; i < length; i++) {
      logData[i] = freqs[Math.floor(Math.exp(step * i))];
    }

    const cutoffPoint = Math.floor(length / 4) * 3;
    const smooth = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;

    let groupStart = 0;

    for (let i = 1; i < cutoffPoint; i++) {
      const startVal = logData[groupStart];
      const currentVal = logData[i];

      if (currentVal !== startVal) {
        // If startVal === 0, data[groupStart...i-1] is already 0. Do nothing
        if (startVal !== 0) {
          const groupLength = i - groupStart;
          const step = 1 / groupLength;
          const difference = currentVal - startVal;

          // Start at j = 1 because data[groupStart] is already equal to startVal
          for (let j = 1; j < groupLength; j++) {
            logData[groupStart + j] = startVal + difference * smooth(step * j);
          }
        }
        groupStart = i;
      }
    }

    return logData;
  }

  private getArray(k: keyof AnalyzerArrays, length: number): Float32Array<ArrayBuffer> {
    if (k in this.arrays) {
      const a = this.arrays[k];
      if (a !== undefined && a.length === length) {
        return a;
      }
    }

    const a = new Float32Array(length);
    this.arrays[k] = a;
    return a;
  }
}
