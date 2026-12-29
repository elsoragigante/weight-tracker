/* The data: loading, saving, undo, backup files and units. Nothing here touches the page. */
(function () {
  'use strict';
  const KEY = 'weight-tracker.data', META = 'weight-tracker.meta', VERSION = 1, KG = 0.45359237;
  const LIMITS = { lb: [50, 700], kg: [23, 318] };
  const blank = () => ({ app: 'weight-tracker', version: VERSION, settings: { unit: 'lb', heightCm: null }, entries: [] });

  /* Dates are kept as "YYYY-MM-DD" and counted in whole days, so time zones never move a weigh-in. */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const toDay = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
  const fromDay = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && fromDay(toDay(s)) === s;

  const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
  /* A weight stays exactly as it was typed, with its unit. It is converted only to be shown. */
  const inUnit = (e, unit) => round1(e.unit === unit ? e.value : unit === 'kg' ? e.value * KG : e.value / KG);
  const bmi = (e, heightCm) => heightCm ? round1((e.unit === 'kg' ? e.value : e.value * KG) / (heightCm / 100) ** 2) : null;
  const validWeight = (v, unit) => typeof v === 'number' && v >= LIMITS[unit][0] && v <= LIMITS[unit][1];
  const validHeight = (cm) => typeof cm === 'number' && cm >= 90 && cm <= 250;

  /* Checks data from this browser or a backup file. Throws an Error whose message can be shown. */
  function check(raw) {
    if (!raw || raw.app !== 'weight-tracker' || !Array.isArray(raw.entries)) throw new Error('That file is not a Weight Tracker backup.');
    if (!(raw.version <= VERSION)) throw new Error('That backup is from a newer version of Weight Tracker.');
    const data = blank(), byDate = new Map();
    if (raw.settings?.unit === 'kg') data.settings.unit = 'kg';
    if (validHeight(raw.settings?.heightCm)) data.settings.heightCm = raw.settings.heightCm;
    let skipped = 0;
    for (const e of raw.entries) {
      if (e && isDate(e.date) && LIMITS[e.unit] && validWeight(e.value, e.unit)) byDate.set(e.date, { date: e.date, value: e.value, unit: e.unit });
      else skipped++;
    }
    data.entries = [...byDate.values()].sort((a, b) => a.date < b.date ? -1 : 1);
    return { data, skipped };
  }

  const S = { data: blank(), meta: {}, problem: '' };
  let past = [], future = [];

  function load() {
    past = []; future = [];
    let text = null;
    try { text = localStorage.getItem(KEY); S.meta = JSON.parse(localStorage.getItem(META)) || {}; } catch { S.meta = {}; }
    S.data = blank(); S.problem = '';
    if (!text) return;
    try {
      const { data, skipped } = check(JSON.parse(text));
      if (skipped) throw new Error('skipped');
      S.data = data;
    } catch (e) {
      /* Keep what could not be read, so that saving over it loses nothing. */
      try { localStorage.setItem(KEY + '.unread', text); } catch {}
      try { S.data = check(JSON.parse(text)).data; } catch {}
      S.problem = 'Some saved data could not be read. Restore your latest backup from Settings.';
    }
  }

  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S.data));
      localStorage.setItem(META, JSON.stringify(S.meta));
      return true;
    } catch { return false; }
  }

  /* Undo covers weigh-ins and height. The lb/kg choice is left as it is. */
  const snap = () => JSON.stringify({ entries: S.data.entries, heightCm: S.data.settings.heightCm });
  function apply(text) {
    const s = JSON.parse(text);
    S.data.entries = s.entries; S.data.settings.heightCm = s.heightCm;
    S.meta.changedAt = Date.now();
    return write();
  }
  function change(fn) {
    past.push(snap()); if (past.length > 100) past.shift();
    future = [];
    fn(S.data);
    S.data.entries.sort((a, b) => a.date < b.date ? -1 : 1);
    S.meta.changedAt = Date.now();
    return write();
  }
  function undo() { if (!past.length) return false; future.push(snap()); apply(past.pop()); return true; }
  function redo() { if (!future.length) return false; past.push(snap()); apply(future.pop()); return true; }

  function setEntry(date, value, unit) {
    return change((d) => { d.entries = d.entries.filter((e) => e.date !== date).concat({ date, value, unit }); });
  }
  const removeEntry = (date) => change((d) => { d.entries = d.entries.filter((e) => e.date !== date); });
  const setHeight = (cm) => change((d) => { d.settings.heightCm = cm; });
  function setUnit(unit) { S.data.settings.unit = unit; return write(); }

  function backupText() { return JSON.stringify({ ...S.data, savedAt: new Date().toISOString() }, null, 2); }
  function markBackedUp() { S.meta.backedUpAt = Date.now(); write(); }
  function restore(text) {
    let raw;
    try { raw = JSON.parse(text); } catch { throw new Error('That file is not a Weight Tracker backup.'); }
    const { data, skipped } = check(raw);
    const saved = change((d) => { d.entries = data.entries; d.settings = data.settings; });
    return { count: data.entries.length, skipped, saved };
  }
  function csv() {
    const h = S.data.settings.heightCm;
    const rows = S.data.entries.map((e) => [e.date, inUnit(e, 'lb').toFixed(1), inUnit(e, 'kg').toFixed(1), bmi(e, h)?.toFixed(1) ?? '']);
    return [['Date', 'Weight (lb)', 'Weight (kg)', 'BMI'], ...rows].map((r) => r.join(',')).join('\r\n') + '\r\n';
  }
  /* A backup is due once there are changes since the last one, and it is 30 days old or was never made. */
  function backupDue() {
    const { changedAt = 0, backedUpAt = 0 } = S.meta;
    return S.data.entries.length > 3 && changedAt > backedUpAt && Date.now() - backedUpAt > 30 * 864e5;
  }

  window.WT = { S, KEY, LIMITS, load, setEntry, removeEntry, setHeight, setUnit, undo, redo, backupText, markBackedUp, restore, csv, backupDue,
    today, toDay, fromDay, isDate, inUnit, bmi, validWeight, validHeight, round1 };
})();
