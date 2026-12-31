export function createSound() {
  let ctx, master, room, noise, footsteps, dripTimer, suspendTimer;
  let enabled = false, paused = false, foot = 1;
  const lastStep = {}, transients = new Set();
  const active = () => ctx && enabled && !paused;
  const random = (low, high) => low + Math.random() * (high - low);

  function init() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    room = ctx.createGain();
    room.connect(master);
    fetch(new URL('./footsteps.mp3', import.meta.url))
      .then(response => response.arrayBuffer())
      .then(bytes => ctx.decodeAudioData(bytes))
      .then(buffer => { footsteps = buffer; })
      .catch(() => {}); // Use synthesized impacts until the recording is available.
    // Two early reflections off the stone walls, shared by all impacts.
    for (const [delay, pan] of [[.073, -.65], [.139, .6]]) {
      const echo = ctx.createDelay();
      echo.delayTime.value = delay;
      const level = ctx.createGain();
      level.gain.value = .18;
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      room.connect(echo).connect(level).connect(side).connect(master);
    }

    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1);
    for (const [hz, rate, volume, pan] of [[185, .09, .24, -.55], [520, .055, .068, .65]]) {
      const [source, filter] = air(hz, 1.3);
      source.loop = true;
      source.playbackRate.value = 1 + pan * .2;
      const gust = ctx.createOscillator(), depth = ctx.createGain();
      gust.frequency.value = rate;
      depth.gain.value = hz * .44;
      gust.connect(depth).connect(filter.frequency);
      const gain = ctx.createGain(), side = ctx.createStereoPanner();
      gain.gain.value = volume;
      side.pan.value = pan;
      filter.connect(gain).connect(side).connect(master);
      source.start();
      gust.start();
    }
  }

  function air(hz, q) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    source.connect(filter);
    return [source, filter];
  }

  function track(source) {
    transients.add(source);
    source.onended = () => transients.delete(source);
  }

  // Filtered noise for rough surfaces, brief resonances for drops and metal.
  function hit(time, hz, endHz, level, seconds, pan, q = 0, attack = .004) {
    const [source, node] = q ? air(hz, q) : [ctx.createOscillator()];
    const pitch = (node || source).frequency;
    pitch.setValueAtTime(hz, time);
    pitch.exponentialRampToValueAtTime(endHz, time + seconds);
    const gain = ctx.createGain(), side = ctx.createStereoPanner();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, time + seconds);
    side.pan.value = pan;
    (node || source).connect(gain).connect(side).connect(room);
    if (q) source.start(time, random(0, 2));
    else source.start(time);
    source.stop(time + seconds);
    track(source);
  }

  function boot(time, surface, pan, rate, level) {
    if (!footsteps) {
      hit(time, surface === 'wood' ? 310 : 195, 78, level * 1.7, .23, pan, .85);
      if (surface === 'water') hit(time + .014, 940, 3800, level, .4, pan, 1.1, .03);
      else hit(time + .035, random(990, 1580), 580, level * .45, .23, pan, .9);
      return;
    }
    // Six half-second slots per surface. Skip the most recent take, even on landings.
    const base = { stone: 0, wood: 6, water: 12 }[surface];
    const last = lastStep[surface];
    const take = last === undefined ? Math.floor(random(0, 6)) : (last + Math.floor(random(1, 6))) % 6;
    lastStep[surface] = take;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = footsteps;
    source.playbackRate.value = rate * random(.965, 1.035);
    gain.gain.value = level * random(.92, 1.06);
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(room);
    source.start(time, (base + take) * .5, .48);
    track(source);
  }

  function drip() {
    if (!active()) return;
    const hz = random(490, 880), pan = random(-.95, .95);
    hit(ctx.currentTime, hz, hz * 2, .027, .095, pan);
    hit(ctx.currentTime, 2800, 900, .052, .16, pan, 1.4);
    dripTimer = setTimeout(drip, random(1700, 6600));
  }

  function sync() {
    clearTimeout(dripTimer);
    clearTimeout(suspendTimer);
    if (!ctx) return;
    master.gain.setTargetAtTime(active() ? .76 : 0, ctx.currentTime, active() ? .12 : .014);
    if (active()) {
      ctx.resume().catch(() => {});
      dripTimer = setTimeout(drip, random(800, 3200));
    } else {
      // A suspended context must not replay an old bell or landing when resumed.
      for (const source of transients) source.stop(ctx.currentTime + .08);
      suspendTimer = setTimeout(() => ctx.suspend().catch(() => {}), 200);
    }
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (enabled && !ctx && globalThis.AudioContext) {
        try { init(); } catch {
          ctx?.close().catch(() => {});
          ctx = null;
        }
      }
      sync();
    },
    setPaused(value) {
      paused = value;
      sync();
    },
    step(surface, running = false) {
      if (!active()) return;
      const t = ctx.currentTime, pan = (foot *= -1) * .14;
      boot(t, surface, pan, running ? 1.04 : .96, running ? .59 : .45);
      if (running) hit(t + .014, 155, 63, .46, .19, pan, .86);
    },
    land(surface, running = false) {
      if (!active()) return;
      const t = ctx.currentTime, pan = foot * .12;
      boot(t, surface, pan, .87, running ? .73 : .65);
      boot(t + random(.032, .067), surface, -pan, .91, .43);
      hit(t + .012, 148, 54, .94, .34, 0, .9);
    },
    bell(id) {
      if (!active()) return;
      const t = ctx.currentTime, hz = { moon: 253, star: 329, sun: 199 }[id];
      hit(t, 1860, 450, .49, .12, 0, 1.3);
      // A single clapper strike excites the bronze shell's inharmonic partials.
      for (const [ratio, level, decay] of [[.5,.05,3.5], [1,.095,3], [1.19,.055,2.3],
        [1.51,.035,1.9], [2.01,.065,1.7], [2.69,.036,1.3], [4.17,.024,.72]]) {
        hit(t, hz * ratio, hz * ratio, level, decay, 0, 0, .008);
      }
    },
    collect() {
      if (!active()) return;
      const t = ctx.currentTime;
      hit(t, 2600, 480, .23, .1, .1, 1);
      for (const hz of [1031, 1943, 3281, 4954]) {
        hit(t, hz, hz * .998, 68 / hz, 810 / hz, .14);
      }
    },
    alert(intercept) {
      if (!active()) return;
      const t = ctx.currentTime;
      hit(t, 173, 64, .58, .52, 0, 1.5);
      hit(t, 1520, 960, .047, .73, 0);
      if (intercept) hit(t+.15, 370, 2480, .36, 1.38, 0, 2, .96);
    },
    banish() {
      if (!active()) return;
      const t = ctx.currentTime;
      hit(t, 90, 1330, .91, .63, -.24, .91, .31);
      hit(t+.29, 2190, 218, .75, 1.69, .21, .7);
      hit(t+.28, 155, 48, .33, 1.87, 0);
      for (const f of [804,1283,2517]) hit(t+.34, f, f*1.02, .037, 2.8, 0, 0, .095);
    },
    unlock() {
      if (!active()) return;
      const t = ctx.currentTime;
      hit(t, 820, 160, .64, .22, -.24, 1.6);
      hit(t + .15, 220, 70, 1.1, .5, .22, 1);
      hit(t + .27, 132, 57, 1.16, 1.98, 0, 1.3, .31);
      hit(t + .38, 415, 128, .35, 1.57, -.36, 8, .24);
      hit(t + 1.45, 154, 65, .88, .55, .3, .9);
    }
  };
}
