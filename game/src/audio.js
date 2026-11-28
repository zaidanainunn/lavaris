// Every sound is a few oscillators made in code. No audio files, no samples, no library.
// Each cue is a short gain envelope on one or two oscillators, scheduled on the audio clock so
// a multi-note sting stays in time even when the frame rate dips.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ac() {
    if (ctx) return ctx;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
    return ctx;
  }

  function tone({ freq = 220, to = 0, dur = 0.12, type = 'square', gain = 0.06, delay = 0 }) {
    const a = ac();
    if (!a || muted) return;
    if (a.state === 'suspended') a.resume();
    const t0 = a.currentTime + delay;
    const osc = a.createOscillator();
    const env = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() {
      const a = ac();
      if (a && a.state === 'suspended') a.resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    play(kind) {
      if (kind === 'break') {
        tone({ freq: 190, to: 90, dur: 0.1, type: 'square', gain: 0.05 });
        tone({ freq: 70, to: 45, dur: 0.16, type: 'triangle', gain: 0.05 });
      } else if (kind === 'place') {
        tone({ freq: 260, to: 420, dur: 0.09, type: 'square', gain: 0.045 });
        tone({ freq: 520, dur: 0.05, type: 'triangle', gain: 0.03, delay: 0.05 });
      } else if (kind === 'milestone') {
        [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.14, type: 'triangle', gain: 0.06, delay: i * 0.07 }));
      } else if (kind === 'freeze') {
        tone({ freq: 880, to: 320, dur: 0.35, type: 'sine', gain: 0.07 });
        tone({ freq: 1320, to: 660, dur: 0.25, type: 'triangle', gain: 0.03, delay: 0.05 });
      } else if (kind === 'warning') {
        tone({ freq: 420, to: 300, dur: 0.11, type: 'sawtooth', gain: 0.035 });
      } else if (kind === 'shrine') {
        [392, 523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'sine', gain: 0.07, delay: i * 0.1 }));
      } else if (kind === 'death') {
        tone({ freq: 220, to: 40, dur: 0.9, type: 'sawtooth', gain: 0.08 });
        tone({ freq: 110, to: 28, dur: 1.1, type: 'square', gain: 0.05, delay: 0.05 });
      } else if (kind === 'start') {
        [330, 494, 660].forEach((f, i) => tone({ freq: f, dur: 0.12, type: 'triangle', gain: 0.05, delay: i * 0.06 }));
      }
    },
  };
}
