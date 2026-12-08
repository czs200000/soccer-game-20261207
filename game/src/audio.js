// All sound is synthesised with WebAudio at run time: no audio files ship
// with the game, so it plays offline with nothing to download. Every effect
// is a short oscillator or noise burst; the crowd cheer is filtered noise
// that swells after a goal.
let context = null;
let muted = false;

function ensureContext() {
  if (context === null) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** Unlock audio on the first user gesture; browsers block sound before one. */
export function unlockAudio() {
  ensureContext();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ frequency, endFrequency, duration, type, volume, when = 0 }) {
  if (muted) return;
  const audio = ensureContext();
  if (!audio) return;
  const start = audio.currentTime + when;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

function noise({ duration, volume, filterFrequency, when = 0 }) {
  if (muted) return;
  const audio = ensureContext();
  if (!audio) return;
  const start = audio.currentTime + when;
  const length = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFrequency;
  filter.Q.value = 0.6;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(start);
}

/** A soft boot for a pass: the ball leaving the foot. */
export function playKick(power = 1) {
  noise({ duration: 0.09, volume: 0.25 * power, filterFrequency: 320 });
  tone({ frequency: 190, endFrequency: 90, duration: 0.08, type: 'sine', volume: 0.16 * power });
}

/** A harder thump for a shot on goal. */
export function playShot() {
  noise({ duration: 0.14, volume: 0.4, filterFrequency: 240 });
  tone({ frequency: 150, endFrequency: 55, duration: 0.16, type: 'sine', volume: 0.3 });
}

/** The ball hitting a post: a bright metallic ping. */
export function playPost() {
  tone({ frequency: 1240, duration: 0.22, type: 'triangle', volume: 0.22 });
  tone({ frequency: 1860, duration: 0.16, type: 'sine', volume: 0.12 });
}

/** A two-blast referee whistle: kickoff and full time. */
export function playWhistle(blasts = 2) {
  for (let i = 0; i < blasts; i += 1) {
    tone({ frequency: 2350, duration: 0.28, type: 'square', volume: 0.07, when: i * 0.38 });
    tone({ frequency: 2480, duration: 0.28, type: 'square', volume: 0.05, when: i * 0.38 });
  }
}

/** The crowd rising after a goal: noise that swells, then settles. */
export function playCheer() {
  noise({ duration: 1.6, volume: 0.5, filterFrequency: 900 });
  noise({ duration: 1.1, volume: 0.3, filterFrequency: 1400, when: 0.15 });
}

/** A short groan when a shot is saved or goes wide. */
export function playGroan() {
  noise({ duration: 0.7, volume: 0.22, filterFrequency: 500 });
}
