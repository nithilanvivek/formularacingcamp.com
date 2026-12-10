(() => {
  'use strict';
  const Audio = window.AudioContext || window.webkitAudioContext;
  let enabled = true, context = null, voices = [], engine = null, lastUpdate = 0;
  function ready() {
    if (!enabled || !Audio) return false;
    try {
      if (!context) context = new Audio();
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    } catch { return false; }
  }
  function tone(frequency, delay, length, volume = .045) {
    if (!ready()) return;
    const oscillator = context.createOscillator(), gain = context.createGain(), at = context.currentTime + delay;
    oscillator.type = 'sine'; oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume, at + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(at); oscillator.stop(at + length + .02);
    const voice = { oscillator, gain }; voices.push(voice);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); voices = voices.filter(item => item !== voice); };
  }
  function stop() {
    if (context) for (const voice of voices) {
      try { voice.gain.gain.cancelScheduledValues(context.currentTime); voice.gain.gain.setTargetAtTime(.0001, context.currentTime, .015); voice.oscillator.stop(context.currentTime + .06); } catch {}
    }
    engine = null;
  }
  function start() {
    stop();
    if (!ready()) return;
    try {
      const gain = context.createGain(), filter = context.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 1000; filter.Q.value = .7;
      gain.gain.setValueAtTime(0, context.currentTime); gain.gain.linearRampToValueAtTime(.026, context.currentTime + .25);
      filter.connect(gain); gain.connect(context.destination);
      const oscillators = [1, 1.012].map(multiplier => {
        const oscillator = context.createOscillator(); oscillator.type = 'sawtooth'; oscillator.frequency.value = 75 * multiplier;
        oscillator.connect(filter); oscillator.start();
        voices.push({ oscillator, gain });
        oscillator.onended = () => { oscillator.disconnect(); voices = voices.filter(voice => voice.oscillator !== oscillator); if (oscillators.every(item => !voices.some(voice => voice.oscillator === item))) { filter.disconnect(); gain.disconnect(); } };
        return oscillator;
      });
      engine = { oscillators, filter }; lastUpdate = -1;
      tone(880, 0, .12); tone(1320, .16, .16);
    } catch { stop(); }
  }
  function update(progress) {
    if (!engine || !context || context.currentTime - lastUpdate < .05) return;
    lastUpdate = context.currentTime;
    const gear = Math.min(4.99, progress * 5), rpm = 75 + (gear % 1) * 58;
    engine.oscillators.forEach((oscillator, i) => oscillator.frequency.setTargetAtTime(rpm * (i ? 1.012 : 1), context.currentTime, .045));
    engine.filter.frequency.setTargetAtTime(900 + progress * 600, context.currentTime, .08);
  }
  function finish(celebrate) {
    stop();
    if (celebrate) { tone(660, 0, .18); tone(880, .14, .18); tone(1320, .28, .35); }
    else { tone(660, 0, .16); tone(440, .15, .2); }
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
