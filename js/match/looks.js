// How each player looks (generic faces, not likenesses). Shared by the 3D models and the team cards.
export const SKINS = ['#f3cdb0', '#e5b48c', '#c98f66', '#a06a45', '#7a4a2d', '#573420'];
const HAIRS = ['#1b120b', '#2e1d10', '#4a2e18', '#7a5128', '#b98c4e', '#101010'];
const STYLES = ['short', 'buzz', 'crop', 'curly', 'long', 'bun', 'quiff', 'bald'];

/** Stable pseudo-random numbers per player, so someone looks the same every match. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
}

export function lookFor(p) {
  const r = seeded(`${p.name}#${p.num}`);
  const pick = (a) => a[(r() * a.length) | 0];
  const skin = pick(SKINS), style = pick(STYLES);
  return {
    skin, style,
    hair: SKINS.indexOf(skin) > 3 ? HAIRS[r() < 0.5 ? 0 : 5] : pick(HAIRS),
    beard: r() < 0.35,
    height: 0.95 + r() * 0.1,
    build: 0.94 + r() * 0.12,
    boot: pick(['#161616', '#f4f4f4', '#e8ff3a', '#ff4d6d', '#2ec5ff']),
  };
}
