(function () {
  'use strict';

  const MIN_DB = -60;
  const MAX_DB = 10;
  const EQ_BAND_DEFS = [
    { key: 'low', label: 'LOW', type: 'LS', color: '#22d3ee', defGain: 0, defFreq: 80, defQ: 0.7, fMin: 20, fMax: 400 },
    { key: 'lmid', label: 'LO-MID', type: 'BM', color: '#a78bfa', defGain: 0, defFreq: 250, defQ: 1.0, fMin: 80, fMax: 2000 },
    { key: 'hmid', label: 'HI-MID', type: 'BM', color: '#f59e0b', defGain: 0, defFreq: 2500, defQ: 1.0, fMin: 500, fMax: 8000 },
    { key: 'high', label: 'HIGH', type: 'HS', color: '#22c55e', defGain: 0, defFreq: 8000, defQ: 0.7, fMin: 2000, fMax: 20000 }
  ];

  const CHANNEL_DEFS = [
    { name: 'KICK',   type: 'MIC',  color: '#f59e0b', group: 'DRUMS',  profile: 'kick',   tone: 55 },
    { name: 'SNARE',  type: 'MIC',  color: '#f59e0b', group: 'DRUMS',  profile: 'snare',  tone: 110 },
    { name: 'OH L',   type: 'MIC',  color: '#fb923c', group: 'DRUMS',  profile: 'oh',     tone: 220 },
    { name: 'OH R',   type: 'MIC',  color: '#fb923c', group: 'DRUMS',  profile: 'oh',     tone: 277.18 },
    { name: 'BASS',   type: 'DI',   color: '#22d3ee', group: 'BASS',   profile: 'bass',   tone: 82.41 },
    { name: 'GTR L',  type: 'MIC',  color: '#22c55e', group: 'GUITAR', profile: 'gtr',    tone: 164.81 },
    { name: 'GTR R',  type: 'MIC',  color: '#22c55e', group: 'GUITAR', profile: 'gtr',    tone: 196 },
    { name: 'KEYS L', type: 'LINE', color: '#a78bfa', group: 'KEYS',   profile: 'keys',   tone: 261.63 },
    { name: 'KEYS R', type: 'LINE', color: '#a78bfa', group: 'KEYS',   profile: 'keys',   tone: 329.63 },
    { name: 'VOX 1',  type: 'MIC',  color: '#f43f5e', group: 'VOCAL',  profile: 'vox',    tone: 392 },
    { name: 'VOX 2',  type: 'MIC',  color: '#f43f5e', group: 'VOCAL',  profile: 'vox',    tone: 440 },
    { name: 'FX RET', type: 'STEREO', color: '#64748b', group: 'RETURN', profile: 'fx',   tone: 523.25 }
  ];

  const FX_PROGRAMS = [
    { name: 'HALL REVERB', params: [
      { key: 'size', label: 'SIZE', min: 0, max: 100, step: 1, def: 62, unit: '%' },
      { key: 'decay', label: 'DECAY', min: 0.2, max: 8, step: 0.1, def: 2.6, unit: 's' },
      { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, def: 24, unit: '%' }
    ]},
    { name: 'PLATE REVERB', params: [
      { key: 'size', label: 'SPREAD', min: 0, max: 100, step: 1, def: 78, unit: '%' },
      { key: 'decay', label: 'DECAY', min: 0.2, max: 8, step: 0.1, def: 1.8, unit: 's' },
      { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, def: 20, unit: '%' }
    ]},
    { name: 'TAPE DELAY', params: [
      { key: 'size', label: 'TIME', min: 50, max: 800, step: 10, def: 375, unit: 'ms' },
      { key: 'decay', label: 'FDBK', min: 0, max: 95, step: 1, def: 42, unit: '%' },
      { key: 'mix', label: 'MIX', min: 0, max: 100, step: 1, def: 18, unit: '%' }
    ]}
  ];

  const SEND_DEFS = [
    { key: 'aux1', label: 'AUX 1 · FX' },
    { key: 'aux2', label: 'AUX 2 · MON' },
    { key: 'aux3', label: 'AUX 3 · TB' },
    { key: 'aux4', label: 'AUX 4 · MAT' }
  ];

  const $ = (sel, root) => (root || document).querySelector(sel);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dbToGain = db => db <= MIN_DB ? 0 : Math.pow(10, db / 20);
  const faderPos = db => clamp((db - MIN_DB) / (MAX_DB - MIN_DB), 0, 1);
  const fmtDb = db => db <= MIN_DB + 0.4 ? '-∞' : (db > 0 ? '+' : '') + db.toFixed(1);
  const clone = obj => JSON.parse(JSON.stringify(obj));
  const makeEl = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };

  let channels = [];
  let selectedId = 1;
  let activeTab = 'eq';
  let master = { fader: 0, mute: false, mono: false, fxReturn: 0, monitor: 0 };
  let fxProgram = 0;
  let fxValues = [{}, {}, {}];
  let talkback = false;
  let dim = false;
  let soloMode = 'sip';
  let toneOn = false;
  let audio = null;
  let scenes = {};
  let activeScene = 'LIVE';
  let stripRefs = {};
  let masterRefs = {};
  let eqPaintFns = [];
  let lastFrame = performance.now();
  let lastDspUpdate = 0;
  let masterPeakL = 0, masterPeakR = 0, masterHoldL = 0, masterHoldR = 0;

  function makeChannel(def, i) {
    return {
      id: i + 1,
      name: def.name,
      type: def.type,
      color: def.color,
      group: def.group,
      profile: def.profile,
      tone: def.tone,
      gain: 0,
      hpf: def.group === 'DRUMS' || def.group === 'VOCAL' ? false : false,
      hpfFreq: 80,
      pan: def.type === 'STEREO' ? 0 : (i === 2 ? -25 : i === 3 ? 25 : i === 5 ? -30 : i === 6 ? 30 : 0),
      mute: false,
      solo: false,
      fader: 0,
      aux1: -60, aux2: -60, aux3: -60, aux4: -60,
      eq: EQ_BAND_DEFS.map(b => ({ gain: b.defGain, freq: b.defFreq, q: b.defQ })),
      hpfOn: false,
      comp: { on: false, threshold: -18, ratio: 3, attack: 10, release: 120 },
      gate: { on: false, threshold: -45, range: 24 },
      meter: 0, peak: 0, peakHold: 0, amp: 0
    };
  }

  function defaultState() {
    const chs = CHANNEL_DEFS.map(makeChannel);
    const gains = [2, 0, -2, -2, 1, -1, -1, -3, -3, 3, 2, -6];
    const faders = [0, -1, -4, -4, -2, -3, -3, -5, -5, 0, -1, -6];
    chs.forEach((c, i) => { c.gain = gains[i]; c.fader = faders[i]; });
    chs[9].hpfOn = true; chs[10].hpfOn = true;
    chs[9].aux1 = -14; chs[10].aux1 = -14;
    chs[1].aux1 = -20; chs[7].aux1 = -18;
    chs[9].comp.on = true; chs[10].comp.on = true;
    return {
      channels: chs,
      master: { fader: 0, mute: false, mono: false, fxReturn: 0, monitor: 0 },
      fxProgram: 0,
      fxValues: FX_PROGRAMS.map(p => {
        const o = {}; p.params.forEach(x => { o[x.key] = x.def; }); return o;
      })
    };
  }

  function applyState(s) {
    const d = clone(s);
    channels = d.channels.map((c, i) => Object.assign(makeChannel(CHANNEL_DEFS[i], i), c));
    master = d.master;
    fxProgram = d.fxProgram;
    fxValues = d.fxValues;
    channels.forEach(c => { c.meter = 0; c.peak = 0; c.peakHold = 0; });
    renderRack();
    renderMaster();
    renderFx();
    renderDetail();
    renderScenes();
  }

  function buildPresets() {
    const base = defaultState();
    const live = clone(base);

    const rehearsal = clone(base);
    rehearsal.channels.forEach(c => { c.fader = clamp(c.fader - 2, MIN_DB, MAX_DB); });
    rehearsal.channels[0].fader = -3;
    rehearsal.channels[9].gain = 0; rehearsal.channels[10].gain = 0;
    rehearsal.channels[5].fader = -1; rehearsal.channels[6].fader = -1;
    rehearsal.fxValues[0].mix = 15;

    const broadcast = clone(base);
    broadcast.channels.forEach(c => {
      c.hpfOn = true; c.hpfFreq = c.group === 'VOCAL' ? 120 : 90;
      c.comp.on = true; c.comp.threshold = -22; c.comp.ratio = 4;
    });
    broadcast.channels[0].fader = -2; broadcast.channels[4].fader = -4;
    broadcast.channels[9].gain = 4; broadcast.channels[10].gain = 3;
    broadcast.channels[9].eq[1].gain = 3; broadcast.channels[9].eq[2].gain = 2;
    broadcast.master.fader = -1;

    const acoustic = clone(base);
    acoustic.channels.forEach(c => { c.fader = clamp(c.fader - 3, MIN_DB, MAX_DB); });
    acoustic.channels[0].gain = -3; acoustic.channels[1].gain = -4;
    acoustic.channels[7].fader = -2; acoustic.channels[8].fader = -2;
    acoustic.channels[9].gain = 5; acoustic.channels[10].gain = 4;
    acoustic.channels[9].aux1 = -8; acoustic.channels[10].aux1 = -8;
    acoustic.fxValues[0].mix = 38; acoustic.fxValues[0].decay = 3.4;

    scenes = { LIVE: live, REHEARSAL: rehearsal, BROADCAST: broadcast, ACOUSTIC: acoustic };
    try {
      const saved = JSON.parse(localStorage.getItem('nexus-d24-scenes') || '{}');
      Object.assign(scenes, saved);
    } catch (e) { /* ignore corrupted storage */ }
  }

  function currentState() {
    return {
      channels: channels.map(c => {
        const o = clone(c);
        delete o.meter; delete o.peak; delete o.peakHold; delete o.amp;
        return o;
      }),
      master: clone(master),
      fxProgram,
      fxValues: clone(fxValues)
    };
  }

  function renderScenes() {
    const box = $('#sceneButtons');
    box.innerHTML = '';
    Object.keys(scenes).forEach(name => {
      const b = makeEl('button', 'scene-btn' + (name === activeScene ? ' active' : ''), name);
      b.addEventListener('click', () => {
        activeScene = name;
        applyState(scenes[name]);
        setStatus('已载入场景 ' + name);
      });
      box.appendChild(b);
    });
  }

  function setStatus(msg) { $('#statusMsg').textContent = msg; }

  /* ---------- Reusable rotary knob ---------- */
  function makeKnobUnit(cfg) {
    const unit = makeEl('div', 'knob-unit');
    if (cfg.label) unit.appendChild(makeEl('div', 'knob-cap', cfg.label));
    const knob = makeEl('div', 'knob');
    knob.setAttribute('title', `${cfg.label || '参数'}：双击复位`);
    const marker = makeEl('div', 'knob-marker');
    knob.appendChild(marker);
    unit.appendChild(knob);
    const valEl = makeEl('div', 'knob-val', '');
    unit.appendChild(valEl);
    const paint = bindKnob(knob, Object.assign({}, cfg, { valEl }));
    return { root: unit, knob, paint };
  }

  function bindKnob(knobEl, cfg) {
    const marker = $('.knob-marker', knobEl) || makeEl('div', 'knob-marker');
    if (!marker.parentNode) knobEl.appendChild(marker);
    function paint() {
      const v = cfg.get();
      const t = clamp((v - cfg.min) / (cfg.max - cfg.min || 1), 0, 1);
      marker.style.transform = `rotate(${(-135 + t * 270).toFixed(1)}deg)`;
      if (cfg.valEl) cfg.valEl.textContent = cfg.format ? cfg.format(v) : v.toFixed(0);
    }
    knobEl.addEventListener('pointerdown', e => {
      e.preventDefault();
      const startY = e.clientY, startVal = cfg.get();
      knobEl.setPointerCapture(e.pointerId);
      const sens = (cfg.max - cfg.min) / 150;
      const move = ev => {
        let v = startVal + (startY - ev.clientY) * sens;
        if (cfg.step) v = Math.round(v / cfg.step) * cfg.step;
        cfg.set(clamp(v, cfg.min, cfg.max));
        paint();
        if (cfg.onChange) cfg.onChange();
      };
      const up = ev => {
        if (knobEl.hasPointerCapture(ev.pointerId)) knobEl.releasePointerCapture(ev.pointerId);
        knobEl.removeEventListener('pointermove', move);
        knobEl.removeEventListener('pointerup', up);
        knobEl.removeEventListener('pointercancel', up);
      };
      knobEl.addEventListener('pointermove', move);
      knobEl.addEventListener('pointerup', up);
      knobEl.addEventListener('pointercancel', up);
    });
    knobEl.addEventListener('dblclick', () => {
      cfg.set(cfg.def);
      paint();
      if (cfg.onChange) cfg.onChange();
    });
    knobEl.addEventListener('wheel', e => {
      e.preventDefault();
      const step = cfg.step || (cfg.max - cfg.min) / 50;
      cfg.set(clamp(cfg.get() + (e.deltaY < 0 ? step : -step), cfg.min, cfg.max));
      paint();
      if (cfg.onChange) cfg.onChange();
    }, { passive: false });
    paint();
    return paint;
  }

  /* ---------- Vertical fader ---------- */
  function bindFader(container, cfg) {
    function paint() {
      const db = cfg.get();
      const pos = faderPos(db);
      cfg.capEl.style.top = `calc(9px + ${pos.toFixed(4)} * (100% - 18px))`;
      if (cfg.activeEl) cfg.activeEl.style.height = `${(pos * 100).toFixed(2)}%`;
      if (cfg.dbEl) cfg.dbEl.textContent = fmtDb(db);
      if (cfg.zeroClassEl) cfg.zeroClassEl.classList.toggle('fader-zero', Math.abs(db) < 0.25);
    }
    function fromEvent(e) {
      const track = cfg.capEl.closest('.fader-track');
      const rect = track.getBoundingClientRect();
      const pos = clamp((e.clientY - rect.top - 9) / (rect.height - 18), 0, 1);
      const db = Math.round((MIN_DB + pos * (MAX_DB - MIN_DB)) * 2) / 2;
      cfg.set(db);
      paint();
    }
    container.addEventListener('pointerdown', e => {
      e.preventDefault();
      container.setPointerCapture(e.pointerId);
      fromEvent(e);
    });
    container.addEventListener('pointermove', e => {
      if (container.hasPointerCapture(e.pointerId)) fromEvent(e);
    });
    container.addEventListener('pointerup', e => {
      if (container.hasPointerCapture(e.pointerId)) container.releasePointerCapture(e.pointerId);
    });
    container.addEventListener('pointercancel', e => {
      if (container.hasPointerCapture(e.pointerId)) container.releasePointerCapture(e.pointerId);
    });
    container.addEventListener('dblclick', () => { cfg.set(0); paint(); });
    container.addEventListener('wheel', e => {
      e.preventDefault();
      cfg.set(clamp(cfg.get() + (e.deltaY < 0 ? 1 : -1), MIN_DB, MAX_DB));
      paint();
    }, { passive: false });
    paint();
    return paint;
  }

  /* ---------- Channel rack ---------- */
  function renderRack() {
    const rack = $('#channelRack');
    rack.innerHTML = '';
    stripRefs = {};
    channels.forEach(ch => {
      const strip = makeEl('div', 'strip');
      strip.style.setProperty('--ch-color', ch.color);
      strip.dataset.id = ch.id;

      const top = makeEl('div', 'strip-top');
      top.appendChild(makeEl('span', 'ch-num', String(ch.id).padStart(2, '0')));
      top.appendChild(makeEl('span', 'ch-type', ch.type));
      strip.appendChild(top);

      const nameEl = makeEl('div', 'strip-name', ch.name);
      nameEl.addEventListener('click', () => { selectedId = ch.id; renderDetail(); highlightSelected(); });
      nameEl.addEventListener('dblclick', e => {
        e.stopPropagation();
        const v = prompt('通道名称', ch.name);
        if (v !== null && v.trim()) { ch.name = v.trim().slice(0, 12); updateNames(); }
      });
      strip.appendChild(nameEl);

      const knobs = makeEl('div', 'strip-knobs');
      knobs.appendChild(makeKnobUnit({
        label: 'GAIN', value: ch.gain, def: 0, min: -12, max: 12, step: 0.5,
        format: v => (v > 0 ? '+' : '') + v.toFixed(1),
        get: () => ch.gain, set: v => { ch.gain = v; }
      }).root);
      knobs.appendChild(makeKnobUnit({
        label: 'PAN', value: ch.pan, def: 0, min: -100, max: 100, step: 1,
        format: v => v === 0 ? 'C' : (v < 0 ? 'L' + Math.abs(v) : 'R' + v),
        get: () => ch.pan, set: v => { ch.pan = v; }
      }).root);
      strip.appendChild(knobs);

      const btnRow = makeEl('div', 'strip-btn-row');
      const hpBtn = makeEl('button', 'mini-btn hp', 'HPF');
      hpBtn.dataset.on = String(ch.hpfOn);
      hpBtn.title = '高通滤波 80 Hz';
      hpBtn.addEventListener('click', () => { ch.hpfOn = !ch.hpfOn; hpBtn.dataset.on = String(ch.hpfOn); setStatus(`CH ${pad(ch.id)} HPF ${ch.hpfOn ? '开启' : '关闭'}`); });
      const muteBtn = makeEl('button', 'mini-btn mute', 'MUTE');
      muteBtn.dataset.on = String(ch.mute);
      muteBtn.addEventListener('click', () => { ch.mute = !ch.mute; syncStripStates(); setStatus(`CH ${pad(ch.id)} ${ch.mute ? '静音' : '取消静音'}`); });
      const soloBtn = makeEl('button', 'mini-btn solo', 'SOLO');
      soloBtn.dataset.on = String(ch.solo);
      soloBtn.addEventListener('click', () => { ch.solo = !ch.solo; syncStripStates(); setStatus(`CH ${pad(ch.id)} SOLO ${ch.solo ? '开启' : '关闭'}`); });
      btnRow.append(hpBtn, muteBtn, soloBtn);
      strip.appendChild(btnRow);

      const faderZone = makeEl('div', 'fader-zone');
      const fader = makeEl('div', 'fader');
      fader.setAttribute('role', 'slider');
      fader.setAttribute('aria-label', `CH ${ch.id} 推子`);
      fader.setAttribute('tabindex', '0');
      const track = makeEl('div', 'fader-track');
      const scale = makeEl('div', 'fader-scale');
      ['+10', '0', '-10', '-20', '-40', '-∞'].forEach(s => scale.appendChild(makeEl('span', '', s)));
      const rail = makeEl('div', 'fader-rail');
      const active = makeEl('div', 'fader-active');
      rail.appendChild(active);
      const cap = makeEl('div', 'fader-cap', '<span></span>');
      track.append(scale, rail, cap);
      fader.appendChild(track);
      const meter = makeEl('div', 'meter');
      const meterFill = makeEl('div', 'meter-fill');
      const meterPeak = makeEl('div', 'meter-peak');
      meter.append(meterFill, meterPeak);
      faderZone.append(fader, meter);
      strip.appendChild(faderZone);

      const dbEl = makeEl('div', 'strip-db', fmtDb(ch.fader));
      strip.appendChild(dbEl);

      const sends = makeEl('div', 'strip-sends');
      sends.appendChild(makeEl('div', 'send-pill', ch.aux1 <= -59 ? 'FX —' : 'FX ' + Math.round(ch.aux1)));
      sends.appendChild(makeEl('div', 'send-pill', ch.aux2 <= -59 ? 'MON —' : 'MON ' + Math.round(ch.aux2)));
      strip.appendChild(sends);

      strip.addEventListener('pointerdown', e => {
        if (e.target.closest('button') || e.target.closest('.fader') || e.target.closest('.knob')) return;
        selectedId = ch.id;
        renderDetail();
        highlightSelected();
      });

      rack.appendChild(strip);
      const paintFader = bindFader(fader, {
        get: () => ch.fader, set: v => { ch.fader = v; },
        capEl: cap, activeEl: active, dbEl, zeroClassEl: strip
      });
      stripRefs[ch.id] = {
        root: strip, nameEl, hpBtn, muteBtn, soloBtn, meterFill, meterPeak,
        dbEl, sendEls: sends.children, paintFader
      };
    });
    highlightSelected();
    syncStripStates();
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function updateNames() {
    channels.forEach(ch => {
      if (stripRefs[ch.id]) stripRefs[ch.id].nameEl.textContent = ch.name;
    });
    $('#detailName').value = channels[selectedId - 1].name;
    $('#selectedChLabel').textContent = `CH ${pad(selectedId)} · ${channels[selectedId - 1].name}`;
  }
  function highlightSelected() {
    Object.keys(stripRefs).forEach(k => stripRefs[k].root.classList.toggle('selected', Number(k) === selectedId));
    const ch = channels[selectedId - 1];
    $('#selectedChLabel').textContent = `CH ${pad(ch.id)} · ${ch.name}`;
    $('#detailBadge').textContent = pad(ch.id);
    $('#detailBadge').style.background = ch.color;
    $('#detailName').value = ch.name;
    $('#detailType').textContent = ch.type + ' / ' + ch.group;
  }
  function anySolo() { return channels.some(c => c.solo); }
  function isAudible(ch) {
    if (ch.mute) return false;
    if (anySolo() && soloMode === 'sip') return ch.solo;
    return true;
  }
  function isMasterAudible(ch) { return !ch.mute && (!anySolo() || ch.solo); }
  function syncStripStates() {
    Object.keys(stripRefs).forEach(k => {
      const ch = channels[Number(k) - 1];
      const r = stripRefs[k];
      r.root.classList.toggle('muted', ch.mute || !isAudible(ch));
      r.root.classList.toggle('soloed', ch.solo);
      r.muteBtn.dataset.on = String(ch.mute);
      r.soloBtn.dataset.on = String(ch.solo);
    });
  }

  /* ---------- Master section ---------- */
  function renderMaster() {
    const fader = $('#masterFader');
    const cap = $('#masterFaderCap');
    const active = $('#masterFaderActive');
    const dbEl = $('#masterFaderVal');
    const paint = bindFader(fader, {
      get: () => master.fader, set: v => { master.fader = v; },
      capEl: cap, activeEl: active, dbEl
    });
    $('#btnMasterMute').dataset.on = String(master.mute);
    $('#btnMono').dataset.on = String(master.mono);
    const knobs = $('.master-knobs');
    knobs.innerHTML = '';
    knobs.appendChild(makeKnobUnit({
      label: 'FX RET', def: 0, min: -40, max: 10, step: 0.5,
      format: v => fmtDb(v), get: () => master.fxReturn, set: v => { master.fxReturn = v; }
    }).root);
    knobs.appendChild(makeKnobUnit({
      label: 'MON', def: 0, min: -40, max: 10, step: 0.5,
      format: v => fmtDb(v), get: () => master.monitor, set: v => { master.monitor = v; }
    }).root);
    masterRefs = { paint };
  }

  function renderFx() {
    const prog = FX_PROGRAMS[fxProgram];
    $('#fxName').textContent = prog.name;
    const grid = $('#fxGrid');
    grid.innerHTML = '';
    prog.params.forEach(p => {
      const item = makeEl('div', 'fx-item');
      const unit = makeKnobUnit({
        label: p.label, def: p.def, min: p.min, max: p.max, step: p.step,
        format: v => (Number.isInteger(p.step) ? Math.round(v) : v.toFixed(1)) + p.unit,
        get: () => fxValues[fxProgram][p.key],
        set: v => { fxValues[fxProgram][p.key] = v; }
      });
      item.appendChild(unit.root);
      grid.appendChild(item);
    });
  }

  /* ---------- Detail editor ---------- */
  function renderDetail() {
    highlightSelected();
    document.querySelectorAll('#detailTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === activeTab));
    const body = $('#detailBody');
    body.innerHTML = '';
    eqPaintFns = [];
    const ch = channels[selectedId - 1];
    if (activeTab === 'eq') renderEqTab(body, ch);
    else if (activeTab === 'dyn') renderDynTab(body, ch);
    else renderSendsTab(body, ch);
  }

  function renderEqTab(body, ch) {
    const layout = makeEl('div', 'eq-layout');
    const wrap = makeEl('div', 'eq-curve-wrap');
    wrap.innerHTML = `<svg class="eq-curve" viewBox="0 0 600 180" preserveAspectRatio="none">
      <g class="eq-grid"></g>
      <rect class="eq-hpf-area" x="${EQ_X0}" y="${EQ_Y0}" width="0" height="${EQ_Y1 - EQ_Y0}" fill="rgba(34,211,238,0.06)" style="display:none"></rect>
      <line class="eq-hpf-line" y1="${EQ_Y0}" y2="${EQ_Y1}" stroke="#22d3ee" stroke-dasharray="3 3" stroke-opacity="0.6" style="display:none"></line>
      <path class="eq-path" fill="none" stroke="#22d3ee" stroke-width="2" style="filter:drop-shadow(0 0 4px rgba(34,211,238,.5))"></path>
    </svg>`;
    const svg = $('.eq-curve', wrap);
    EQ_BAND_DEFS.forEach((b, idx) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      node.setAttribute('r', '5.5');
      node.setAttribute('fill', '#0b0f15');
      node.setAttribute('stroke', b.color);
      node.setAttribute('stroke-width', '2');
      node.setAttribute('class', 'eq-node');
      node.setAttribute('data-band', String(idx));
      node.style.cursor = 'grab';
      svg.appendChild(node);
      node.addEventListener('pointerdown', e => startEqDrag(e, svg, node, idx, ch));
    });
    layout.appendChild(wrap);

    const panel = makeEl('div', 'eq-band-panel');
    EQ_BAND_DEFS.forEach((b, idx) => {
      const band = makeEl('div', 'eq-band');
      band.style.setProperty('--band-color', b.color);
      const head = makeEl('div', 'eq-band-head', `<i class="dot"></i>${b.label}`);
      band.appendChild(head);
      const readouts = makeEl('div', 'eq-readouts');
      const gainRead = makeEl('span', '', '0.0 dB');
      const freqRead = makeEl('span', '', '80 Hz');
      readouts.append(gainRead, freqRead);
      band.appendChild(readouts);
      const gUnit = makeKnobUnit({
        label: 'GAIN', def: b.defGain, min: -12, max: 12, step: 0.5,
        format: v => (v > 0 ? '+' : '') + v.toFixed(1),
        get: () => ch.eq[idx].gain, set: v => { ch.eq[idx].gain = v; },
        onChange: () => { gainRead.textContent = fmtEqGain(ch.eq[idx].gain); updateEqCurve(); }
      });
      const fUnit = makeKnobUnit({
        label: 'FREQ', def: b.defFreq, min: b.fMin, max: b.fMax, step: 10,
        format: v => fmtFreq(v),
        get: () => ch.eq[idx].freq, set: v => { ch.eq[idx].freq = v; },
        onChange: () => { freqRead.textContent = fmtFreq(ch.eq[idx].freq); updateEqCurve(); }
      });
      const qUnit = makeKnobUnit({
        label: 'Q', def: b.defQ, min: 0.3, max: 4, step: 0.1,
        format: v => v.toFixed(1),
        get: () => ch.eq[idx].q, set: v => { ch.eq[idx].q = v; },
        onChange: () => updateEqCurve()
      });
      const row = makeEl('div', 'strip-knobs');
      row.style.width = '100%';
      row.append(gUnit.root, fUnit.root, qUnit.root);
      band.appendChild(row);
      gainRead.textContent = fmtEqGain(ch.eq[idx].gain);
      freqRead.textContent = fmtFreq(ch.eq[idx].freq);
      panel.appendChild(band);
      eqPaintFns.push(gUnit.paint, fUnit.paint, qUnit.paint);
    });

    const hpf = makeEl('div', 'hpf-box');
    hpf.appendChild(makeEl('div', 'eq-band-head', 'HPF'));
    const hpBtn = makeEl('button', 'mini-btn hp', '80 Hz');
    hpBtn.style.height = '22px';
    hpBtn.dataset.on = String(ch.hpfOn);
    hpBtn.addEventListener('click', () => { ch.hpfOn = !ch.hpfOn; hpBtn.dataset.on = String(ch.hpfOn); updateEqCurve(); });
    const fUnit = makeKnobUnit({
      label: 'FREQ', def: 80, min: 20, max: 300, step: 5,
      format: v => Math.round(v) + 'Hz',
      get: () => ch.hpfFreq, set: v => { ch.hpfFreq = v; hpBtn.textContent = Math.round(v) + ' Hz'; },
      onChange: () => updateEqCurve()
    });
    hpf.append(hpBtn, fUnit.root);
    hpBtn.textContent = Math.round(ch.hpfFreq) + ' Hz';
    panel.appendChild(hpf);
    eqPaintFns.push(fUnit.paint);

    layout.appendChild(panel);
    body.appendChild(layout);
    updateEqCurve();
  }

  function fmtEqGain(g) { return (g > 0 ? '+' : '') + g.toFixed(1) + ' dB'; }
  function fmtFreq(f) { return f >= 1000 ? (f / 1000).toFixed(1) + ' kHz' : Math.round(f) + ' Hz'; }

  const EQ_X0 = 26, EQ_X1 = 574, EQ_Y0 = 16, EQ_Y1 = 160;
  function freqX(f) { return EQ_X0 + (Math.log10(clamp(f, 20, 20000)) - Math.log10(20)) / 3 * (EQ_X1 - EQ_X0); }
  function xFreq(x) { return Math.pow(10, Math.log10(20) + clamp((x - EQ_X0) / (EQ_X1 - EQ_X0), 0, 1) * 3); }
  function gainY(db) { return EQ_Y1 - (clamp(db, -24, 18) + 24) / 42 * (EQ_Y1 - EQ_Y0); }
  function yGain(y) { return clamp((EQ_Y1 - y) / (EQ_Y1 - EQ_Y0) * 42 - 24, -12, 12); }

  function eqResponse(ch, f) {
    let db = 0;
    const lf = Math.log2(f);
    ch.eq.forEach((b, i) => {
      const dist = lf - Math.log2(b.freq);
      const def = EQ_BAND_DEFS[i];
      if (def.type === 'LS') db += b.gain * 0.5 * (1 - Math.tanh(dist * 1.4));
      else if (def.type === 'HS') db += b.gain * 0.5 * (1 + Math.tanh(dist * 1.4));
      else {
        const bw = 0.75 / Math.max(0.3, b.q);
        db += b.gain * Math.exp(-0.5 * Math.pow(dist / bw, 2));
      }
    });
    if (ch.hpfOn) db -= 12 * Math.log2(1 + Math.pow(ch.hpfFreq / f, 4));
    return clamp(db, -24, 18);
  }

  function buildEqGrid(grid) {
    const freqs = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
    let html = '';
    freqs.forEach(f => {
      const x = freqX(f).toFixed(1);
      html += `<line x1="${x}" y1="${EQ_Y0}" x2="${x}" y2="${EQ_Y1}" stroke="#1c2532" stroke-width="1"/>`;
      html += `<text x="${x}" y="175" fill="#5b6778" font-size="8" font-family="monospace" text-anchor="middle">${f >= 1000 ? (f / 1000) + 'k' : f}</text>`;
    });
    [-12, -6, 0, 6, 12].forEach(db => {
      const y = gainY(db).toFixed(1);
      html += `<line x1="${EQ_X0}" y1="${y}" x2="${EQ_X1}" y2="${y}" stroke="${db === 0 ? '#334155' : '#1c2532'}" stroke-width="1" ${db === 0 ? '' : 'stroke-dasharray="3 4"'}/>`;
      html += `<text x="4" y="${Number(y) + 3}" fill="#5b6778" font-size="8" font-family="monospace">${db > 0 ? '+' + db : db}</text>`;
    });
    grid.innerHTML = html;
  }

  function updateEqCurve() {
    const svg = $('.eq-curve');
    if (!svg) return;
    const ch = channels[selectedId - 1];
    const grid = $('.eq-grid', svg);
    if (grid && !grid.childNodes.length) buildEqGrid(grid);

    const hpfArea = $('.eq-hpf-area', svg);
    const hpfLine = $('.eq-hpf-line', svg);
    if (ch.hpfOn) {
      const hx = freqX(ch.hpfFreq).toFixed(1);
      hpfArea.style.display = '';
      hpfArea.setAttribute('width', (hx - EQ_X0).toFixed(1));
      hpfLine.style.display = '';
      hpfLine.setAttribute('x1', hx);
      hpfLine.setAttribute('x2', hx);
    } else {
      hpfArea.style.display = 'none';
      hpfLine.style.display = 'none';
    }

    let path = '';
    for (let i = 0; i <= 140; i++) {
      const x = EQ_X0 + i / 140 * (EQ_X1 - EQ_X0);
      const y = gainY(eqResponse(ch, xFreq(x)));
      path += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1) + ' ';
    }
    $('.eq-path', svg).setAttribute('d', path);

    svg.querySelectorAll('.eq-node').forEach(node => {
      const band = ch.eq[Number(node.dataset.band)];
      node.setAttribute('cx', freqX(band.freq).toFixed(1));
      node.setAttribute('cy', gainY(eqResponse(ch, band.freq)).toFixed(1));
    });
  }

  function startEqDrag(e, svg, node, idx, ch) {
    e.preventDefault();
    const def = EQ_BAND_DEFS[idx];
    node.style.cursor = 'grabbing';
    const update = ev => {
      const rect = svg.getBoundingClientRect();
      const x = (ev.clientX - rect.left) / rect.width * 600;
      const y = (ev.clientY - rect.top) / rect.height * 180;
      ch.eq[idx].gain = Math.round(yGain(y) * 2) / 2;
      ch.eq[idx].freq = clamp(Math.round(xFreq(x) / 10) * 10, def.fMin, def.fMax);
      // 只更新 SVG 属性，不销毁正在拖拽的节点
      updateEqCurve();
      eqPaintFns.forEach(fn => fn());
      const readouts = document.querySelectorAll('.eq-readouts');
      if (readouts[idx]) {
        readouts[idx].children[0].textContent = fmtEqGain(ch.eq[idx].gain);
        readouts[idx].children[1].textContent = fmtFreq(ch.eq[idx].freq);
      }
      setStatus(`CH ${pad(ch.id)} ${def.label}: ${fmtEqGain(ch.eq[idx].gain)} @ ${fmtFreq(ch.eq[idx].freq)}`);
    };
    const end = () => {
      node.style.cursor = 'grab';
      window.removeEventListener('pointermove', update);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', update);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  function renderDynTab(body, ch) {
    const layout = makeEl('div', 'dyn-layout');
    const mkToggle = (label, get, set) => {
      const b = makeEl('button', 'toggle', label);
      b.dataset.on = String(get());
      b.addEventListener('click', () => { set(!get()); b.dataset.on = String(get()); setStatus(`CH ${pad(ch.id)} ${label} ${get() ? '开启' : '关闭'}`); });
      return b;
    };
    const comp = makeEl('div', 'dyn-group');
    comp.appendChild(makeEl('div', 'dyn-group-title', 'COMPRESSOR'));
    comp.appendChild(mkToggle('ON', () => ch.comp.on, v => { ch.comp.on = v; }));
    [
      { k: 'threshold', label: 'THRESH', min: -40, max: 0, step: 1, def: -18, fmt: v => v + ' dB' },
      { k: 'ratio', label: 'RATIO', min: 1, max: 20, step: 0.5, def: 3, fmt: v => v.toFixed(1) + ':1' },
      { k: 'attack', label: 'ATTACK', min: 1, max: 100, step: 1, def: 10, fmt: v => Math.round(v) + ' ms' },
      { k: 'release', label: 'RELEASE', min: 20, max: 500, step: 10, def: 120, fmt: v => Math.round(v) + ' ms' }
    ].forEach(p => comp.appendChild(makeKnobUnit({
      label: p.label, def: p.def, min: p.min, max: p.max, step: p.step, format: p.fmt,
      get: () => ch.comp[p.k], set: v => { ch.comp[p.k] = v; }
    }).root));

    const gate = makeEl('div', 'dyn-group');
    gate.appendChild(makeEl('div', 'dyn-group-title', 'NOISE GATE'));
    gate.appendChild(mkToggle('ON', () => ch.gate.on, v => { ch.gate.on = v; }));
    [
      { k: 'threshold', label: 'THRESH', min: -70, max: -10, step: 1, def: -45, fmt: v => v + ' dB' },
      { k: 'range', label: 'RANGE', min: 6, max: 60, step: 1, def: 24, fmt: v => '-' + v + ' dB' }
    ].forEach(p => gate.appendChild(makeKnobUnit({
      label: p.label, def: p.def, min: p.min, max: p.max, step: p.step, format: p.fmt,
      get: () => ch.gate[p.k], set: v => { ch.gate[p.k] = v; }
    }).root));
    layout.append(comp, gate);
    body.appendChild(layout);
  }

  function renderSendsTab(body, ch) {
    const grid = makeEl('div', 'sends-grid');
    SEND_DEFS.forEach(s => {
      const card = makeEl('div', 'send-card');
      card.appendChild(makeEl('div', 'send-name', s.label));
      card.appendChild(makeKnobUnit({
        label: 'LEVEL', def: -60, min: -60, max: 10, step: 0.5,
        format: v => fmtDb(v),
        get: () => ch[s.key],
        set: v => { ch[s.key] = v; },
        onChange: () => {
          const refs = stripRefs[ch.id];
          if (!refs) return;
          if (s.key === 'aux1') refs.sendEls[0].textContent = ch.aux1 <= -59 ? 'FX —' : 'FX ' + Math.round(ch.aux1);
          if (s.key === 'aux2') refs.sendEls[1].textContent = ch.aux2 <= -59 ? 'MON —' : 'MON ' + Math.round(ch.aux2);
        }
      }).root);
      grid.appendChild(card);
    });
    body.appendChild(grid);
  }

  /* ---------- Web Audio test signal ---------- */
  function toggleTone() {
    const btn = $('#btnTone');
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { setStatus('当前浏览器不支持 Web Audio'); return; }
      const ctx = new AC();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);
      const nodes = channels.map(ch => {
        const osc = ctx.createOscillator();
        osc.type = ch.id <= 4 ? 'triangle' : 'sine';
        osc.frequency.value = ch.tone;
        const g = ctx.createGain();
        g.gain.value = 0;
        osc.connect(g); g.connect(masterGain); osc.start();
        return { osc, g };
      });
      audio = { ctx, masterGain, nodes };
    }
    toneOn = !toneOn;
    if (toneOn && audio.ctx.state === 'suspended') audio.ctx.resume();
    btn.classList.toggle('on', toneOn);
    btn.innerHTML = `<i class="ico">◉</i> ${toneOn ? '信号运行中' : '测试信号'}`;
    setStatus(toneOn ? '测试信号已开启：调节推子 / 增益 / 静音可听到变化' : '测试信号已关闭');
  }

  /* ---------- Simulation loop ---------- */
  function pulse(t, period, phase, width) {
    const p = (((t / period) + phase) % 1 + 1) % 1;
    return Math.exp(-(p * p) / (2 * width * width));
  }

  function channelActivity(ch, t) {
    const jitter = (Math.random() - 0.5) * 0.06;
    switch (ch.profile) {
      case 'kick': return clamp(0.12 + 0.85 * pulse(t, 1, 0, 0.05) + 0.3 * pulse(t, 1, 0.5, 0.04), 0, 1);
      case 'snare': return clamp(0.08 + 0.85 * pulse(t, 1, 0.5, 0.06) + 0.2 * pulse(t, 1, 0.875, 0.03), 0, 1);
      case 'oh': return clamp(0.25 + 0.5 * pulse(t, 0.5, 0, 0.08) + jitter, 0, 1);
      case 'bass': return clamp(0.3 + 0.55 * pulse(t, 0.5, 0.25, 0.14) + 0.2 * Math.sin(t * 3.1), 0, 1);
      case 'gtr': return clamp(0.42 + 0.28 * Math.abs(Math.sin(t * 2.3 + ch.id)) + jitter, 0, 1);
      case 'keys': return clamp(0.38 + 0.3 * Math.abs(Math.sin(t * 1.4 + ch.id * 0.7)) + jitter, 0, 1);
      case 'vox': return clamp(0.18 + 0.72 * Math.pow(Math.abs(Math.sin(t * 2.1 + ch.id)), 1.6) + jitter, 0, 1);
      default: return clamp(0.28 + 0.2 * Math.abs(Math.sin(t * 1.2)) + jitter, 0, 1);
    }
  }

  function tick(now) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const t = now / 1000;
    let ampL = 0, ampR = 0;

    channels.forEach(ch => {
      const act = channelActivity(ch, t);
      const audible = isMasterAudible(ch) && !master.mute;
      let signalDb = -44 + act * 30;
      if (ch.gate.on && act < (ch.gate.threshold + 70) / 70) signalDb -= ch.gate.range;
      if (ch.comp.on && signalDb > ch.comp.threshold) {
        const over = signalDb - ch.comp.threshold;
        signalDb = ch.comp.threshold + over / ch.comp.ratio;
      }
      const postDb = audible ? signalDb + ch.gain + ch.fader : -90;
      const amp = dbToGain(postDb);
      ch.amp = amp;
      const targetPct = clamp((postDb + 60) / 66, 0, 1) * 100;
      const ref = stripRefs[ch.id];
      if (ref) {
        const cur = ch.meter;
        ch.meter += (targetPct - cur) * (targetPct > cur ? 0.55 : 0.14);
        if (ch.meter >= ch.peak) { ch.peak = ch.meter; ch.peakHold = 0.65; }
        else if (ch.peakHold > 0) ch.peakHold -= dt;
        else ch.peak = Math.max(ch.meter, ch.peak - dt * 42);
        ref.meterFill.style.height = ch.meter.toFixed(1) + '%';
        ref.meterPeak.style.bottom = ch.peak.toFixed(1) + '%';
      }
      const panFactor = ch.type === 'STEREO' ? 1 : 1;
      const l = amp * panFactor * (1 - ch.pan / 200);
      const r = amp * panFactor * (1 + ch.pan / 200);
      ampL += l; ampR += r;
      if (audio) {
        audio.nodes[ch.id - 1].g.gain.setTargetAtTime(audible ? amp * 0.22 : 0, audio.ctx.currentTime, 0.02);
      }
    });

    if (master.mono) { ampL = (ampL + ampR) / 2; ampR = ampL; }
    const dimDb = dim ? -20 : 0;
    let dbL = master.mute ? -70 : 20 * Math.log10(Math.max(ampL * 0.35, 1e-6)) + master.fader + dimDb;
    let dbR = master.mute ? -70 : 20 * Math.log10(Math.max(ampR * 0.35, 1e-6)) + master.fader + dimDb;
    const pctL = clamp((dbL + 60) / 66, 0, 1) * 100;
    const pctR = clamp((dbR + 60) / 66, 0, 1) * 100;
    $('#masterMeterL').style.height = pctL.toFixed(1) + '%';
    $('#masterMeterR').style.height = pctR.toFixed(1) + '%';
    if (pctL >= masterPeakL) { masterPeakL = pctL; masterHoldL = 0.7; }
    else if (masterHoldL > 0) masterHoldL -= dt;
    else masterPeakL = Math.max(pctL, masterPeakL - dt * 42);
    if (pctR >= masterPeakR) { masterPeakR = pctR; masterHoldR = 0.7; }
    else if (masterHoldR > 0) masterHoldR -= dt;
    else masterPeakR = Math.max(pctR, masterPeakR - dt * 42);
    $('#masterPeakL').style.bottom = masterPeakL.toFixed(1) + '%';
    $('#masterPeakR').style.bottom = masterPeakR.toFixed(1) + '%';
    const topDb = Math.max(dbL, dbR);
    $('#masterDb').innerHTML = (topDb <= -59 ? '-∞' : (topDb > 0 ? '+' : '') + topDb.toFixed(1)) + '<small>dB</small>';

    if (audio) {
      const mg = master.mute ? 0 : dbToGain(master.fader) * (dim ? 0.1 : 1) * 0.55;
      audio.masterGain.gain.setTargetAtTime(toneOn ? mg : 0, audio.ctx.currentTime, 0.03);
    }

    if (now - lastDspUpdate > 700) {
      lastDspUpdate = now;
      const activeCount = channels.filter(c => isAudible(c) && c.amp > 0.0001).length;
      const dsp = clamp(24 + activeCount * 2.1 + (toneOn ? 6 : 0) + Math.random() * 3, 10, 96);
      $('#dspLoad').textContent = Math.round(dsp) + '%';
    }
    requestAnimationFrame(tick);
  }

  /* ---------- Events & boot ---------- */
  function bindGlobalEvents() {
    $('#detailTabs').addEventListener('click', e => {
      const t = e.target.closest('.tab');
      if (!t) return;
      activeTab = t.dataset.tab;
      renderDetail();
    });
    $('#detailName').addEventListener('input', e => {
      const ch = channels[selectedId - 1];
      ch.name = e.target.value.slice(0, 12);
      if (stripRefs[ch.id]) stripRefs[ch.id].nameEl.textContent = ch.name || '—';
      $('#selectedChLabel').textContent = `CH ${pad(ch.id)} · ${ch.name}`;
    });
    $('#btnTone').addEventListener('click', toggleTone);
    $('#btnPanic').addEventListener('click', () => {
      channels.forEach(c => { c.mute = true; });
      master.mute = true;
      $('#btnMasterMute').dataset.on = 'true';
      syncStripStates();
      setStatus('PANIC：所有通道与主输出已静音');
    });
    $('#btnReset').addEventListener('click', () => {
      activeScene = 'LIVE';
      applyState(defaultState());
      setStatus('已恢复默认混音设置');
    });
    $('#btnSaveScene').addEventListener('click', () => {
      scenes[activeScene] = currentState();
      try { localStorage.setItem('nexus-d24-scenes', JSON.stringify(scenes)); } catch (e) { /* storage unavailable */ }
      setStatus('场景 ' + activeScene + ' 已保存到本地');
      renderScenes();
    });
    $('#btnMasterMute').addEventListener('click', e => {
      master.mute = !master.mute;
      e.currentTarget.dataset.on = String(master.mute);
      setStatus('主输出 ' + (master.mute ? '静音' : '恢复'));
    });
    $('#btnMono').addEventListener('click', e => {
      master.mono = !master.mono;
      e.currentTarget.dataset.on = String(master.mono);
      setStatus('主输出 ' + (master.mono ? '单声道' : '立体声'));
    });
    const bindToggle = (id, fn) => $(id).addEventListener('click', e => {
      const v = e.currentTarget.dataset.on !== 'true';
      e.currentTarget.dataset.on = String(v);
      fn(v);
    });
    bindToggle('#btnDim', v => { dim = v; setStatus('主输出衰减 ' + (v ? '-20 dB' : '关闭')); });
    bindToggle('#btnTalkback', v => { talkback = v; setStatus('对讲 ' + (v ? '开启' : '关闭')); });
    bindToggle('#btnSoloMode', v => {
      soloMode = v ? 'sip' : 'pfl';
      syncStripStates();
      setStatus('SOLO 模式：' + (v ? 'SIP（独奏时其他通道静音）' : 'PFL（其他通道电平表保持活动）'));
    });
    $('#fxName').style.cursor = 'pointer';
    $('#fxName').title = '点击切换效果器程序';
    $('#fxName').addEventListener('click', () => {
      fxProgram = (fxProgram + 1) % FX_PROGRAMS.length;
      renderFx();
      setStatus('FX 程序：' + FX_PROGRAMS[fxProgram].name);
    });
    function updateClock() {
      const d = new Date();
      $('#clock').textContent = [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
    }
    updateClock();
    setInterval(updateClock, 1000);
  }

  function init() {
    buildPresets();
    applyState(scenes.LIVE);
    bindGlobalEvents();
    requestAnimationFrame(tick);
    setStatus('系统就绪 · 12 路输入 / 立体声主输出 · 可开启测试信号试听');
  }

  init();
})();
