(() => {
  'use strict';
  const Audio = window.AudioContext || window.webkitAudioContext;
  let enabled = true, context = null, output = null, noise = null, voices = [], engine = null, lastUpdate = 0;
  function ready() {
    if (!enabled || !Audio) return false;
    try {
      if (!context) {
        context = new Audio();
        // A fuller mix with compression to tame overlapping launch/finish peaks.
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -14; compressor.knee.value = 10; compressor.ratio.value = 4;
        compressor.attack.value = .004; compressor.release.value = .18;
        const master = context.createGain(); master.gain.value = 1.35;
        compressor.connect(master); master.connect(context.destination); output = compressor;
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    } catch { return false; }
  }
  function track(source, gain, cleanup = () => {}) {
    const voice = { source, gain }; voices.push(voice);
    source.onended = () => { source.disconnect(); gain.disconnect(); voices = voices.filter(item => item !== voice); cleanup(); };
  }
  function tone(frequency, delay, length, volume = .13, type = 'triangle', endFrequency = frequency) {
    if (!ready()) return;
    const oscillator = context.createOscillator(), gain = context.createGain(), at = context.currentTime + delay;
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, at + length);
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume, at + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain); gain.connect(output);
    track(oscillator, gain); oscillator.start(at); oscillator.stop(at + length + .02);
  }
  function whoosh(delay, length, volume) {
    if (!ready()) return;
    if (!noise) {
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain(), at = context.currentTime + delay;
    source.buffer = noise; filter.type = 'bandpass'; filter.Q.value = .65;
    filter.frequency.setValueAtTime(700, at); filter.frequency.exponentialRampToValueAtTime(3400, at + length);
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume, at + length * .22);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(filter); filter.connect(gain); gain.connect(output);
    track(source, gain, () => filter.disconnect()); source.start(at); source.stop(at + length + .02);
  }
  function stop() {
    if (context) for (const voice of voices) {
      try { voice.gain.gain.cancelScheduledValues(context.currentTime); voice.gain.gain.setTargetAtTime(.0001, context.currentTime, .015); voice.source.stop(context.currentTime + .06); } catch {}
    }
    engine = null;
  }
  function start() {
    stop();
    if (!ready()) return;
    try {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 1400; filter.Q.value = .8; filter.connect(output);
      let remaining = 4;
      // Detuned exhaust, a higher harmonic for small speakers, and a low rumble.
      const layers = [[1,.10,'sawtooth'], [1.014,.075,'sawtooth'], [2.003,.035,'triangle'], [.5,.045,'sine']];
      const parts = layers.map(([multiplier, volume, type]) => {
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.type = type; oscillator.frequency.value = 90 * multiplier;
        gain.gain.setValueAtTime(0, context.currentTime); gain.gain.linearRampToValueAtTime(volume, context.currentTime + .18);
        oscillator.connect(gain); gain.connect(filter);
        track(oscillator, gain, () => { if (--remaining === 0) filter.disconnect(); }); oscillator.start();
        return { oscillator, gain, multiplier, volume };
      });
      engine = { parts, filter }; lastUpdate = -1;
      tone(125, 0, .4, .22, 'sine', 42);
      tone(880, 0, .15, .15); tone(1320, .17, .25, .18);
      whoosh(.02, .38, .16);
    } catch { stop(); }
  }
  function update(progress) {
    if (!engine || !context || context.currentTime - lastUpdate < .05) return;
    lastUpdate = context.currentTime;
    const p = Math.max(0, Math.min(1, progress)), gear = Math.min(4.99, p * 5);
    const rpm = 90 + (gear % 1) * 105 + p * 25, chase = Math.max(0, (p - .65) / .35);
    for (const part of engine.parts) {
      part.oscillator.frequency.setTargetAtTime(rpm * part.multiplier, context.currentTime, .045);
      part.gain.gain.setTargetAtTime(part.volume * (1 + chase * .3), context.currentTime, .12);
    }
    engine.filter.frequency.setTargetAtTime(1400 + p * 1400, context.currentTime, .08);
  }
  function finish(celebrate) {
    stop();
    whoosh(0, .45, .2); tone(180, 0, .42, .2, 'sine', 48);
    if (celebrate) {
      tone(523.25, .04, .22, .16); tone(659.25, .21, .22, .16); tone(783.99, .38, .25, .16);
      for (const frequency of [523.25,659.25,783.99,1046.5]) tone(frequency, .58, .7, .09);
    } else {
      tone(784, .04, .2, .17); tone(523.25, .24, .38, .17);
    }
  }
  window.CampRaceSound = {
    start, update, finish, stop,
    setEnabled(value) { enabled = value; if (!enabled) stop(); },
    get enabled() { return enabled; },
    get supported() { return Boolean(Audio); },
    get running() { return Boolean(engine); }
  };
  addEventListener('pagehide', stop);
})();
