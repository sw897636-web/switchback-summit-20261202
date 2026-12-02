// Sound, synthesized live with WebAudio: an engine hum that follows the
// speed, a skid hiss for drifting, countdown beeps and a finish arpeggio.
// No audio files, no network. Silent until the first user gesture.
export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engine.connect(engineGain).connect(context.destination);
      engine.start();
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skid = context.createBufferSource();
      skid.buffer = buffer;
      skid.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skid.connect(filter).connect(skidGain).connect(context.destination);
      skid.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function beep(frequency, duration, delay = 0, volume = 0.18) {
    if (!context || muted) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  return {
    /** Call from any user gesture; browsers need one before sound plays. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
    },
    /** Engine pitch follows speed; skid hisses while drifting or off-road. */
    update(speedRatio, drifting, offroad, racing) {
      if (!context || muted) return;
      const target = racing ? 0.05 + speedRatio * 0.09 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engine.frequency.setTargetAtTime(55 + speedRatio * 190, context.currentTime, 0.08);
      const skidTarget = drifting || offroad ? 0.05 : 0;
      skidGain.gain.setTargetAtTime(skidTarget, context.currentTime, 0.06);
    },
    countBeep(final) {
      beep(final ? 880 : 440, 0.16);
    },
    lapBeep() {
      beep(660, 0.1);
      beep(880, 0.14, 0.1);
    },
    finish() {
      [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.22, i * 0.13, 0.2));
    },
    toggleMute() {
      muted = !muted;
      if (context) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
  };
}
