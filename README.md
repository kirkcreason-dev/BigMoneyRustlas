# Big Money Rustlas — The First Official Video Game

A twelve-chapter illustrated Western action platformer. Play Sugar Wolf, reclaim Mud Bug, learn the pimp hand, and confront Big Baby Chips.

## Play and build

Requires Node.js 20 or newer for development. No package dependencies or install step.

- `npm start` opens a local server at http://localhost:4173 (open that address in your browser).
- `npm run check` checks syntax and runs the game tests.
- `npm run build` creates `dist/`, ready for static hosting, plus `dist/BigMoneyRustlas.html`, a self-contained edition with embedded art, fonts, and audio.

Publish the contents of `dist/` for the web edition. The single HTML edition is designed to open directly in a browser. Browsers may handle save persistence differently for local files; the hosted edition has a stable save origin.

## The game

- CREASO·NORSE studio intro, supplied logo on loading/title/credits screens, keyboard/touch skip and replay.

- Twelve authored chapters, optional elevated routes, three lost badges in each chapter, and checkpoint wells.
- Four boss fights with attack warnings and recovery windows. Chips has a second, enraged phase.
- Six-shot revolver, automatic reloads, dodge rolls, variable-height jumping, elastic slaps with matching long-range hits, projectile returns, and an eight-pose pimp-hand atlas plus three supernatural extension/recoil poses.
- 60 persistent discoveries with original dialogue, film callbacks, a Hack Benjamin cameo, and a completion reward.
- 18 permanent upgrades bought using earned gold. Three difficulty settings. Chapter replay, records, journal, save/continue, pause, and credits.
- Original poster styling throughout: red-and-gold title, weathered paper menus, blue skies, orange desert, matching film costumes, and 23 generated art sheets/backdrops plus the supplied studio logo.
- The supplied `audio/theme.m4a` as looping gameplay music, 46 original sound assets, and scene ambience.
- Keyboard, touch controls, and standard gamepad mappings. Reduced screen effects and separate sound/music settings.

The campaign adapts the film into an arcade route. Boss attack patterns, platform routes, side encounters, jokes, and many props are original game inventions. It is not a scene-by-scene recreation.

## New in version 3.3.0

- **Chips’ Crooked Deck** adds a hidden red card to each chapter. Turn the cards over to find out how Chips won the deed. Chapter select marks missing cards. The Trail secrets book has a clue for every card, revealed stories and a puzzle. The original 48 discoveries still earn the Marshal star.
- **Hack’s Double Deal** opens three matching tables at 1, 6 and 12 cards. First wins pay 25, 50 and 100 gold. Each table keeps your personal best. Play from the main menu or pause without losing your checkpoint.
- **30 trail hazards** include barricades, runaway wagon wheels, powder kegs and hanging anvils. Each one has a counter in the slap-only chapter or can be avoided. All four boss approaches and arenas stay clear.
- **Two new landscapes** put the vault under the Hatchetman in chapter 5 and a moonlit boot-shaped weather vane on Burial Road in chapter 8. See the [art and gameplay notes](docs/CROOKED_DECK.md).

## New in version 3.2.0

- **Boss rematches** unlock as you reach chapters 4, 6, 9 and 12. Enter from Chapter select or Practice boss. Keep a personal best per boss and difficulty. Practice leaves your campaign checkpoint, gold, bounties and site awards untouched.
- **Quick reload** gives you one try per reload. Press R, LB or Reload as the meter crosses gold to refill instantly. A miss takes the usual time. Roll through a shot for a Close Call and 14 base High Noon charge once per roll.
- **Showdowns** keep both fighters in frame. Stank’s armored rush leads into a marked leap and shockwave. Poot retreats as he fires and sneaks a fourth low shot into his late sweep. Return Tank’s rounds or strike between volleys. Blue armor stops ordinary rounds. Green signals an opening. Shots fired on cue stay valid in flight.
- **Chips** still wins in two hits. Aim lines forecast his locked shot or spread. His borrowed six-shooter has a fixed 0.65-second reload. The 90-second bounty is optional and only counts the winning attempt.
- **Trail and store** show checkpoint markers, route progress, active ammunition and reload time. Backtracking preserves your furthest well. Slide your thumb between directions while shooting. The mobile layout follows toolbar and rotation changes.
- Preparing one sprite sheet at a time reduces temporary image memory. The offline edition uses local image URLs for the title and ending backgrounds.

## Theme music in version 3.1.2

The owner-selected `audio/theme.m4a` is now the main gameplay music. It loops at its original speed, resumes after pausing, follows Music on/off and volume, and ducks briefly for important effects. Settings > Test music plays a preview of this exact recording. The theme is copied into the web export and embedded in the offline edition; both source/full ZIPs include the original file. The synthesized guitar score is only a fallback if the theme cannot be decoded.

## Mobile screen fix in version 3.1.1

The canvas now matches the actual play area instead of forcing a 16:9 image into every phone layout. Portrait fills the available space with a closer camera; landscape shows more of the trail. Sprites keep uniform proportions. Rotation, browser chrome resizing, and touch-control changes update the canvas and camera immediately.

Mobile status panels no longer overlap. Controls account for safe-area insets, compact button icons fit inside their frames, and landscape hints sit above the buttons. Existing JCW membership and badge integration remains in place.

## New in version 3.1

Large, original brass-and-leather game buttons replace the small touch circles. Revolver, hand, spur-boot, cylinder and direction icons stay crisp at any size. Every gameplay touch target is at least 64 × 64 CSS pixels; Shoot and Jump grow to 80 × 80 on wide phones. Portrait and compact landscape layouts use two thumb clusters with separate utility controls. The playfield reserves room above the controls.

High Noon has a dedicated charge button, and Shoot, Slap and Dodge show readiness directly on their buttons. Menu actions are larger too. Browser checks at 320 × 568, 390 × 844, 667 × 375 and 844 × 390 found no overlapping gameplay buttons; training still hides gun controls. See `src/controls.css`.

## New in version 3.0

- Twelve chapters across three story acts. Four new routes connect Chips’ toll depot, the Hatchetman cellar, the burial road, and Sugar’s return. Older travel chapters are 2,200 units longer with more patrols and another checkpoint.
- 54 fresh illustrated frames: wells, exits, gold stashes, pickups, discovery objects, equipment, a six-frame Sugar walk cycle, the original masked Foot, and gunfighter poses for Poot and Chips. Poot uses a revolver; axe raiders replace pie throwers. Moving gunfire keeps Sugar’s legs animated.
- 18 permanent upgrades, three times the previous store, with actual effects on ammunition, firing, movement, healing, parries, loot and High Noon. All equipment bonuses and High Noon are suspended during the final duel.
- Chips is a fast two-hit pistol duel on every difficulty. Aim locks before the shot. Fire during his attack/reload opening, move on the warning, and dodge the incoming rounds. His second phase draws faster. Each bullet deals one hit; the elastic slap cannot damage him.
- 48 persistent secrets with original jokes around the authorized characters and props; 36 gold stashes, 36 bounties and 36 lost badges. Three bounties per chapter pay once after completion.
- Darker playfields, clearer act labels and chapter outcomes, cached prop sprites, and a music preview in Settings.

Version-2 saves migrate their chapter records, unlocked progress, bounties and checkpoints to the expanded route. Existing discovery IDs stay stable. Checkpoint saves retain upgraded stash payouts. The complete build and art prompts are documented in `docs/FRONTIER.md` and `docs/FRONTIER_ART.md`.

The version-2.5 High Noon burst remains: earn charge through combat and exploration, then press Q, controller RB, or the gold meter for faster shots and stronger slaps. Its base duration is five seconds, seven with Long Shadow. The earlier release notes remain in `docs/SHOWDOWN.md`.

## Refinements in version 2.4

Short taps on fire, slap, and dodge are remembered for 120 ms so an almost-ready action does not swallow your input. Dodge commits to its starting direction. Readiness meters, live score/combo timing, contact rings, and chapter streak/parry totals make fights easier to read. Health packs wait until you need healing; restart asks before discarding the current run. Slap-only chapters hide gun controls and use matching instructions.

Checkpoint saves retain earned score, best streak, parry totals, and defeated bosses. Old version-2 saves still load. Fatal hits cannot collect a health pack, trigger a checkpoint, or finish a chapter in the same frame. Reduced-motion preferences also suppress camera shake, impact accents, and invulnerability flicker.

Artwork preparation caches shared crops across animation aliases. Terrain and backgrounds are cached at their playfield size; canvas backing resolution is capped at 1920×1080, and the game avoids duplicate drawing between simulation steps. The HUD updates at 20 Hz between encounters and follows the simulation during reloads and boss fights. Progress bars use transforms. Run `tests/render-browser.html` through the local server to compare all crops and measure preparation time. See `docs/QUALITY.md` for checks and limitations.

## Studio intro

The owner-supplied CREASO·NORSE logo opens a 6.1-second studio/title sequence. Skip with its button, Enter, Space or Escape; replay by clicking the title-footer logo or Replay intro in Credits. The logo is copied unchanged and embedded in the offline build. Reduced-motion preferences remove the movement/fades. The intro is visual and does not require audio autoplay.

## Controls

| Action | Keyboard | Standard controller |
|---|---|---|
| Move | A/D or arrows | Left stick / D-pad |
| Jump (hold for height) | Space / W / Up | A |
| Shoot | J / X | X / RT |
| Pimp hand / return projectiles | K / C | Y |
| High Noon | Q / gold HUD button | RB |
| Reload | R | LB |
| Dodge | Shift | B |
| Inspect | E | LT |
| Bow / drop through platforms | S / Down | D-pad down |
| Pause | Esc / P | Start |

Touch buttons appear automatically on touch devices, or can be enabled in Settings. Landscape gives more room to play.

## Project layout

`src/core.js` contains browser-independent gameplay; `src/secrets.js` contains discoveries; `src/assets.js` defines sprite frames and visual assets. `game.js` handles rendering, menus, input, and saves. `src/audio.js` manages the sound mix and score; `sound/` holds 46 original WAV assets. `art/` contains the new PNG assets. `scripts/build.mjs` exports only the current game's allowlisted files.

The inherited `img/` directory and other files in `audio/` are retained as source history and are **not loaded or included in the export**. The explicitly selected `audio/theme.m4a` is the sole exception. Do not use those directories as the release asset list.

## Validation

74 automated tests cover an input-only playthrough of all twelve chapters with earned upgrades, platform and gap reachability, all 60 secrets, hazard counters and checkpoints, matching tables and first-win gold, rematch isolation, boss camera framing, quick reloads, close calls, ammunition, parrying, elastic reach and one-hit-per-swing timing, collision, boss patterns, death/checkpoint recovery, save validation, rewards, purchases, stashes, High Noon duration and melee restrictions, bounty persistence, audio file integrity, cue timing, and volume settings. Browser review covers the illustrated title/story screens, gameplay and controls, pause/settings, clean sprite boundaries, and portrait/landscape layouts. Physical controller and real phone testing remain outstanding.

## Art and authorization

See `docs/OG_STYLE.md` for the current style references and exact built-in ImageGen prompts. The bundled Rye font uses SIL OFL 1.1 (`fonts/OFL.txt`). See `docs/ART_AND_RIGHTS.md` for the asset manifest, generation directions, user-confirmed scope, and film research notes. The supplied theme recording is included at the owner’s explicit direction. No guest-performer portrait or band logo is added. See `docs/SOUND_DESIGN.md` for sound design and mix validation.

## Full ZIP and sound design

After `npm run build`, run `python3 scripts/package-release.py` for full-game and source ZIPs in `dist/packages/`. The packager and optional `python3 scripts/design-sounds.py` regeneration step need Python 3 and use only its standard library. Settings has independent effects/music volume sliders and a **Test sounds** preview.

## Mobile and duel fixes in version 3.1.3

The standalone game follows the browser’s visible viewport. The embedded game follows its iframe. Short portrait screens use a compact status area while retaining 64px controls. The companion JCWLUNACY change fits the shared game window to Safari’s visible viewport, restores page position after closing, and reserves a separate return bar (a side rail in short landscape). Membership checks remain unchanged.

Chapter 12 explicitly identifies its borrowed six-shooter: six rounds, a 0.65-second reload, and two hits to lose. Purchases remain owned and apply in other chapters. The optional 90-second bounty measures each duel attempt from Chips activating until his defeat. You can still finish the game after 90 seconds. See [mobile verification](docs/MOBILE_QA.md).
