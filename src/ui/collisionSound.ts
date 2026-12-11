/** Length of one thud, in seconds. */
export const THUD_LENGTH = 0.3;
const NOISE_VOLUME = 0.5;
const BODY_VOLUME = 0.75;
const NOISE_CUTOFF = 750;

type AudioFactory = () => AudioContext | null;

const defaultFactory: AudioFactory = () =>
  typeof AudioContext === 'undefined' ? null : new AudioContext();

/** A short burst of fading noise: the crunch of the bumper. */
function createCrunch(context: BaseAudioContext): AudioBuffer {
  const length = Math.round(context.sampleRate * THUD_LENGTH);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++)
    data[i] = (Math.random() * 2 - 1) * Math.exp((-14 * i) / length);
  return buffer;
}

/**
 * A soft bump, synthesised so the game ships no audio files: filtered noise for
 * the crunch over a falling low tone for the body. Nothing runs between hits.
 */
export class CollisionSound {
  private context: AudioContext | null = null;
  private crunch: AudioBuffer | null = null;
  private heard = 0;

  constructor(private readonly factory: AudioFactory = defaultFactory) {}

  /** Call once per frame with the collision count of the current attempt. */
  update(collisions: number, audible: boolean): void {
    if (collisions > this.heard && audible) this.play();
    this.heard = collisions;
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
    this.crunch = null;
  }

  private play(): void {
    if (!this.context) {
      try {
        this.context = this.factory();
      } catch {
        this.context = null;
      }
      if (!this.context) return;
      this.crunch = createCrunch(this.context);
    }
    const audio = this.context;
    if (audio.state === 'suspended') void audio.resume();
    const now = audio.currentTime;

    const noise = audio.createBufferSource();
    noise.buffer = this.crunch;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = NOISE_CUTOFF;
    const noiseGain = audio.createGain();
    noiseGain.gain.value = NOISE_VOLUME;
    noise.connect(filter).connect(noiseGain).connect(audio.destination);
    noise.start(now);

    const body = audio.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(105, now);
    body.frequency.exponentialRampToValueAtTime(42, now + THUD_LENGTH);
    const bodyGain = audio.createGain();
    bodyGain.gain.setValueAtTime(BODY_VOLUME, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + THUD_LENGTH);
    body.connect(bodyGain).connect(audio.destination);
    body.start(now);
    body.stop(now + THUD_LENGTH);
  }
}
