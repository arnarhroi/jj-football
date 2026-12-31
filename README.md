# JJ Football ⚽

A swipe-to-shoot football game for mobile phones, built as an installable web app (PWA).
No build step and no dependencies: plain HTML, CSS and JavaScript modules drawing to a canvas.

## Game modes

| Mode | What you do |
| --- | --- |
| **Play Match** | Full 11-a-side matches in **3D** (side-on TV camera, or from behind your team) or **2D** from above; choose on the Play Match screen. Play a **Friendly** between any two teams, a whole **Premier League** season (20 clubs, 19 matchdays, league table), the **Champions League** (16 clubs: groups, then quarter-finals, semis and final) or the **World Cup** (32 of 39 nations). Pick your team on a pitch of player cards, with substitutes and formations, before each match. Knockout draws go to a penalty shoot-out you take yourself. You can also simulate a match instead of playing it. |
| **Practice** | Shoot freely from the penalty spot, the edge of the box or a free-kick position with a wall. Choose no keeper or an Easy, Medium or Hard keeper. |
| **Penalty Cup** | Pick a nation and win a quarter-final, semi-final and final, each decided by a penalty shoot-out. You take your team's penalties and also play in goal for the other side's kicks. Difficulty: Amateur, Pro or World Class. |
| **Target Challenge** | 60 seconds to hit as many targets as you can. Hitting targets in a row builds a combo, and each target hit adds 2 seconds. |
| **Crossbar Challenge** | 10 balls. Hitting the bar is worth 3 points and a post is worth 1. |
| **Free Kick Challenge** | 10 free kicks against a wall and a keeper. Top-corner goals score double. |

## Players and saved progress

Progress is saved automatically in the browser, so you can close the game and carry on days later on the same device.

- Each **player** (tap the 👤 name at the top of the menu) has their own trophies, best scores, Premier League / Champions League / World Cup progress and Penalty Cup run. Sound and vibration settings are shared.
- **New player** gives a fresh start without touching anyone else's progress. Players can be **renamed**, **switched** between and **deleted**.
- **Save code** copies a player's progress as a text code; **Load code** on another phone or computer adds it there as a new player.
- Saves made before players existed are moved into "Player 1" automatically.

Browsers can clear website data: in private/incognito windows it's gone when the window closes, and Safari on iPhone may clear it after about a week without visiting the site. Adding the game to the home screen avoids that, and a save code works as a backup.

Squads use real player names from the 2025-26 season as best known. Transfers will make some of them out of date; they live in `js/match/teams.js` and are easy to edit. There are no official logos or badges.

## Controls

**In a match: joystick and buttons** (default; turn the phone sideways for the best view)
- **Left thumb:** joystick to move and aim.
- **PASS** / **THROUGH** (into the space ahead of a runner) / **SHOOT** (hold for power) / **SPRINT** (hold; double-tap for a skill burst).
- **Without the ball** the buttons become **SWITCH**, **PRESS**, **TACKLE** and **SPRINT**.
- Keyboard: arrows or WASD, J pass, K through, L shoot, Shift sprint.

**In a match: tap and swipe** (choose under Controls on the Play Match screen)
- **Pass:** tap a team-mate. Tap open space to play the ball into it for the nearest team-mate.
- **Shoot:** swipe towards the goal. A faster swipe is a harder shot. Swiping away from goal hoofs the ball upfield.
- **Run:** hold your finger on the pitch; your player (yellow ring) runs towards it. If you let go, they keep dribbling towards goal on their own.
- **Defend:** you control the player nearest the ball, who presses automatically. Swipe to slide tackle, or tap a team-mate to switch to them.

**Broadcast presentation**

- **Intro:** a fly-over of the stadium before kick-off.
- **Goals:** the scorer celebrates (knee slide, spinning jump, aeroplane or dance) and team-mates join in, followed by two slow-motion replays. Tap to skip.
- **Commentary:** two British commentators in a Premier League broadcast style call goals, shots, saves and more, with subtitles. The voices are generated in advance with the [Kokoro](https://github.com/hexgrad/kokoro) neural voice model (Apache-2.0) and played as audio clips, so they sound the same on every phone. Turn commentary off in Settings; with Sound off you get subtitles only.

Players are generic figures with varied faces and hair. They are not likenesses of the real footballers.

**Shooting modes and Penalty Cup**

- **Shoot:** swipe from the ball towards the spot you want to hit. A short swipe keeps the shot low and a long swipe sends it high.
- **Power:** a faster swipe gives a harder shot. Hit it too hard and it can fly over the bar.
- **Curl:** curve your swipe to bend the ball, for example around the wall.
- **Goalkeeping (Penalty Cup):** tap the spot in the goal where you want to dive. You can tap early to guess or tap after the kick to react.

## Run it locally

Any static file server works:

```sh
python3 -m http.server 8000
# open http://localhost:8000 on your computer, or http://<your-computer-ip>:8000 on your phone
```

To install it on a phone, host the folder over HTTPS (GitHub Pages, Netlify and similar hosts work). Then use **Add to Home Screen** in Safari or **Install app** in Chrome. Once installed, the game runs full screen and works offline.

## Code layout

```
index.html            screens and HUD markup
css/style.css         mobile-first UI styles
js/world.js           physics: ball flight, drag, curl, bounces, goal frame and net, keeper, wall, shot solver
js/render.js          canvas renderer: perspective camera, stadium, pitch, players, ball
js/game.js            game loop, swipe input, shot and save logic, effects
js/modes.js           Practice, challenges, Penalty Cup bracket and shoot-out rules
js/audio.js           synthesised sound effects (Web Audio, no audio files)
js/main.js            menus, settings, match/competition screens, players screen
js/storage.js         player profiles saved in localStorage, save codes
js/match/teams.js     clubs, national teams, squads, formations, kits
js/match/engine.js    11-a-side simulation: player AI, passing, tackling, keepers, set pieces
js/match/render.js    top-down (2D) match renderer
js/match/controls.js  joystick and action buttons
js/match/looks.js     generic player appearances
js/teamscreen.js      team selection screen
js/match/models3d.js  procedural 3D footballers (faces, hair, kit)
js/match/cutscene.js  goal celebrations and replays
js/match/commentary.js  plays and subtitles match commentary
js/match/lines.js     the commentary script
voice/                recorded commentary clips (rebuild with tools/voices/make_voices.py)
js/match/render3d.js  3D match renderer (Three.js): stadium, animated players, cameras
js/vendor/            Three.js r170 (MIT licence, see three.LICENSE), bundled so the game works offline
js/match/mode.js      match screen: touch input, HUD, sounds
js/match/competitions.js  league and cup formats, tables, simulated results
sw.js                 service worker for offline play
manifest.webmanifest  PWA manifest
```

## Deploy to Fly.io

`fly.toml` and the `Dockerfile` serve the game with nginx. Fly builds the image on its remote builder, so you don't need Docker installed.

```sh
fly launch --no-deploy --copy-config --name <your-app-name>   # once; skip if the app already exists
fly deploy
```

The game is then live at `https://<your-app-name>.fly.dev`.

### Automatic deploys with GitHub Actions

`.github/workflows/fly-deploy.yml` deploys the game on every push to `main`. You can also run it by hand from the **Actions** tab.

One-time setup:

1. Create a Fly token. For the first deploy, the token must be able to create the app, so use an org token: `fly tokens create org`. After the app exists, an app-only token is enough: `fly tokens create deploy -a jj-football`.
2. In GitHub, go to **Settings → Secrets and variables → Actions** and add a repository secret named `FLY_API_TOKEN` containing the whole token, including the `FlyV1` prefix.
3. Optional: if your Fly organisation isn't `personal`, add a repository variable named `FLY_ORG` with its slug.
