// Prints every clip the game can ask for, as JSON. Used by make_voices.py.
import { LINES, GOALS_WORDS, resolve, calledName, clipKey } from '../../js/match/lines.js';
import { ALL_TEAMS } from '../../js/match/teams.js';

const clips = new Map();
const add = (c) => clips.set(clipKey(c), c);

const teams = [...new Set(ALL_TEAMS.map((t) => t.name))];
const players = [...new Set(ALL_TEAMS.flatMap((t) => t.squad.map((p) => calledName(p.name))))];
const VALUES = { player: players, team: teams };

for (const [key, variants] of Object.entries(LINES)) {
  for (const segments of variants) {
    for (const seg of segments) {
      const m = seg.match(/^\{(\w+)\}[.,!]?$/);
      // resolve whole lines, because a segment's position decides whether it is shouted
      if (m && m[1] === 'score') continue;
      for (const v of m ? VALUES[m[1]] : ['x']) {
        const vars = { player: v, team: v, score: { home: 'x', hg: 0, away: 'x', ag: 0 } };
        const at = segments.indexOf(seg);
        const usable = segments.map((s, i) => (i === at || !/^\{/.test(s) ? s : '{skip}'));
        const c = resolve(key, usable.slice(0, at + 1), { ...vars, skip: '' }).pop();
        add(c);
      }
    }
  }
}
for (const t of teams) add({ voice: 'lead', style: 'calm', text: `${t}.` });
for (const n of GOALS_WORDS) add({ voice: 'lead', style: 'calm', text: `${n}.` });

process.stdout.write(JSON.stringify([...clips].map(([id, c]) => ({ id, ...c }))));
