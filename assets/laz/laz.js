// Invitation page: film + beat-synced loop, sound, dance floor, fever countdown.
const $ = id => document.getElementById(id);
const FILM_END = 11, LOOP_END = 15; // seconds in laz.m4a; same timeline as the film (film/scene.py)
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const tall = matchMedia('(max-aspect-ratio: 3/4)');

// ---------- film ----------
const stage = $('film'), film = $('v-film'), loop = $('v-loop'), again = $('ujra'), soundBtn = $('hang');

const show = v => [film, loop].forEach(x => x.classList.toggle('on', x === v));
const loadSources = () => {
  const cut = tall.matches ? 'Tall' : 'Wide';
  film.src = stage.dataset[`film${cut}`];
  loop.src = stage.dataset[`loop${cut}`];
};

// No autoplay (reduced motion, low-power mode, data saver): show a still and let the visitor start it.
const rest = () => { show(null); stage.classList.add('still'); again.textContent = 'Indítsd el a filmet'; again.hidden = false; };

const playFilm = async () => {
  loop.pause();
  film.currentTime = 0;
  try { await film.play(); } catch (e) { if (e.name !== 'AbortError') rest(); return; }
  stage.classList.remove('still');
  again.hidden = true;
  show(film);
  syncSound();
};

film.addEventListener('ended', async () => {
  again.textContent = 'Húzzunk még kettőt';
  again.hidden = false;
  loop.currentTime = 0;
  try { await loop.play(); } catch { return; } // the film's last frame stays on screen
  show(loop);
  syncSound();
});
film.addEventListener('error', rest);
again.addEventListener('click', playFilm);
tall.addEventListener('change', () => { loadSources(); calm.matches ? rest() : playFilm(); });

// ---------- sound: one buffer, started at the picture's position, loops sample-exact ----------
let ctx, buffer, source, on = false;

const stopSound = () => { source?.stop(); source = null; };
const syncSound = () => {
  stopSound();
  if (!on || !buffer) return;
  const at = loop.classList.contains('on') ? FILM_END + loop.currentTime : film.classList.contains('on') ? film.currentTime : FILM_END;
  source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: FILM_END, loopEnd: LOOP_END });
  source.connect(ctx.destination);
  source.start(0, at);
};
const setSound = state => {
  on = state;
  // iOS mutes Web Audio when the silent switch is on, unless the page declares itself as media playback.
  if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto';
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.textContent = on ? 'Hang ki' : 'Hangot rá';
};
soundBtn.hidden = !window.AudioContext;
soundBtn.addEventListener('click', async () => {
  if (on) { setSound(false); stopSound(); return; }
  setSound(true);
  try {
    ctx ??= new AudioContext();
    await ctx.resume();
    buffer ??= await fetch(stage.dataset.sound).then(r => { if (!r.ok) throw new Error(`sound: ${r.status}`); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b));
    syncSound();
  } catch (e) {
    console.error(e);
    setSound(false);
    soundBtn.textContent = 'Nincs hang, próbáld újra';
  }
});
document.addEventListener('visibilitychange', async () => {
  if (!ctx) return;
  if (document.hidden) await ctx.suspend();
  else { await ctx.resume(); syncSound(); }
});

// ---------- dance floor ----------
const floor = $('padlo'), lights = $('fenyek');
const COLOURS = ['--red', '--orange', '--amber', '--pink', '--wine', '--teal'];
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79]; // A minor pentatonic, fits the track

const layTiles = () => {
  const css = getComputedStyle(floor);
  const cols = css.gridTemplateColumns.split(' ').length, rows = css.gridTemplateRows.split(' ').length;
  if (lights.childElementCount === cols * rows) return;
  lights.replaceChildren(...Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols, y = Math.floor(i / cols), tile = document.createElement('i');
    const colour = COLOURS[(x * 7 + y * 5 + (x * y) % 4) % COLOURS.length];
    tile.style.cssText = `--c:var(${colour});--d:${-((x * 3 + y * 5 + (x * y) % 3) % 8) * .5}s`;
    tile.dataset.note = SCALE[(x + y * 2) % SCALE.length];
    return tile;
  }));
};
layTiles();
new ResizeObserver(layTiles).observe(floor);
new IntersectionObserver(([e]) => lights.classList.toggle('live', e.isIntersecting && !calm.matches)).observe(floor);

const ping = midi => {
  if (!on || !ctx) return;
  const osc = new OscillatorNode(ctx, { type: 'triangle', frequency: 440 * 2 ** ((midi - 69) / 12) });
  const gain = new GainNode(ctx, { gain: .22 });
  gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .4);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + .4);
};
let last;
const step = e => {
  const tile = document.elementFromPoint(e.clientX, e.clientY)?.closest('.lights i');
  if (tile === last) return;
  last = tile;
  if (!tile) return;
  tile.classList.add('hit');
  setTimeout(() => tile.classList.remove('hit'), 260);
  ping(Number(tile.dataset.note));
};
floor.addEventListener('pointermove', step);
floor.addEventListener('pointerdown', e => { last = null; step(e); });
floor.addEventListener('pointerleave', () => { last = null; });

// ---------- fever: 36.6 °C today, 40 °C on the night ----------
const meter = $('lazmero'), DAY = 864e5, RISE = 43; // days from 31 December to the party
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date());
const left = Math.round((Date.parse(meter.dataset.date) - Date.parse(today)) / DAY);
const heat = left < 0 ? 0 : 1 - Math.min(left, RISE) / RISE;
$('fok').textContent = `${(36.6 + 3.4 * heat).toFixed(1).replace('.', ',')} °C`;
$('napok').textContent = left > 1 ? `Emelkedik. ${left} nap múlva tetőzik a láz.`
  : left === 1 ? 'Holnap tetőzik a láz.'
  : left === 0 ? 'Ma este tetőzik a láz.'
  : 'Lement a láz. Köszi, hogy ott voltál!';
$('higany').style.transform = `scaleY(${.3 + .7 * heat})`;

// ---------- go ----------
loadSources();
calm.matches ? rest() : playFilm();
