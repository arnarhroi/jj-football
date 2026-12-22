// Match commentary: two commentators, played from recorded clips (see lines.js), with subtitles.
// A clip that hasn't loaded yet (slow or no connection) just leaves the subtitle.
import { LINES as L, resolve, clipKey } from './lines.js';
import { loadClip, playClips, stopClips } from '../audio.js';

const BASE = new URL('../../voice/', import.meta.url);
let manifest = null;
const buffers = new Map();

function getManifest() {
  manifest ||= fetch(new URL('manifest.json', BASE)).then((r) => (r.ok ? r.json() : {})).catch(() => { manifest = null; return {}; });
  return manifest;
}

export class Commentator {
  constructor(showCaption) {
    this.show = showCaption;
    this.enabled = true;
    this.voice = true;
    this.busyUntil = 0; this.priority = 0;
    this.last = new Map();
  }

  /**
   * Fetch the clips this match can use: every fixed line, plus both squads' names.
   * Resolves once the opening lines are ready; the rest keep loading behind.
   */
  async prepare(teams, players) {
    if (!this.enabled || !this.voice) return;
    const files = await getManifest();
    const want = (keys) => {
      const clips = new Map();
      for (const key of keys) {
        for (const segs of L[key]) {
          const names = [players, teams];
          const holes = segs.join(' ').match(/\{(player|team)\}/g) || [];
          const list = holes.length ? names[holes[0] === '{team}' ? 1 : 0] : [''];
          for (const n of list) {
            const vars = { player: n, team: n, score: { home: teams[0], hg: 0, away: teams[1], ag: 0 } };
            for (const c of resolve(key, segs, vars)) clips.set(clipKey(c), c);
          }
        }
      }
      return [...clips.keys()];
    };
    const load = async (ids) => {
      // a few at a time, so the game stays smooth
      const queue = ids.filter((id) => files[id] && !buffers.has(files[id]));
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (queue.length) {
          const file = files[queue.pop()];
          const b = await loadClip(new URL(file, BASE));
          if (b) buffers.set(file, b);
        }
      }));
    };
    this.files = files;
    await load(want(['intro', 'introCo', 'kickoff']));
    const rest = Object.keys(L);
    load(want(rest)).then(() => {
      const scores = [];
      for (let g = 0; g <= 15; g++) for (const t of teams) scores.push(...resolve('full', ['{score}'], { score: { home: t, hg: g, away: t, ag: g } }).map(clipKey));
      return load(scores);
    });
  }

  stop() {
    stopClips();
    this.busyUntil = 0; this.priority = 0;
    clearTimeout(this.timer); clearTimeout(this.hideT);
    this.show('');
  }

  get busy() { return performance.now() < this.busyUntil; }

  line(key) {
    const list = L[key];
    let i = (Math.random() * list.length) | 0;
    if (list.length > 1 && i === this.last.get(key)) i = (i + 1) % list.length;
    this.last.set(key, i);
    return list[i];
  }

  /**
   * priority: 0 filler, 1 normal, 2 important, 3 goal. Higher priority interrupts.
   * then: optional [key, vars] spoken by the co-commentator afterwards.
   */
  say(key, vars = {}, priority = 1, then = null) {
    if (!this.enabled) return;
    if (this.busy && priority <= this.priority) return;
    clearTimeout(this.timer);
    const dur = this.speak(key, vars, priority);
    if (then) {
      this.timer = setTimeout(() => this.speak(then[0], then[1] || vars, priority), dur + 250);
      this.busyUntil += 2500;
    }
  }

  speak(key, vars, priority) {
    const clips = resolve(key, this.line(key), vars);
    const text = clips.map((c) => c.text).join(' ');
    const found = clips.map((c) => buffers.get(this.files?.[clipKey(c)]));
    let dur = 700 + text.length * 62;
    if (this.voice && found.every(Boolean)) dur = playClips(found) || dur;
    else stopClips();
    this.priority = priority;
    this.busyUntil = performance.now() + dur;
    this.show(text);
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => this.show(''), dur + 600);
    return dur;
  }
}
