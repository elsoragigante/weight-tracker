/* The screen: the entry form, the headline, the two dialogs, files and shortcuts. */
(function () {
  'use strict';
  const { S, LIMITS, toDay, inUnit, bmi, utc, today } = WT;
  const $ = (id) => document.getElementById(id);
  const NOT_SAVED = 'Your browser could not save this. Back up now so you do not lose it.';
  let range = '1y', dateChosen = false, toastTimer;
  try { range = localStorage.getItem('weight-tracker.range') || range; } catch {}
  if (!['3m', '1y', 'all'].includes(range)) range = '1y';

  const unit = () => S.data.settings.unit;
  const show = (n) => n.toFixed(1) + ' ' + unit();
  const number = (s) => { s = String(s).trim().replace(',', '.'); return /^\d+(\.\d*)?$|^\.\d+$/.test(s) ? parseFloat(s) : NaN; };
  /* The year is left out only when it is this year. */
  const dateText = (date, month = 'long') => utc(toDay(date), { month, day: 'numeric', ...(date.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) });
  const change = (to, from) => {
    const d = WT.round1(inUnit(to, unit()) - inUnit(from, unit()));
    return d === 0 ? 'No change' : (d < 0 ? 'Down ' : 'Up ') + show(Math.abs(d));
  };
  const category = (b) => b < 18.5 ? 'underweight, below 18.5' : b < 25 ? 'healthy range, 18.5 to 24.9' : b < 30 ? 'overweight range, 25 to 29.9' : 'obese range, 30 and over';

  function toast(text, canUndo) {
    const t = $('toast');
    (document.querySelector('dialog[open]') || document.body).append(t); // an open dialog covers the rest of the page
    $('toast-text').textContent = text; $('toast-undo').hidden = !canUndo; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 8000);
  }
  const done = (saved, text) => { render(); toast(saved ? text : NOT_SAVED, saved); };

  function renderForm() {
    const e = S.data.entries.find((x) => x.date === $('date').value), last = S.data.entries.at(-1);
    $('weight').value = e ? inUnit(e, unit()).toFixed(1) : '';
    $('weight').placeholder = last ? inUnit(last, unit()).toFixed(1) : unit() === 'kg' ? 'e.g. 80' : 'e.g. 175';
    $('save').textContent = e ? 'Update' : 'Save';
    $('entry-error').textContent = '';
  }
  function useToday() { dateChosen = false; $('date').max = today(); $('date').value = today(); }

  function renderList() {
    const list = S.data.entries, h = S.data.settings.heightCm;
    $('list-empty').hidden = !!list.length; $('list-table').hidden = !list.length;
    $('list-unit').textContent = unit() === 'kg' ? 'Kilograms' : 'Pounds';
    $('rows').innerHTML = list.map((e, i) => {
      const d = i ? WT.round1(inUnit(e, unit()) - inUnit(list[i - 1], unit())) : null, on = utc(toDay(e.date), { month: 'short', day: 'numeric', year: 'numeric' });
      return `<tr><td>${on}</td><td>${inUnit(e, unit()).toFixed(1)}</td><td>${d === null ? '' : (d > 0 ? '+' : d < 0 ? '\u2212' : '') + Math.abs(d).toFixed(1)}</td><td>${bmi(e, h)?.toFixed(1) ?? ''}</td>` +
        `<td><button data-edit="${e.date}" aria-label="Edit ${on}">Edit</button><button data-delete="${e.date}" aria-label="Delete ${on}">Delete</button></td></tr>`;
    }).reverse().join('');
  }

  function renderSettings() {
    const cm = S.data.settings.heightCm, total = cm ? WT.round1(cm / 2.54) : 0;
    $('feet').value = cm ? Math.floor(total / 12) : ''; $('inches').value = cm ? WT.round1(total % 12) : ''; $('cm').value = cm ? WT.round1(cm) : '';
    $('height-error').textContent = '';
    const at = S.meta.backedUpAt;
    $('backup-status').textContent = 'Saved in this browser, on this computer. ' + (at ? 'Last backup: ' + new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '.' : 'Not backed up yet.');
  }

  function render() {
    const list = S.data.entries, last = list.at(-1), before = list.at(-2), h = S.data.settings.heightCm;
    document.documentElement.dataset.unit = unit();
    for (const b of $('units').children) b.setAttribute('aria-pressed', b.dataset.unit === unit());
    for (const b of $('ranges').children) b.setAttribute('aria-pressed', b.dataset.range === range);
    $('empty').hidden = !!last; $('latest').hidden = !last;
    if (last) {
      $('value').textContent = inUnit(last, unit()).toFixed(1); $('value-unit').textContent = unit();
      const parts = [dateText(last.date) + '.'];
      if (before) parts.push(change(last, before) + ' since ' + dateText(before.date) + '.');
      /* A year ago is the closest weigh-in within three weeks of that day. */
      const goal = toDay(last.date) - 365, off = (e) => Math.abs(toDay(e.date) - goal);
      const year = list.reduce((a, e) => off(e) < off(a) ? e : a, last);
      if (off(year) <= 21 && year !== before) parts.push(change(last, year) + ' from a year ago.');
      $('change').textContent = parts.join(' ');
    }
    const b = last && bmi(last, h);
    $('bmi').hidden = !b; $('add-height').hidden = !!h;
    if (b) { const strong = document.createElement('b'); strong.textContent = b.toFixed(1); $('bmi').replaceChildren('BMI ', strong, ' (' + category(b) + ')'); }
    $('weight-label').textContent = unit() === 'kg' ? 'Weight in kilograms' : 'Weight in pounds';
    $('backup').classList.toggle('due', WT.backupDue());
    $('backup').title = WT.backupDue() ? 'You have changes that are not in a recent backup' : '';
    renderForm(); renderList(); renderSettings(); WT.drawChart();
  }

  function download(name, text, type) {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type }));
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function backup() {
    download('weight-tracker-' + today() + '.json', WT.backupText(), 'application/json');
    WT.markBackedUp(); render(); toast('Backup downloaded.');
  }
  function step(fn, text, none) { const ok = WT[fn](); if (ok) render(); toast(ok ? text : none); }

  $('entry').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const date = $('date').value, raw = number($('weight').value), v = WT.round1(raw), [low, high] = LIMITS[unit()];
    const old = S.data.entries.find((e) => e.date === date);
    let error = '';
    if (!WT.isDate(date) || date > today()) error = 'Choose today or an earlier date.';
    else if (!WT.validWeight(v, unit())) error = `Enter a weight between ${low} and ${high} ${unit()}.`;
    $('entry-error').textContent = error;
    if (error) return;
    $('weight').blur();
    if (old && inUnit(old, unit()) === v) { useToday(); renderForm(); return toast('No change to save.'); }
    const saved = WT.setEntry(date, v, unit());
    useToday();
    done(saved, 'Saved ' + show(v) + ' for ' + dateText(date) + '.');
  });
  $('date').addEventListener('change', () => { dateChosen = $('date').value !== today(); renderForm(); });
  $('ranges').addEventListener('click', (e) => {
    const r = e.target.dataset.range; if (!r) return;
    range = r; try { localStorage.setItem('weight-tracker.range', r); } catch {}
    for (const b of $('ranges').children) b.setAttribute('aria-pressed', b.dataset.range === r);
    WT.setRange(r);
  });
  $('units').addEventListener('click', (e) => {
    const u = e.target.dataset.unit; if (!u || u === unit()) return;
    const typed = number($('weight').value), had = S.data.entries.some((x) => x.date === $('date').value);
    const saved = WT.setUnit(u); render();
    if (!had && typed > 0) $('weight').value = inUnit({ value: typed, unit: u === 'kg' ? 'lb' : 'kg' }, u).toFixed(1); // keep a weight typed but not saved
    if (!saved) toast(NOT_SAVED);
  });

  $('open-list').addEventListener('click', () => $('list').showModal());
  const openSettings = () => { renderSettings(); $('settings').showModal(); };
  $('open-settings').addEventListener('click', openSettings);
  $('add-height').addEventListener('click', () => { openSettings(); $(unit() === 'kg' ? 'cm' : 'feet').focus(); });
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => document.body.append($('toast')));
  }
  $('rows').addEventListener('click', (e) => {
    const { edit, delete: gone } = e.target.dataset;
    if (edit) { $('list').close(); dateChosen = true; $('date').value = edit; renderForm(); $('weight').focus(); $('weight').select(); }
    if (gone) done(WT.removeEntry(gone), 'Deleted ' + dateText(gone) + '.');
  });

  $('height').addEventListener('submit', (e) => {
    e.preventDefault();
    const inches = $('inches').value.trim() === '' ? 0 : number($('inches').value);
    const cm = unit() === 'kg' ? number($('cm').value) : (number($('feet').value) * 12 + inches) * 2.54;
    if (!WT.validHeight(cm) || (unit() === 'lb' && inches >= 12)) {
      $('height-error').textContent = unit() === 'kg' ? 'Enter a height between 90 and 250 cm.' : 'Enter feet and inches, such as 5 ft 9 in.';
      return;
    }
    done(WT.setHeight(cm), 'Height saved.');
  });

  $('backup').addEventListener('click', backup); $('backup-2').addEventListener('click', backup);
  $('export').addEventListener('click', () => { download('weight-tracker-' + today() + '.csv', WT.csv(), 'text/csv'); toast('Spreadsheet downloaded.'); });
  $('restore').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const r = WT.restore(await file.text());
      done(r.saved, `Restored ${r.count} weigh-in${r.count === 1 ? '' : 's'}.` + (r.skipped ? ` ${r.skipped} could not be read.` : ''));
    } catch (err) { toast(err.message); }
  });
  $('toast-undo').addEventListener('click', () => step('undo', 'Undone.', 'Nothing to undo.'));

  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); if (!e.repeat) backup(); }
    if (k === 'z' && !e.target.closest('input')) { e.preventDefault(); e.shiftKey ? step('redo', 'Redone.', 'Nothing to redo.') : step('undo', 'Undone.', 'Nothing to undo.'); }
  });
  /* Another tab saved something: show it here too. */
  window.addEventListener('storage', (e) => { if (e.key === WT.KEY || e.key === null) { WT.load(); render(); } });
  /* The tab may stay open for days, so move the date on unless one was chosen. */
  const refresh = () => { if (!dateChosen && $('date').value !== today()) { const had = S.data.entries.some((x) => x.date === $('date').value), typed = had ? '' : $('weight').value; useToday(); renderForm(); if (typed && !$('weight').value) $('weight').value = typed; } };
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);

  WT.load(); WT.initChart($('chart')); useToday(); WT.setRange(range); render();
  if (S.problem) toast(S.problem);
})();
