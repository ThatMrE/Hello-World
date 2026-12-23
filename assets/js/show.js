/* HALF BAD — the show layer. No dependencies, no build step.

   Everything here is extra. Each page is complete without this file.
   Nothing makes a sound until the visitor presses the sound switch, and
   nothing hops, flies or sweeps under prefers-reduced-motion.

   These devices first ran on elliotroth.com. A band site is the right
   home for them, so they moved here. They play this site's own data: the
   tour is the drum machine, and the new record's tracklist is the pit. */
(function () {
  'use strict';

  const doc = document, root = doc.documentElement;
  const $ = (sel, from) => (from || doc).querySelector(sel);
  const $$ = (sel, from) => Array.from((from || doc).querySelectorAll(sel));
  const el = (tag, cls) => { const n = doc.createElement(tag); if (cls) n.className = cls; return n; };
  const SVG = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => {
    const n = doc.createElementNS(SVG, tag);
    Object.keys(attrs || {}).forEach(k => n.setAttribute(k, attrs[k]));
    return n;
  };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const INK = { mustard: '#ffc629', oxblood: '#c8352b', red: '#ee6248', green: '#3cb88a', bone: '#f4f1e8', ink: '#0e0e0e' };

  root.classList.add('has-show');

  /* ── The motion switch, shared by every device ──────────── */

  const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const show = { motion: !(mq && mq.matches), sound: false, onMotion: [], onSound: [] };
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', () => {
      show.motion = !mq.matches;
      show.onMotion.forEach(f => f(show.motion));
    });
  }
  window.halfBadShow = show;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } }
  };
  const visit = {
    get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* private mode */ } }
  };

  /* ── The sound switch: off until pressed, remembered after ─ */

  const soundBtn = el('button', 'soundbtn');
  soundBtn.type = 'button';
  soundBtn.title = 'Sound for the keyboard, the headline, the strings and the tour';
  show.sound = store.get('halfbad.sound') === 'on';
  function paintSound() {
    soundBtn.setAttribute('aria-pressed', String(show.sound));
    soundBtn.textContent = show.sound ? 'Sound on' : 'Sound off';
  }
  paintSound();
  soundBtn.addEventListener('click', () => {
    show.sound = !show.sound;
    store.set('halfbad.sound', show.sound ? 'on' : 'off');
    paintSound();
    show.onSound.forEach(f => f(show.sound));
  });
  doc.body.appendChild(soundBtn);

  /* ── The synth: one AudioContext for every instrument ─────
     Nothing exists until sound is on and a gesture arrives. Master gain is
     0.22, never above 0.25, through a compressor so stacked notes do not
     clip. Notes come from a major pentatonic scale, so any two agree. */

  const synth = (function () {
    let ac = null, master = null, grit = null, noiseBuf = null;
    const PENTA = [0, 2, 4, 7, 9];

    function ctx() {
      if (!show.sound) return null;
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 6;
        master = ac.createGain();
        master.gain.value = 0.22; /* never above 0.25 */
        master.connect(comp); comp.connect(ac.destination);
        grit = ac.createWaveShaper();
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i++) curve[i] = Math.tanh((i / 127.5 - 1) * 3);
        grit.curve = curve;
        grit.connect(master);
        show.audio = ac;
        show.master = master;
      }
      if (ac.state === 'suspended') ac.resume();
      return ac;
    }

    /* Step n of the pentatonic scale, counted up from C3 (MIDI 48). */
    function freq(step, base) {
      const oct = Math.floor(step / 5), deg = ((step % 5) + 5) % 5;
      return 440 * Math.pow(2, ((base || 48) + oct * 12 + PENTA[deg] - 69) / 12);
    }

    function tone(f, o) {
      o = o || {};
      const c = ctx();
      if (!c) return;
      const t = c.currentTime + (o.at || 0), d = o.dur || 0.25, v = o.vel == null ? 0.4 : o.vel;
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = o.wave || 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(o.dirty ? grit : master);
      osc.start(t); osc.stop(t + d + 0.02);
    }

    function noise(c) {
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      return src;
    }

    /* A four-piece kit: kick, snare, hat, tom. */
    function drum(kind, at) {
      const c = ctx();
      if (!c) return;
      const t = c.currentTime + (at || 0), g = c.createGain();
      g.connect(master);
      if (kind === 'kick' || kind === 'tom') {
        const tom = kind === 'tom', o = c.createOscillator();
        o.frequency.setValueAtTime(tom ? 260 : 150, t);
        o.frequency.exponentialRampToValueAtTime(tom ? 120 : 45, t + 0.18);
        g.gain.setValueAtTime(tom ? 0.6 : 0.9, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g); o.start(t); o.stop(t + 0.32);
        return;
      }
      const n = noise(c), f = c.createBiquadFilter();
      f.type = kind === 'snare' ? 'bandpass' : 'highpass';
      f.frequency.value = kind === 'snare' ? 1800 : 7000;
      g.gain.setValueAtTime(kind === 'snare' ? 0.7 : 0.35, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'snare' ? 0.16 : 0.05));
      n.connect(f); f.connect(g); n.start(t); n.stop(t + 0.2);
    }

    return { ctx, freq, tone, drum, grit() { ctx(); return grit; } };
  })();
  show.synth = synth;
  /* The switch click is a gesture: the moment to create the context. */
  show.onSound.push(on => { if (on) synth.ctx(); });

  /* The first time sound goes on in a visit, say what plays. */
  const toast = el('p', 'showtoast');
  toast.setAttribute('role', 'status');
  doc.body.appendChild(toast);
  show.onSound.push(on => {
    if (!on || visit.get('halfbad.told') === '1') return;
    visit.set('halfbad.told', '1');
    toast.textContent = $('.strum')
      ? 'Sound on. Type any letter, sweep the headline, drag across the strings, play the tour.'
      : $('.seq')
        ? 'Sound on. Type any letter, then play the tour.'
        : 'Sound on. Type any letter.';
    toast.classList.add('is-on');
    setTimeout(() => toast.classList.remove('is-on'), 4200);
  });

  /* ── Doors: one hand stamp where you first click, once a visit ── */

  if (visit.get('halfbad.stamped') !== '1') {
    doc.addEventListener('pointerdown', function stamp(e) {
      if (e.button) return;
      if (e.target.closest && e.target.closest('.soundbtn, input, textarea, select, form, .cartpanel')) return;
      const m = el('span', 'stampmark');
      m.setAttribute('aria-hidden', 'true');
      m.textContent = 'Admit one';
      m.style.left = e.pageX + 'px';
      m.style.top = e.pageY + 'px';
      m.style.setProperty('--tilt', (Math.random() * 12 - 6).toFixed(1) + 'deg');
      doc.body.appendChild(m);
      visit.set('halfbad.stamped', '1');
      doc.removeEventListener('pointerdown', stamp);
    });
  }

  /* ── Sound check: the ticker says testing before it says anything ── */

  const ticker = $('.ticker');
  if (ticker && show.motion) {
    ticker.classList.add('ticker--check');
    setTimeout(() => ticker.classList.remove('ticker--check'), 1900);
  }

  /* ── The amp stack: the hero's numbers arrive one head at a time ── */

  const rack = $('.hero__stats');
  if (rack) {
    const heads = $$('li', rack);
    const stack = () => heads.forEach((h, i) => {
      setTimeout(() => h.classList.add('is-in'), show.motion ? (heads.length - 1 - i) * 90 : 0);
    });
    if ('IntersectionObserver' in window && show.motion) {
      const io = new IntersectionObserver(entries => {
        if (entries.some(en => en.isIntersecting)) { stack(); io.disconnect(); }
      }, { rootMargin: '0px 0px -10% 0px' });
      io.observe(rack);
      /* Whatever happens, nothing stays hidden. */
      setTimeout(stack, 4000);
    } else {
      stack();
    }
  }

  /* ── The headline is a xylophone ──────────────────────────
     Sweep across HALF BAD and each letter rings, one step up the scale at
     a time, and hops. The words stay whole for a screen reader: the
     letters are a decorative copy beside them. */

  const headline = $('.hero__title');
  if (headline) (function () {
    const letters = [];
    $$('.checkertext', headline).forEach(word => {
      const text = word.textContent;
      const said = el('span', 'visually-hidden');
      said.textContent = text;
      const shown = el('span');
      shown.setAttribute('aria-hidden', 'true');
      text.split('').forEach(ch => {
        const l = el('span', 'xylo checkertext');
        l.textContent = ch;
        l.dataset.i = letters.length;
        letters.push(l);
        shown.appendChild(l);
      });
      /* The checker moves to each letter, so a hopping letter keeps its fill. */
      word.className = 'xyloword';
      word.replaceChildren(said, shown);
    });
    let last = null;
    function ring(l) {
      if (!l || l === last) return;
      last = l;
      synth.tone(synth.freq(+l.dataset.i % 15 + 5), { wave: 'triangle', dur: 0.3, vel: 0.3 });
      if (!show.motion) return;
      l.classList.remove('is-hop');
      void l.offsetWidth;
      l.classList.add('is-hop');
    }
    headline.addEventListener('pointermove', e => {
      const at = doc.elementFromPoint(e.clientX, e.clientY);
      if (at && at.classList && at.classList.contains('xylo')) ring(at);
    });
    headline.addEventListener('pointerdown', e => {
      if (e.target.classList && e.target.classList.contains('xylo')) { last = null; ring(e.target); }
    });
    headline.addEventListener('pointerleave', () => { last = null; });
  })();

  /* ── The pit: the new record's tracks as bodies you push through ──
     A fixed-step loop over the stickers: a slow drift at rest, a shove
     away from the pointer, soft separation between neighbours, and the
     walls of the band. It runs only while the band is on screen and the
     tab is visible, and never under reduced motion. Without motion it is
     a still pile laid out by flexbox. */

  const pit = $('.pit');
  if (pit && typeof DISCOG !== 'undefined' && DISCOG.length) (function () {
    const floor = $('.pit__floor', pit);
    const rel = DISCOG[0];
    const COLOURS = ['mustard', 'oxblood', 'paper'];
    rel.tracks.slice(0, 20).forEach((title, i) => {
      const li = el('li');
      const a = el('a', 'idea');
      a.href = 'music.html#' + rel.id;
      a.dataset.c = COLOURS[i % 3];
      a.dataset.size = title.length <= 14 ? 'l' : title.length >= 26 ? 's' : 'm';
      const front = el('span', 'idea__front');
      front.textContent = title;
      const back = el('span', 'idea__back');
      back.setAttribute('aria-hidden', 'true');
      back.textContent = 'Track ' + String(i + 1).padStart(2, '0') + ' of ' + rel.tracks.length;
      a.append(front, back);
      li.appendChild(a);
      floor.appendChild(li);
    });
    const from = $('.pit__from', pit);
    if (from) from.textContent = rel.title;
    pit.closest('section').hidden = false;

    const items = $$('li', floor);
    let bodies = [], live = false, seen = false, raf = 0, t = 0, ptr = null, W = 0, H = 0;

    function layout() {
      W = floor.clientWidth; H = floor.clientHeight;
      const n = items.length, cols = W > 900 ? 4 : W > 600 ? 3 : 2, rows = Math.ceil(n / cols);
      /* Home positions cluster toward the middle of the band, like a crowd does. */
      const cw = W / cols, rh = H * 0.78 / rows, top0 = H * 0.11;
      bodies = items.map((node, i) => {
        const w = node.offsetWidth, h = node.offsetHeight, rot = ((i * 31) % 17) - 8, rad = Math.abs(rot) * Math.PI / 180;
        const hx = cw * (i % cols + 0.5) + ((i * 7919) % 41 - 20) * cw / 110;
        const hy = top0 + rh * (Math.floor(i / cols) + 0.5) + ((i * 104729) % 37 - 18) * rh / 110;
        /* The walls see the rotated box, not the upright one. */
        return { el: node, x: hx, y: hy, hx, hy, vx: 0, vy: 0, w, h,
                 ex: (w * Math.cos(rad) + h * Math.sin(rad)) / 2 + 4,
                 ey: (w * Math.sin(rad) + h * Math.cos(rad)) / 2 + 4,
                 ph: i * 1.7, rot, surf: 0, sx: 0 };
      });
      /* Everyone stands where they belong before the loop first runs. */
      bodies.forEach(place);
    }

    function place(a) {
      a.el.style.transform = 'translate(' + (a.x - a.w / 2).toFixed(1) + 'px,' + (a.y - a.h / 2).toFixed(1) + 'px) rotate(' + a.rot + 'deg)' + (a.surf ? ' scale(1.15)' : '');
    }

    function step() {
      t += 1 / 60;
      const n = bodies.length;
      let i, j, a, b, dx, dy, d, f, ox, oy;
      for (i = 0; i < n; i++) {
        a = bodies[i];
        let tx = a.hx + Math.sin(t * 0.9 + a.ph) * 3, ty = a.hy + Math.cos(t * 0.7 + a.ph) * 3;
        if (a.surf) { tx = a.sx; ty = -a.h; }
        a.vx += (tx - a.x) * 0.012;
        a.vy += (ty - a.y) * 0.012;
        if (ptr && !a.surf) {
          dx = a.x - ptr.x; dy = a.y - ptr.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d < 120) { f = (120 - d) * 0.06; a.vx += dx / d * f; a.vy += dy / d * f; }
        }
      }
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
        a = bodies[i]; b = bodies[j];
        if (a.surf || b.surf) continue;
        dx = b.x - a.x; dy = b.y - a.y;
        ox = (a.w + b.w) * 0.47 - Math.abs(dx); oy = (a.h + b.h) * 0.46 - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          if (ox < oy) { f = ox * 0.03 * (dx < 0 ? -1 : 1); a.vx -= f; b.vx += f; }
          else { f = oy * 0.03 * (dy < 0 ? -1 : 1); a.vy -= f; b.vy += f; }
        }
      }
      for (i = 0; i < n; i++) {
        a = bodies[i];
        a.vx *= 0.86; a.vy *= 0.86; a.x += a.vx; a.y += a.vy;
        if (!a.surf) {
          if (a.x < a.ex) { a.x = a.ex; a.vx *= -0.4; } else if (a.x > W - a.ex) { a.x = W - a.ex; a.vx *= -0.4; }
          if (a.y < a.ey) { a.y = a.ey; a.vy *= -0.4; } else if (a.y > H - a.ey) { a.y = H - a.ey; a.vy *= -0.4; }
        }
        place(a);
      }
      raf = (live && seen && !doc.hidden) ? requestAnimationFrame(step) : 0;
    }

    function wake() { if (live && seen && !doc.hidden && !raf) raf = requestAnimationFrame(step); }

    function start() {
      if (live || !show.motion) return;
      pit.classList.add('is-live');
      layout();
      live = true;
      wake();
    }

    function stop() {
      live = false;
      pit.classList.remove('is-live');
      items.forEach(node => { node.style.transform = ''; node.style.zIndex = ''; });
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function pointAt(e) {
      const rc = floor.getBoundingClientRect();
      ptr = { x: e.clientX - rc.left, y: e.clientY - rc.top };
    }
    function pointGone() { ptr = null; }
    pit.addEventListener('pointermove', pointAt);
    pit.addEventListener('pointerdown', pointAt);
    pit.addEventListener('pointerup', pointGone);
    pit.addEventListener('pointercancel', pointGone);
    pit.addEventListener('pointerleave', pointGone);

    /* Click a sticker: it crowd-surfs out of the pile, then the page
       follows it to the record. A click that opens a new tab is left alone. */
    floor.addEventListener('click', e => {
      const a = e.target.closest ? e.target.closest('.idea') : null;
      if (!a || !live || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const body = bodies.find(b => b.el === a.parentNode);
      if (!body || body.surf) return;
      e.preventDefault();
      body.surf = 1; body.sx = body.x; body.el.style.zIndex = 3;
      a.classList.add('is-surf');
      setTimeout(() => { location.href = a.href; }, 600);
    });

    /* Every thirty seconds one of them stage dives and shows its back. */
    setInterval(() => {
      if (!live || !seen || doc.hidden || !bodies.length) return;
      const b = bodies[Math.floor(Math.random() * bodies.length)];
      if (b.surf) return;
      b.vy -= 2;
      b.el.firstElementChild.classList.add('is-dive');
      setTimeout(() => b.el.firstElementChild.classList.remove('is-dive'), 1700);
    }, 30000);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { seen = es[0].isIntersecting; wake(); }).observe(pit);
    } else {
      seen = true;
    }
    doc.addEventListener('visibilitychange', wake);
    /* A page restored from the back-forward cache gets its surfer back. */
    window.addEventListener('pageshow', () => {
      bodies.forEach(b => { b.surf = 0; b.el.style.zIndex = ''; });
      $$('.idea.is-surf', floor).forEach(a => a.classList.remove('is-surf'));
      wake();
    });
    let rz = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => { if (live) layout(); }, 150);
    });
    /* Feedback from the strum shoves the whole pile outward once. */
    show.shove = () => {
      if (!live) return;
      bodies.forEach(b => {
        const dx = b.x - W / 2, dy = b.y - H / 2, d = Math.sqrt(dx * dx + dy * dy) || 1;
        b.vx += dx / d * 7; b.vy += dy / d * 7;
      });
      wake();
    };

    show.onMotion.push(m => { if (m) start(); else stop(); });
    start();
  })();

  /* ── The strum: six strings you drag across ───────────────
     Each crossing plucks: a visible ring first, a sound only if the
     visitor turned sound on. Crossing four or more strings within 300 ms
     is a chaotic strum (bloom and shake). Five of those inside ten
     seconds feeds back, once, then it calms. */

  const strum = $('.strum');
  if (strum) (function () {
    const strings = $$('.strum__string', strum);
    const box = $('.strum__strings', strum);
    const NOTES = [82.41, 110, 146.83, 196, 246.94, 329.63];
    let prevY = null, crossings = [], strums = [], lastBloom = 0, feedbackUntil = 0;

    function squall() {
      const c = synth.ctx();
      if (!c) return;
      const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = NOTES[5] * 2;
      lfo.frequency.value = 5.5; depth.gain.value = 9;
      lfo.connect(depth); depth.connect(o.frequency);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      o.connect(g); g.connect(synth.grit());
      lfo.start(t); o.start(t); o.stop(t + 0.85); lfo.stop(t + 0.85);
    }
    function ring(node, dir) {
      if (!show.motion) return;
      node.style.setProperty('--pluck', (dir > 0 ? 12 : -12) + 'px');
      node.classList.remove('is-ring');
      void node.offsetWidth;
      node.classList.add('is-ring');
    }
    function flash(cls, ms) {
      if (!show.motion) return;
      strum.classList.add(cls);
      setTimeout(() => strum.classList.remove(cls), ms);
    }
    function feedback(now) {
      strums = [];
      feedbackUntil = now + 10000;
      flash('is-feedback', 800);
      squall();
      if (show.shove) show.shove();
      /* And the ticker runs at double speed for ten seconds. */
      if (ticker && show.motion) {
        ticker.classList.add('ticker--fast');
        setTimeout(() => ticker.classList.remove('ticker--fast'), 10000);
      }
    }
    function pluck(i, dir, now) {
      ring(strings[i], dir);
      synth.tone(NOTES[i], { wave: 'square', dur: 0.18, vel: 0.5, dirty: true });
      crossings.push(now);
      while (crossings.length && now - crossings[0] > 300) crossings.shift();
      if (crossings.length < 4) return;
      crossings = [];
      strums.push(now);
      while (strums.length && now - strums[0] > 10000) strums.shift();
      /* The bloom is rate-limited to one every 500 ms. The count is not. */
      if (now - lastBloom > 500) {
        lastBloom = now;
        flash('is-bloom', 500);
        flash('is-shake', 90);
      }
      if (strums.length >= 5 && now > feedbackUntil) feedback(now);
    }
    function move(e) {
      const rc = box.getBoundingClientRect(), y = e.clientY - rc.top, now = e.timeStamp || Date.now();
      if (prevY !== null) {
        strings.forEach((s, i) => {
          const sy = i * 14 + 8;
          if ((prevY - sy) * (y - sy) < 0) pluck(i, y > prevY ? 1 : -1, now);
        });
      }
      prevY = y;
    }
    const reset = () => { prevY = null; };
    strum.addEventListener('pointerdown', e => { prevY = null; move(e); });
    strum.addEventListener('pointermove', move);
    strum.addEventListener('pointerleave', reset);
    strum.addEventListener('pointercancel', reset);
  })();

  /* ── Stage lights: two spots that swing to the date you point at ── */

  const stage = $('.section--tour');
  const rows = stage && $('.dates', stage);
  if (rows) (function () {
    const lights = el('div', 'lights');
    lights.setAttribute('aria-hidden', 'true');
    const warm = el('span', 'lights__spot lights__spot--mustard');
    const hot = el('span', 'lights__spot lights__spot--oxblood');
    lights.append(warm, hot);
    stage.classList.add('has-lights');
    stage.prepend(lights);

    function aim(row) {
      if (!row) return;
      const s = stage.getBoundingClientRect(), c = row.getBoundingClientRect();
      const x = c.left - s.left + c.width / 2, y = c.top - s.top + c.height / 2;
      warm.style.setProperty('--x', (x - 180) + 'px'); warm.style.setProperty('--y', (y - 50) + 'px');
      hot.style.setProperty('--x', (x + 200) + 'px'); hot.style.setProperty('--y', (y + 40) + 'px');
      lights.classList.add('is-on');
    }
    /* The list is redrawn by the region filter, so listen on the list. */
    const pick = e => aim(e.target.closest ? e.target.closest('.datepin') : null);
    rows.addEventListener('pointerover', pick);
    rows.addEventListener('pointerdown', pick);
    rows.addEventListener('focusin', pick);
    /* Warmed up on the first date until someone points at another. */
    aim($('.datepin', rows));
    window.addEventListener('resize', () => aim($('.datepin', rows)));
  })();

  /* ── The tour is a drum machine ───────────────────────────
     After Chrome Music Lab's Song Maker: one column per show, in date
     order, and one row per leg of the tour. Play sweeps a playhead across
     it. A UK show hits the kick, a European one the snare, a North
     American one the hat, a festival the tom, and every show adds a note. */

  const seqHost = $('#tourSeq');
  if (seqHost && typeof TOUR !== 'undefined' && TOUR.length) (function () {
    const LEGS = [
      { key: 'uk', label: 'UK', drum: 'kick', base: 0, ink: INK.mustard },
      { key: 'eu', label: 'EU', drum: 'snare', base: 5, ink: INK.red },
      { key: 'na', label: 'NA', drum: 'hat', base: 10, ink: INK.bone },
      { key: 'fest', label: 'Fest', drum: 'tom', base: 3, ink: INK.green }
    ];
    const gigs = TOUR.map((g, i) => {
      const [y, m, d] = g.date.split('-').map(Number);
      return { gig: g, x: i, leg: LEGS.findIndex(l => l.key === g.region), y, m, d,
               said: d + ' ' + MONTHS[m - 1] + ' ' + y + ' · ' + g.city + ' · ' + g.venue +
                     (g.status === 'soldout' ? ' · sold out' : '') };
    }).filter(g => g.leg >= 0);

    seqHost.className = 'seq';
    seqHost.innerHTML =
      '<div class="seq__bar"><button class="btn btn--primary btn--small seq__play" type="button" aria-pressed="false">Play the tour</button>' +
      '<p class="seq__key">Each lit square is a show. UK is the kick, Europe the snare, North America the hat, a festival the tom. A hollow square is sold out.</p></div>' +
      '<div class="seq__grid" aria-hidden="true"></div>';
    const grid = $('.seq__grid', seqHost), btn = $('.seq__play', seqHost);
    const svg = svgEl('svg', { class: 'seq__svg', focusable: 'false' });
    grid.appendChild(svg);
    let head = null, cellOf = [], W = 0, lab = 0, cw = 0, ch = 0;
    const top = 24;

    function draw() {
      W = grid.clientWidth || 600;
      ch = W < 520 ? 28 : 36;
      lab = W < 520 ? 38 : 52;
      cw = (W - lab) / gigs.length;
      const H = top + ch * LEGS.length + 4;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.replaceChildren();
      /* A month label where the month changes, so the run reads as a calendar. */
      gigs.forEach((g, i) => {
        if (i && gigs[i - 1].m === g.m && gigs[i - 1].y === g.y) return;
        const tx = svgEl('text', { class: 'seq__month', x: lab + cw * i + 1, y: 14 });
        tx.textContent = W < 520 ? MONTHS[g.m - 1].slice(0, 1) : MONTHS[g.m - 1];
        svg.appendChild(tx);
      });
      LEGS.forEach((l, i) => {
        const tx = svgEl('text', { class: 'seq__leg', x: 0, y: top + ch * i + ch / 2 + 4 });
        tx.textContent = l.label;
        svg.appendChild(tx);
        svg.appendChild(svgEl('line', { class: 'seq__rule', x1: lab, x2: W, y1: top + ch * i + ch / 2, y2: top + ch * i + ch / 2 }));
      });
      head = svgEl('rect', { class: 'seq__head', y: top - 4, height: ch * LEGS.length + 6, width: cw, x: lab, opacity: 0 });
      svg.appendChild(head);
      const pad = cw > 14 ? 3 : 1;
      cellOf = gigs.map(g => {
        const cell = svgEl('g', { class: 'seq__cell' + (g.gig.status === 'soldout' ? ' is-sold' : ''),
          transform: 'translate(' + (lab + cw * g.x + cw / 2) + ',' + (top + ch * g.leg + ch / 2) + ')' });
        const r = svgEl('rect', { x: -(cw - pad * 2) / 2, y: -(ch - 8) / 2, width: Math.max(2, cw - pad * 2), height: ch - 8, fill: LEGS[g.leg].ink, stroke: LEGS[g.leg].ink });
        const tip = svgEl('title');
        tip.textContent = g.said;
        cell.append(r, tip);
        cell.addEventListener('click', () => hit(g, 0));
        svg.appendChild(cell);
        return cell;
      });
    }

    function hit(g, at) {
      const leg = LEGS[g.leg];
      synth.tone(synth.freq(leg.base + (g.x % 5)), { at, dur: 0.3, vel: 0.32, wave: g.gig.status === 'soldout' ? 'square' : 'triangle' });
      synth.drum(leg.drum, at);
      const row = $('.datepin[data-date="' + g.gig.date + '"]');
      if (row) {
        row.classList.add('is-hit');
        setTimeout(() => row.classList.remove('is-hit'), 420);
      }
      const cell = cellOf[g.x];
      if (cell && show.motion) {
        cell.classList.remove('is-hit');
        void cell.getBoundingClientRect();
        cell.classList.add('is-hit');
      }
    }

    let timer = null, col = -1;
    const BEAT = 210;
    function stop() {
      if (timer) clearInterval(timer);
      timer = null; col = -1;
      if (head) head.setAttribute('opacity', 0);
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = 'Play the tour';
    }
    function step() {
      col++;
      if (col >= gigs.length) { stop(); return; }
      head.setAttribute('opacity', 1);
      head.setAttribute('x', lab + cw * col);
      hit(gigs[col], 0);
    }
    btn.addEventListener('click', () => {
      if (timer) { stop(); return; }
      synth.ctx();
      btn.setAttribute('aria-pressed', 'true');
      btn.textContent = 'Stop';
      step();
      timer = setInterval(step, BEAT);
    });

    draw();
    let rz = 0;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (timer) stop(); draw(); }, 150); });
  })();

  /* ── The keyboard is an instrument ────────────────────────
     After Patatap: outside a form, every letter or digit plays a note and
     throws a shape on the screen. After Typatone: inside the mailing-list
     form, typing plays your words back, quietly, one note a letter. Keys
     with a modifier, held keys and every other key are left alone, so
     shortcuts, Tab, Enter, Escape and the arrows work as they always do. */

  (function () {
    const SHAPES = [
      'M0,-34A34,34 0 1,1 0,34A34,34 0 1,1 0,-34Z',
      'M0,-40L11,-13L40,-12L17,6L25,34L0,18L-25,34L-17,6L-40,-12L-11,-13Z',
      'M0,-38L36,28L-36,28Z',
      'M0,-40L30,0L0,40L-30,0Z',
      'M-12,-36H12V-12H36V12H12V36H-12V12H-36V-12H-12Z',
      'M-32,-32H32V32H-32Z',
      'M-32,-32H0V0H-32ZM0,0H32V32H0Z'
    ];
    const INKS = [INK.mustard, INK.oxblood, INK.green, INK.ink];
    const canAnimate = 'animate' in Element.prototype;
    let layer = null, live = 0;

    function burst(code) {
      if (!show.motion || !canAnimate || live > 24) return;
      if (!layer) {
        layer = svgEl('svg', { class: 'keyslayer', 'aria-hidden': 'true', focusable: 'false' });
        doc.body.appendChild(layer);
      }
      const w = window.innerWidth, h = window.innerHeight;
      const x = w * (0.12 + 0.76 * Math.random()), y = h * (0.18 + 0.64 * Math.random());
      const ink = INKS[code % INKS.length];
      const g = svgEl('g', { transform: 'translate(' + x + ',' + y + ')' });
      layer.appendChild(g);
      live++;
      const halo = svgEl('circle', { class: 'keyslayer__halo', r: 65, fill: 'none', stroke: ink, 'stroke-width': 4 });
      g.appendChild(halo);
      halo.animate([{ transform: 'scale(0.09)', opacity: 1 }, { transform: 'scale(2)', opacity: 0 }],
        { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
      const shape = svgEl('path', { d: SHAPES[code % SHAPES.length], fill: ink, stroke: INK.ink, 'stroke-width': 3 });
      g.appendChild(shape);
      const turn = code % 2 ? 90 : -90;
      shape.animate([
        { transform: 'scale(0.1) rotate(0deg)', opacity: 1 },
        { transform: 'scale(1.08) rotate(' + turn + 'deg)', opacity: 1, offset: 0.5 },
        { transform: 'scale(0.6) rotate(180deg)', opacity: 0 }
      ], { duration: 900, easing: 'ease-out', fill: 'forwards' });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + code, r = 70 + 50 * Math.random();
        const dot = svgEl('circle', { r: 5, fill: INKS[(code + i) % INKS.length] });
        g.appendChild(dot);
        dot.animate([{ transform: 'translate(0,0)', opacity: 1 },
          { transform: 'translate(' + (Math.cos(a) * r).toFixed(1) + 'px,' + (Math.sin(a) * r).toFixed(1) + 'px)', opacity: 0 }],
          { duration: 650, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
      }
      setTimeout(() => { g.remove(); live--; }, 1150);
    }

    doc.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const k = (e.key || '').toLowerCase();
      if (!/^[a-z0-9]$/.test(k)) return;
      const code = /[0-9]/.test(k) ? 26 + +k : k.charCodeAt(0) - 97;
      const t = e.target || {};
      const field = t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || '');
      if (field) {
        /* Typatone: only in the mailing-list form, and only for typing. */
        if (t.form && t.form.id === 'signup' && /^(text|email)$/i.test(t.type || '')) {
          const vowel = 'aeiou'.indexOf(k) >= 0;
          synth.tone(synth.freq((code % 10) + (vowel ? 10 : 5)), { wave: 'sine', dur: 0.22, vel: 0.14 });
        }
        return;
      }
      /* A button keeps its own keys. Space and Enter never reach here. */
      synth.tone(synth.freq(code % 15 + 3), { wave: 'triangle', dur: 0.4, vel: 0.42 });
      burst(code);
    });
  })();

  /* ── Load-out: the next show on the board by the door ───── */

  const next = $('#nextShow');
  if (next && typeof TOUR !== 'undefined') {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const gig = TOUR.find(g => {
      const [y, m, d] = g.date.split('-').map(Number);
      return new Date(y, m - 1, d) >= today;
    });
    if (gig) {
      const [y, m, d] = gig.date.split('-').map(Number);
      next.querySelector('.loadout__when').textContent = d + ' ' + MONTHS[m - 1] + ' ' + y + ', ' + gig.city + ', ' + gig.venue;
    }
  }
})();
