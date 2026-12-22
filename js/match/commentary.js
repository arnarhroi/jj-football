// Match commentary: two voices using the phone's built-in speech synthesis, with subtitles.
// All lines are written here; nothing is sent anywhere by this code.

const L = {
  intro: [
    'Good evening and welcome! It\'s {home} against {away}, and what an atmosphere.',
    'A packed house tonight for {home} versus {away}. You can feel the anticipation.',
    'The teams are out. {home} and {away}. This should be a cracker.',
  ],
  introCo: ['I\'ve been looking forward to this one all week.', 'Whoever settles quickest will have the edge, I think.', 'Keep an eye on {star}. Real quality.'],
  kickoff: ['And we are under way!', 'The referee blows, and off we go.', 'Here we go then.'],
  restart: ['Back under way.', '{team} get us going again.', 'We restart. {score}.'],
  touch: ['{player}.', '{player} on the ball.', 'Here\'s {player}.', 'Now {player}.', 'Good touch from {player}.', '{player}, looking for options.', 'Into {player}.'],
  attack: ['{player} is driving forward!', 'This looks promising for {team}.', '{player} in a dangerous area!', 'Space for {player} here!'],
  shot: ['{player} shoots!', 'He has a go!', 'Oh, {player} lets fly!', 'Here\'s the strike!'],
  goal: ['GOAL! {player}! What a finish!', 'It\'s in! {player} scores for {team}!', 'GOAL! Oh, that is magnificent from {player}!', '{player}! Right into the back of the net!'],
  opener: ['{player} breaks the deadlock! {team} lead!', 'The first goal of the night, and it belongs to {player}!'],
  equaliser: ['{player} has levelled it! We are all square!', 'The equaliser! {player} drags {team} back into it!'],
  ahead: ['{player} puts {team} in front!', '{team} have the lead, thanks to {player}!'],
  late: ['{player}! So late! Surely that wins it!', 'Unbelievable! {player}, right at the death!'],
  brace: ['{player} again! That is two for the night!', 'A second for {player}, who is having some game!'],
  hattrick: ['HAT-TRICK! {player}! Take the match ball home!', 'Three goals! {player} has a hat-trick!'],
  owngoal: ['Oh no, it\'s an own goal! {player} will not want to see that again.', 'Disaster! {player} has turned it into his own net.'],
  goalCo: ['The goalkeeper had no chance with that.', 'Look at the composure. Brilliant.', 'The defending will not please their manager at all.', 'That is exactly what the supporters came to see.', 'He picked his spot beautifully.'],
  replay: ['Let\'s see that again.', 'Another look at it here.', 'Watch the build-up.'],
  replayCo: ['See how much room he finds. You cannot give him that.', 'The timing of the strike is perfect.', 'From this angle, you see the keeper is beaten all the way.', 'Great movement, and the finish to match.'],
  save: ['Saved! Great hands from {player}!', '{player} is equal to it!', 'What a stop by {player}!', 'Comfortable for {player}.'],
  parry: ['Parried away by {player}! Not over yet!', '{player} beats it out!'],
  post: ['Off the woodwork! Inches away!', 'It hits the frame of the goal! So close!'],
  miss: ['Wide of the target.', 'Just off line from {player}.', 'He\'ll feel he should have hit the target.', 'That one is into the crowd.'],
  block: ['Blocked! Brave defending.', '{team} throw bodies in the way.'],
  tackle: ['Strong tackle!', 'Won back by {team}.', 'Lovely piece of defending.', '{team} nick it.'],
  corner: ['Corner to {team}.', 'A chance to load the box for {team}.'],
  half: ['And that\'s half time. {score}.', 'The referee brings the first half to a close. {score}.'],
  full: ['It\'s all over! {score}.', 'The final whistle! It finishes {score}.'],
  colour: ['The noise in here is tremendous.', '{team} seeing plenty of the ball at the moment.', 'It\'s an intriguing contest, this.', 'Both managers on their feet on the touchline.', 'You sense the next goal will be crucial.'],
};

export class Commentator {
  constructor(showCaption) {
    this.show = showCaption;
    this.enabled = true;
    this.voice = true;
    this.synth = window.speechSynthesis || null;
    this.voices = [];
    this.busyUntil = 0; this.priority = 0;
    this.last = new Map();
    const load = () => {
      const en = this.synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
      // prefer natural-sounding British voices where the device has them
      const rank = (v) => (/en[-_]GB/i.test(v.lang) ? 4 : 0) + (/natural|enhanced|premium|neural/i.test(v.name) ? 3 : 0)
        + (/daniel|arthur|ryan|george|thomas|google uk english male/i.test(v.name) ? 2 : 0) - (/compact|eloquence|zarvox|bells|trinoids|albert|jester|whisper/i.test(v.name) ? 8 : 0);
      this.voices = en.sort((a, b) => rank(b) - rank(a));
    };
    if (this.synth) { load(); this.synth.addEventListener?.('voiceschanged', load); }
  }

  /** Call from a tap: some phones only allow speech that was started by one. */
  unlock() {
    if (!this.synth || !this.voice) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    this.synth.speak(u);
  }

  stop() {
    this.synth?.cancel();
    this.busyUntil = 0; this.priority = 0;
    clearTimeout(this.timer); clearTimeout(this.hideT);
    this.show('');
  }

  get busy() { return performance.now() < this.busyUntil; }

  line(key, vars) {
    const list = L[key];
    let i = (Math.random() * list.length) | 0;
    if (list.length > 1 && i === this.last.get(key)) i = (i + 1) % list.length;
    this.last.set(key, i);
    return list[i].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  }

  /**
   * priority: 0 filler, 1 normal, 2 important, 3 goal. Higher priority interrupts.
   * then: optional [key, vars] spoken by the co-commentator afterwards.
   */
  say(key, vars = {}, priority = 1, then = null) {
    if (!this.enabled) return;
    if (this.busy && priority <= this.priority) return;
    clearTimeout(this.timer);
    const text = this.line(key, vars);
    const dur = this.speak(text, priority, false);
    if (then) {
      this.timer = setTimeout(() => this.speak(this.line(then[0], then[1] || vars), priority, true), dur + 150);
      this.busyUntil += 2500;
    }
  }

  speak(text, priority, second) {
    const dur = 700 + text.length * 62;
    this.priority = priority;
    this.busyUntil = performance.now() + dur;
    this.show(text);
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => this.show(''), dur + 600);
    if (this.synth && this.voice) {
      this.synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = this.voices[second && this.voices.length > 1 ? 1 : 0];
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
      u.rate = priority === 3 && !second ? 1.12 : 1.04;
      u.pitch = second ? 0.82 : priority === 3 ? 1.3 : priority === 2 ? 1.12 : 1;
      u.volume = priority === 0 ? 0.8 : 1;
      this.synth.speak(u);
    }
    return dur;
  }
}
