// Commentary script. Every line is a list of segments, and each segment is one recorded clip.
// A {placeholder} must have a segment to itself, so names can be joined to any line.
// After changing lines or squads, rebuild the clips: see tools/voices/make_voices.py.

export const LINES = {
  intro: [
    ['Good evening, and welcome to what promises to be a mouth-watering contest!'],
    ['Under the lights, a full house, and you can feel the electricity!'],
    ['It does not get much bigger than this.', 'Strap yourselves in!'],
  ],
  introCo: [['I\'ve been looking forward to this one all week.'], ['Whoever settles quickest will have the edge, I think.'], ['Quality all over that pitch, mind you.']],
  kickoff: [['And we are underway!'], ['There is the whistle, and away we go!'], ['Here we go then!']],
  restart: [['Back under way.'], ['{team}', 'get us going again.'], ['We restart.', '{score}']],
  touch: [['{player}.'], ['{player},', 'on the ball.'], ['Now,', '{player}.'], ['Good touch there.', '{player}.'], ['{player},', 'looking for options.']],
  attack: [['{player},', 'driving at them now!'], ['Oh, this is promising!', '{player}!'], ['{player},', 'in behind! Danger here!'], ['It is opening up for', '{player}!']],
  shot: [['{player}!', 'Has a crack!'], ['Oh, go on then!'], ['{player},', 'lets fly!'], ['Here is the chance!']],
  goal: [['Goal!', '{player}!', 'Oh, that is sensational!'], ['{player}!', 'What! A! Goal!'], ['Goal!', 'Would you believe it!', '{player}!'], ['{player}!', 'Absolutely unstoppable!']],
  opener: [['{player}', 'breaks the deadlock!'], ['The first goal of the night, and it belongs to', '{player}!']],
  equaliser: [['{player}', 'has levelled it! We are all square!'], ['The equaliser!', '{player}!']],
  ahead: [['{player}', 'puts them in front!'], ['{team}', 'have the lead!', '{player}!']],
  late: [['{player}!', 'So late! Surely that wins it!'], ['Unbelievable!', '{player}!', 'Right at the death!']],
  brace: [['{player}', 'again! That is two for the night!'], ['A second for', '{player}!']],
  hattrick: [['Hat-trick!', '{player}!', 'Take the match ball home!'], ['Three goals!', '{player}', 'has a hat-trick!']],
  owngoal: [['Oh no, it\'s an own goal!', '{player}', 'will not want to see that again.'], ['Disaster! Turned into his own net!']],
  goalCo: [['The goalkeeper had no chance with that.'], ['Look at the composure. Brilliant.'], ['The defending will not please their manager at all.'], ['That is exactly what the supporters came to see.'], ['He picked his spot beautifully.']],
  replay: [['Let\'s see that again.'], ['Another look at it here.'], ['Watch the build-up.']],
  replayCo: [['See how much room he finds. You cannot give him that.'], ['The timing of the strike is perfect.'], ['From this angle, you can see the keeper is beaten all the way.'], ['Great movement, and the finish to match.']],
  save: [['Oh, what a save!', '{player}!'], ['{player}!', 'Magnificent goalkeeping!'], ['Somehow,', '{player}', 'keeps it out!'], ['Safe hands from', '{player}.']],
  parry: [['Parried away!', '{player}!', 'It\'s not over yet!'], ['{player}', 'beats it out!']],
  post: [['Off the woodwork! So, so close!'], ['It crashes off the frame of the goal! Inches!']],
  miss: [['Oh, just wide!'], ['He will be disappointed with that one,', '{player}.'], ['He really should be hitting the target from there.'], ['Into row Z!']],
  block: [['Blocked! Brave defending.'], ['{team}', 'throw bodies in the way.']],
  tackle: [['Oh, that is a crunching tackle!'], ['Won back by', '{team}.'], ['Superbly timed!'], ['{team}', 'snapping into challenges.']],
  corner: [['Corner to', '{team}.'], ['A chance to load the box here.']],
  half: [['And that\'s half time.', '{score}'], ['The referee brings the first half to a close.', '{score}']],
  full: [['It\'s all over!', '{score}'], ['The final whistle! It finishes', '{score}']],
  colour: [['Listen to that noise!'], ['{team}', 'knocking it about nicely here.'], ['End to end stuff, this!'], ['Both managers prowling the technical area.'], ['You just sense there is a goal coming.']],
};

/** Lines delivered with raised voice (and the names inside them). */
export const EXCITED = new Set(['attack', 'shot', 'goal', 'opener', 'equaliser', 'ahead', 'late', 'brace', 'hattrick', 'owngoal', 'save', 'parry', 'post']);

export const GOALS_WORDS = ['nil', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15'];

/** Goal calls: the word "Goal!" and the scorer's name are stretched and shouted. */
export const SHOUTED = new Set(['goal', 'opener', 'equaliser', 'ahead', 'late', 'brace', 'hattrick']);

/** The name a commentator would call a player by. */
export function calledName(n) {
  const parts = n.replace(' (OG)', '').split(' ');
  const last = parts[parts.length - 1];
  // "Júnior", "Neto" or "Pedro" alone would be the wrong thing to shout
  if (/^(júnior|junior|jr\.?|neto|pedro)$/i.test(last)) return parts.join(' ');
  if (parts.length > 2 && /^(van|de|di|da|le|dos)$/i.test(parts[parts.length - 2])) return parts.slice(-2).join(' ');
  return last;
}

/** Turn a line into clips to play: [{ text, style, voice }]. */
export function resolve(key, segments, vars) {
  const voice = key.endsWith('Co') ? 'co' : 'lead';
  const style = EXCITED.has(key) ? 'hot' : 'calm';
  const out = [];
  const add = (text, st = style) => out.push({ text, style: st, voice });
  for (const [i, seg] of segments.entries()) {
    const m = seg.match(/^\{(\w+)\}[.,!]?$/);
    const shout = SHOUTED.has(key) && (seg === 'Goal!' || (m && i <= 1 && m[1] === 'player'));
    if (!m) add(seg, shout ? 'shout' : style);
    else if (m[1] === 'score') {
      const s = vars.score;
      add(`${s.home}.`, 'calm'); add(`${GOALS_WORDS[Math.min(15, s.hg)]}.`, 'calm');
      add(`${s.away}.`, 'calm'); add(`${GOALS_WORDS[Math.min(15, s.ag)]}.`, 'calm');
    } else {
      // one recording per name and delivery: the punctuation follows the delivery
      const st = shout ? 'shout' : style;
      add(`${vars[m[1]]}${st === 'calm' ? '.' : '!'}`, st);
    }
  }
  return out;
}

export const clipKey = (c) => `${c.voice}|${c.style}|${c.text}`;
