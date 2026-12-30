export const FREQ_C4 = 261.6256;

/** Multiply a frequency by this constant to shift pitch by semitones in 12-tone equal temperament */
export const FREQ_SEMITONE = Math.pow(2, 1 / 12);

export const SEMITONES_PER_OCTAVE = 12;

/** The max value that audio is clipped to */
export const AUDIO_MAX = 1;

/** The min value that audio is clipped to */
export const AUDIO_MIN = -1;

/** 10 octaves can be expressed on the standard 1 to -1 scale, centered on FREQ_C4 */
export const SIGNAL_OCTAVE_RANGE = 10;
export const SIGNAL_PER_OCTAVE = (AUDIO_MAX - AUDIO_MIN) / SIGNAL_OCTAVE_RANGE;

export const SIGNAL_PER_SEMITONE = SIGNAL_PER_OCTAVE / SEMITONES_PER_OCTAVE;

/** Multiply a signal by this value to get the number of semitones from FREQ_C4 */
export const SIGNAL_TO_SEMITONE_MULTIPLIER = (SIGNAL_OCTAVE_RANGE / 2) * SEMITONES_PER_OCTAVE;

// For future developers:
// Already did investigation into an optimized exp2 implementation using Horner's method and bit shifting.
// Math.pow(2, x) is already heavily optimized so no tested implementation was faster than Math.pow.
