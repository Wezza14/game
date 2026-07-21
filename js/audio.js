'use strict';
/* ============================================================
   audio.js — fully procedural WebAudio: engine, wind, warnings,
   impacts, chimes. No audio files. Global `AUDIO`.
   ============================================================ */
const AUDIO = {};

(function () {
  let ctx = null, master = null;
  let engOsc = null, engOsc2 = null, engGain = null, engFilter = null;
  let jetNoise = null, jetGain = null, jetFilter = null;
  let windNoise = null, windGain = null, windFilter = null;
  let stallOsc = null, stallGain = null;
  let started = false;
  AUDIO.enabled = true;

  function noiseBuffer(seconds) {
    const sr = ctx.sampleRate;
    const buf = ctx.createBuffer(1, sr * seconds, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  AUDIO.init = function () {
    if (started) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { AUDIO.enabled = false; return; }
    started = true;

    master = ctx.createGain();
    master.gain.value = AUDIO.enabled ? 0.8 : 0;
    master.connect(ctx.destination);

    /* engine: saw + detuned square through lowpass */
    engOsc = ctx.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 55;
    engOsc2 = ctx.createOscillator(); engOsc2.type = 'square'; engOsc2.frequency.value = 27;
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 380; engFilter.Q.value = 2;
    engGain = ctx.createGain(); engGain.gain.value = 0;
    engOsc.connect(engFilter); engOsc2.connect(engFilter);
    engFilter.connect(engGain); engGain.connect(master);
    engOsc.start(); engOsc2.start();

    /* jet: filtered noise + whine */
    jetNoise = ctx.createBufferSource();
    jetNoise.buffer = noiseBuffer(2); jetNoise.loop = true;
    jetFilter = ctx.createBiquadFilter(); jetFilter.type = 'bandpass'; jetFilter.frequency.value = 900; jetFilter.Q.value = 0.7;
    jetGain = ctx.createGain(); jetGain.gain.value = 0;
    jetNoise.connect(jetFilter); jetFilter.connect(jetGain); jetGain.connect(master);
    jetNoise.start();

    /* wind: lowpassed noise */
    windNoise = ctx.createBufferSource();
    windNoise.buffer = noiseBuffer(3); windNoise.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 500;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windNoise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windNoise.start();

    /* stall horn */
    stallOsc = ctx.createOscillator(); stallOsc.type = 'square'; stallOsc.frequency.value = 620;
    stallGain = ctx.createGain(); stallGain.gain.value = 0;
    stallOsc.connect(stallGain); stallGain.connect(master);
    stallOsc.start();
  };

  AUDIO.resume = function () { if (ctx && ctx.state === 'suspended') ctx.resume(); };

  AUDIO.setEnabled = function (on) {
    AUDIO.enabled = on;
    if (master) master.gain.value = on ? 0.8 : 0;
  };

  /* per-frame update from the sim */
  AUDIO.update = function (dt, state, jet) {
    if (!started || !AUDIO.enabled) return;
    const rpm = state.rpm, spd = state.speed;

    if (jet) {
      engGain.gain.value = 0;
      jetGain.gain.value = 0.05 + rpm * 0.32;
      jetFilter.frequency.value = 500 + rpm * 2400;
      // whine via engine osc reused
      engOsc.frequency.value = 320 + rpm * 900;
      engFilter.frequency.value = 2200;
      engGain.gain.value = rpm * 0.035;
    } else {
      const f = 34 + rpm * 92;
      engOsc.frequency.value = f;
      engOsc2.frequency.value = f * 0.5;
      engFilter.frequency.value = 220 + rpm * 900;
      engGain.gain.value = 0.05 + rpm * 0.24;
      jetGain.gain.value = 0;
    }

    const w = U.clamp((spd - 20) / 200, 0, 1);
    windGain.gain.value = w * w * 0.7 + state.stallWarn * 0;
    windFilter.frequency.value = 300 + w * 2600;

    // stall horn beeps
    if (state.stallWarn) {
      const t = performance.now() / 1000;
      stallGain.gain.value = (Math.sin(t * 22) > 0) ? 0.12 : 0;
    } else if (state.overspeed) {
      stallOsc.frequency.value = 900;
      const t = performance.now() / 1000;
      stallGain.gain.value = (Math.sin(t * 40) > 0) ? 0.09 : 0;
    } else {
      stallGain.gain.value = 0;
      stallOsc.frequency.value = 620;
    }
  };

  /* ---------- one-shots ---------- */
  function blip(freq, dur, type, vol, slideTo) {
    if (!started || !AUDIO.enabled) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(ctx.currentTime + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!started || !AUDIO.enabled) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(Math.min(dur + 0.1, 2));
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + dur + 0.05);
  }

  AUDIO.click = () => blip(880, 0.06, 'sine', 0.12);
  AUDIO.ring = () => { blip(660, 0.14, 'sine', 0.25); blip(990, 0.24, 'sine', 0.2); };
  AUDIO.balloonPop = () => { noiseBurst(0.12, 0.5, 2500); blip(300, 0.1, 'square', 0.15, 80); };
  AUDIO.gearMove = () => noiseBurst(0.8, 0.12, 300);
  AUDIO.flapMove = () => noiseBurst(0.5, 0.08, 250);
  AUDIO.touchdown = desc => noiseBurst(0.25, U.clamp(desc / 8, 0.1, 0.6), 600);
  AUDIO.crash = () => { noiseBurst(1.6, 0.9, 400); blip(90, 1.2, 'sawtooth', 0.4, 30); };
  AUDIO.splash = () => noiseBurst(1.2, 0.6, 900);
  AUDIO.thunder = () => noiseBurst(2.2, 0.5, 180);
  AUDIO.win = () => { blip(523, 0.16, 'sine', 0.25); setTimeout(() => blip(659, 0.16, 'sine', 0.25), 140); setTimeout(() => blip(784, 0.3, 'sine', 0.3), 280); };
  AUDIO.fail = () => { blip(330, 0.3, 'sawtooth', 0.2, 150); };
  AUDIO.countdown = () => blip(440, 0.12, 'square', 0.18);
  AUDIO.countGo = () => blip(880, 0.35, 'square', 0.22);
})();
