// Team selection: the starting XI as cards on a pitch, substitutes alongside.
// Tap a player, then another, to swap them. Badges and faces are drawn by us (no club crests or photos).
import { FORMATIONS, defaultLineup } from './match/teams.js';
import { lookFor } from './match/looks.js';
import { calledName } from './match/lines.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// card rows on the pitch (percent from the top) by position name
const ROW = { GK: 89, LB: 66, CB: 69, RB: 66, DM: 50, CM: 47, LM: 43, RM: 43, AM: 29, LW: 13, CF: 9, RW: 13 };

/** Head-and-shoulders drawing matching the player's 3D look. */
function avatar(p, kit) {
  const k = lookFor(p), [shirt, stripe] = kit;
  const hair = {
    bald: '',
    buzz: `<path d="M19 25c0-19 26-19 26 0l-3-5c-5-5-15-5-20 0z" fill="${k.hair}" opacity=".8"/>`,
    short: `<path d="M18 27c-2-23 30-23 28 0l-4-9c-6-4-14-4-20 0z" fill="${k.hair}"/>`,
    crop: `<path d="M18 27c-2-23 30-23 28 0l-3-10-22 1z" fill="${k.hair}"/>`,
    quiff: `<path d="M18 27c-4-18 8-26 20-21 9-1 11 9 8 21l-4-10c-7 1-14-1-18-3z" fill="${k.hair}"/>`,
    curly: [[20, 17], [25, 11], [32, 9], [39, 11], [44, 17], [18, 23], [46, 23]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${k.hair}"/>`).join(''),
    long: `<path d="M16 40c-4-42 36-42 32 0l-5-3V20c-6-3-16-3-22 0v17z" fill="${k.hair}"/>`,
    bun: `<circle cx="32" cy="7" r="5" fill="${k.hair}"/><path d="M19 25c-1-19 27-19 26 0l-4-8c-6-4-12-4-18 0z" fill="${k.hair}"/>`,
  }[k.style];
  const beard = k.beard ? `<path d="M21 31c1 17 21 17 22 0-3 6-6 5-11 5s-8 1-11-5z" fill="${k.hair}"/>` : '';
  const stripes = stripe ? `<path d="M24 50h5v14h-5zM35 50h5v14h-5z" fill="${stripe}"/>` : '';
  return `<svg viewBox="0 0 64 60" aria-hidden="true"><path d="M8 64c0-13 10-17 17-18h14c7 1 17 5 17 18z" fill="${shirt}"/>${stripes}
    <path d="M27 38h10v10c-3 4-7 4-10 0z" fill="${k.skin}"/><ellipse cx="32" cy="27" rx="13" ry="16" fill="${k.skin}"/>${hair}${beard}
    <circle cx="27" cy="27" r="1.6" fill="#24160d"/><circle cx="37" cy="27" r="1.6" fill="#24160d"/>
    <path d="M28 35q4 2 8 0" stroke="#7d3b34" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`;
}

export function badge(team) {
  const [c1, stripe, shorts] = team.home;
  const c2 = stripe || (shorts === c1 ? '#ffffff' : shorts);
  return `<svg class="badge" viewBox="0 0 48 56" aria-hidden="true"><path d="M3 4h42v26c0 13-11 20-21 24C14 50 3 43 3 30z" fill="${c1}" stroke="#fff" stroke-width="3"/>
    <path d="M5 34h38l-2 7H7z" fill="${c2}"/><text x="24" y="26" text-anchor="middle" font-size="14" font-weight="900" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${esc(team.short)}</text></svg>`;
}

/** Re-seat the chosen XI into a new formation, keeping players in their natural positions where possible. */
function refit(team, xi, formation) {
  const pool = [...xi], out = [];
  for (const s of FORMATIONS[formation]) {
    let bi = -1;
    pool.forEach((si, k) => { if (team.squad[si].pos === s[2] && (bi < 0 || team.squad[si].r > team.squad[pool[bi]].r)) bi = k; });
    if (bi < 0) pool.forEach((si, k) => { if ((s[2] === 'GK') === (team.squad[si].pos === 'GK') && bi < 0) bi = k; });
    if (bi < 0) bi = 0;
    out.push(pool.splice(bi, 1)[0]);
  }
  return out;
}

/** Fill the screen and wire it up. `lineup` ({ formation, xi }) is edited in place. */
export function renderTeamScreen(team, lineup, { onDone, doneLabel, click }) {
  let sel = null;                       // { kind: 'xi' | 'bench', i }
  const card = (si, kind, i, label) => {
    const p = team.squad[si];
    const tier = p.r >= 85 ? 'gold' : p.r >= 75 ? 'silver' : 'bronze';
    const off = label && label.group !== p.pos;
    const on = sel && sel.kind === kind && sel.i === i;
    const style = label ? `style="left:${50 + label.fx * 40}%;top:${ROW[label.name]}%"` : '';
    return `<button class="pcard ${tier} ${on ? 'sel' : ''}" data-kind="${kind}" data-i="${i}" ${style} aria-label="${esc(p.name)}, ${p.r}">
      <b class="ovr ${off ? 'off' : ''}">${p.r}</b><em class="${p.pos}">${label ? label.name : p.pos}</em>
      ${avatar(p, p.pos === 'GK' ? ['#2ee59d', null] : team.home)}
      <span>${esc(calledName(p.name))}</span></button>`;
  };
  const render = () => {
    const slots = FORMATIONS[lineup.formation];
    $('tsPitch').querySelector('.cards').innerHTML = lineup.xi
      .map((si, i) => card(si, 'xi', i, { fx: slots[i][0], group: slots[i][2], name: slots[i][3] || slots[i][2] })).join('');
    const order = { GK: 0, DF: 1, MF: 2, FW: 3 };
    $('tsBench').innerHTML = team.squad.map((_, i) => i).filter((i) => !lineup.xi.includes(i))
      .sort((a, b) => order[team.squad[a].pos] - order[team.squad[b].pos] || team.squad[b].r - team.squad[a].r)
      .map((si) => card(si, 'bench', si)).join('');
    $('tsOvr').textContent = Math.round(lineup.xi.reduce((a, i) => a + team.squad[i].r, 0) / 11);
    $('tsForm').textContent = lineup.formation;
  };

  $('tsBadge').innerHTML = badge(team);
  $('tsName').textContent = team.name;
  $('lineupDone').textContent = doneLabel;
  $('tsForm').onclick = () => {
    click();
    const names = Object.keys(FORMATIONS);
    lineup.formation = names[(names.indexOf(lineup.formation) + 1) % names.length];
    lineup.xi = refit(team, lineup.xi, lineup.formation);
    sel = null; render();
  };
  $('tsBest').onclick = () => { click(); lineup.xi = defaultLineup(team, lineup.formation).xi; sel = null; render(); };
  const tap = (e) => {
    const b = e.target.closest('.pcard'); if (!b) return;
    click();
    const cur = { kind: b.dataset.kind, i: +b.dataset.i };
    if (sel && sel.kind === cur.kind && sel.i === cur.i) sel = null;
    else if (!sel || (sel.kind === 'bench' && cur.kind === 'bench')) sel = cur;
    else {
      if (sel.kind === 'xi' && cur.kind === 'xi') [lineup.xi[sel.i], lineup.xi[cur.i]] = [lineup.xi[cur.i], lineup.xi[sel.i]];
      else lineup.xi[sel.kind === 'xi' ? sel.i : cur.i] = sel.kind === 'bench' ? sel.i : cur.i;
      sel = null;
    }
    render();
  };
  $('tsPitch').onclick = tap; $('tsBench').onclick = tap;
  $('lineupDone').onclick = () => { click(); onDone(); };
  render();
}
