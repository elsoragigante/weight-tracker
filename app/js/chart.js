/* The ridgeline graph. Weigh-ins sit at their real dates, however far apart they are. */
(function () {
  'use strict';
  const { S, toDay, fromDay, inUnit, bmi } = WT;
  const GAP = 45; // days without a weigh-in before the line turns dotted
  const f = (n) => n.toFixed(1);
  const utc = (day, opts) => new Date(day * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
  let box, range = '1y', view = null, picked = null;

  /* The part of a line between two days, with its ends worked out where they fall between weigh-ins. */
  function slice(pts, a, b) {
    const at = (p, q, t) => ({ t, v: p.v + (q.v - p.v) * (t - p.t) / (q.t - p.t), days: q.t - p.t });
    const out = [];
    pts.forEach((p, i) => {
      const q = pts[i - 1];
      if (q && q.t < a && p.t > a) out.push(at(q, p, a));
      if (p.t >= a && p.t <= b) out.push({ ...p, days: q ? p.t - q.t : 0 });
      if (q && q.t < b && p.t > b) out.push(at(q, p, b));
    });
    return out;
  }

  function months(a, b, perDay, from, to) {
    const gap = [1, 2, 3, 6, 12, 24, 60, 120].find((m) => m * 30.4 * perDay >= 62) || 240, out = [];
    const d = new Date(a * 864e5); d.setUTCDate(1);
    for (; d.getTime() / 864e5 <= b; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const t = d.getTime() / 864e5, x = (t - a) * perDay, m = d.getUTCMonth(), y = d.getUTCFullYear();
      if ((y * 12 + m) % gap || x < from || x > to) continue;
      out.push({ x, text: gap >= 12 ? String(y) : utc(t, { month: 'short' }) + (m === 0 ? ' ' + y : '') });
    }
    return out;
  }

  function draw() {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    const unit = S.data.settings.unit, pts = S.data.entries.map((e) => ({ t: toDay(e.date), v: inUnit(e, unit), e }));
    if (!pts.length) {
      view = null; picked = null;
      const y = H * .52, x = W * .74;
      box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><circle cx="${x}" cy="${y}" r="70" fill="#ff8a3d" fill-opacity=".25"/><circle cx="${x}" cy="${y}" r="38" fill="#ff7a2b"/>
        <path d="M0 ${y - 46} L${W * .16} ${y - 20} L${W * .3} ${y - 52} L${W * .5} ${y - 4} L${W * .72} ${y + 16} L${W} ${y - 18} V${H} H0 Z" fill="#86b9bd"/>
        <path d="M0 ${y + 40} L${W * .22} ${y + 74} L${W * .45} ${y + 52} L${W * .7} ${y + 88} L${W} ${y + 66} V${H} H0 Z" fill="#17606a"/></svg>`;
      box.setAttribute('aria-label', 'Your graph appears here after your first weigh-in.');
      return;
    }

    const first = pts[0].t, end = pts.at(-1).t, g = Math.max(16, Math.min(56, W * .04)), right = W - g - 26;
    let start = Math.max(first, end - (range === '3m' ? 91 : range === '1y' ? 365 : 1e6));
    if (end - start < 28) start = end - 28;
    const perDay = right / (end - start), edge = end + (W - right) / perDay;
    const now = slice(pts, start, end);
    const far = range === 'all' ? [] : slice(pts, start - 365, Math.min(edge, end + 365) - 365).map((p) => ({ ...p, t: p.t + 365 }));
    const back = far.length > 1 ? far : [];

    const all = [...now, ...back].map((p) => p.v), least = unit === 'kg' ? 4 : 8;
    let min = Math.min(...all), max = Math.max(...all);
    if (max - min < least) { const m = (max + min) / 2; min = m - least / 2; max = m + least / 2; }
    const step = [1, 2, 5, 10, 20, 50, 100].find((s) => (max - min) / s <= 5) || 200;
    const lo = Math.floor((min - step * .3) / step) * step, top = 56, floor = H - 90;
    const x = (t) => (t - start) * perDay, y = (v) => top + (max - v) * (floor - top) / (max - lo);
    const path = (a) => a.map((p, i) => (i ? 'L' : 'M') + f(x(p.t)) + ' ' + f(y(p.v))).join(' ');
    const seg = (test) => now.map((p, i) => i && test(p) ? `M${f(x(now[i - 1].t))} ${f(y(now[i - 1].v))}L${f(x(p.t))} ${f(y(p.v))}` : '').join('');
    /* The land in front runs level to both edges of the window; only the light line is your data. */
    const land = `M0 ${f(y(now[0].v))} ` + path(now).replace('M', 'L') + ` H${W} V${H} H0 Z`;
    /* Where last year was lighter its ridge is behind the land, so its edge is also drawn as a line in front. */
    const hill = back.length ? `${path(back)} ${W - x(back.at(-1).t) < 40 ? 'H' + W + ' ' : ''}V${H} H${f(x(back[0].t))} Z` : '';
    const ex = x(end), ey = y(pts.at(-1).v), hasGap = now.some((p) => p.days > GAP);
    const shown = now.filter((p) => p.e), dots = shown.length > 1 && right / shown.length > 13;

    let ticks = '';
    for (let v = lo + step; v <= max + 1e-6; v += step) {
      const ty = y(v), clash = Math.abs(ty - 11 - ey) < 26;
      ticks += `<path d="M0 ${f(ty)}H${W}" stroke="#fff" stroke-opacity=".25"/>` + (clash ? '' : `<text x="${W - g}" y="${f(ty - 6)}" text-anchor="end" font-size="14" fill="${ty - 18 > ey ? '#fff' : '#0f3540'}">${v}</text>`);
    }
    const labels = months(start, end, perDay, 40, W - g - 30).map((m) => `<text x="${f(m.x)}" y="${H - 58}" text-anchor="middle" font-size="15" fill="#fff">${m.text}</text>`).join('');

    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" font-weight="600" aria-hidden="true">
      <path d="${hill}" fill="#86b9bd"/><path d="${land}" fill="#17606a"/>${back.length ? `<path d="${path(back)}" fill="none" stroke="#86b9bd" stroke-width="2" stroke-linejoin="round"/>` : ''}${ticks}
      <g fill="none" stroke="#fff3d6" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><path d="${seg((p) => p.days <= GAP)}"/><path d="${seg((p) => p.days > GAP)}" stroke-dasharray="1 7"/></g>
      ${dots ? shown.map((p) => `<circle cx="${f(x(p.t))}" cy="${f(y(p.v))}" r="4" fill="#fff3d6" stroke="#17606a" stroke-width="2"/>`).join('') : ''}${labels}
      <circle cx="${f(ex)}" cy="${f(ey)}" r="26" fill="#ff8a3d" fill-opacity=".28"/><circle cx="${f(ex)}" cy="${f(ey)}" r="12" fill="#ff7a2b" stroke="#fff3d6" stroke-width="3"/>
      <g id="mark"></g></svg>
      <p class="legend"><span><i class="l-now"></i>Your weight</span>${back.length ? '<span><i class="l-far"></i>The same time a year earlier</span>' : ''}${hasGap ? '<span><i class="l-gap"></i>More than six weeks between weigh-ins</span>' : ''}</p>
      <div class="tip" id="tip" hidden></div>`;
    view = { shown, x, y, W, H, unit };
    const name = (p) => p.v.toFixed(1) + ' ' + unit + ' on ' + utc(p.t, { month: 'long', day: 'numeric', year: 'numeric' });
    box.setAttribute('aria-label', 'Graph of your weight. ' + (shown.length > 1 ? 'From ' + name(shown[0]) + ' to ' : '') + name(shown.at(-1)) + '.');
    if (picked) pick(view.shown.findIndex((p) => p.e.date === picked));
  }

  function pick(i) {
    const p = view?.shown[i], tip = box.querySelector('#tip'), mark = box.querySelector('#mark');
    picked = p ? p.e.date : null;
    if (!tip) return;
    tip.hidden = !p;
    if (!p) { mark.innerHTML = ''; return; }
    const px = view.x(p.t), py = view.y(p.v), b = bmi(p.e, S.data.settings.heightCm);
    mark.innerHTML = `<path d="M${f(px)} ${f(py)}V${view.H}" stroke="#fff3d6"/><circle cx="${f(px)}" cy="${f(py)}" r="6.5" fill="#fff3d6" stroke="#17606a" stroke-width="2"/>`;
    tip.innerHTML = `<b>${p.v.toFixed(1)} ${view.unit}</b>${utc(p.t, { month: 'short', day: 'numeric', year: 'numeric' })}${b ? `<br>BMI ${b.toFixed(1)}` : ''}`;
    tip.style.left = Math.min(view.W - 168, Math.max(8, px - 80)) + 'px';
    tip.style.top = (py > 100 ? py - tip.offsetHeight - 16 : py + 18) + 'px';
  }

  function init(el) {
    box = el;
    box.addEventListener('pointermove', (e) => {
      if (!view) return;
      const at = e.clientX - box.getBoundingClientRect().left;
      let best = 0;
      view.shown.forEach((p, i) => { if (Math.abs(view.x(p.t) - at) < Math.abs(view.x(view.shown[best].t) - at)) best = i; });
      pick(best);
    });
    box.addEventListener('pointerleave', () => pick(-1));
    box.addEventListener('blur', () => pick(-1));
    box.addEventListener('keydown', (e) => {
      if (!view || !['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      const n = view.shown.length, i = view.shown.findIndex((p) => p.e.date === picked);
      if (e.key === 'Escape') return pick(-1);
      pick(i < 0 ? n - 1 : Math.max(0, Math.min(n - 1, i + (e.key === 'ArrowLeft' ? -1 : 1))));
    });
    new ResizeObserver(draw).observe(box);
  }

  Object.assign(WT, { initChart: init, drawChart: draw, setRange: (r) => { range = r; picked = null; draw(); }, utc });
})();
