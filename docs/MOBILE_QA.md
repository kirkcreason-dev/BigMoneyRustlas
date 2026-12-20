# Mobile viewport and duel regression checks — 3.2.0

The bug report describes a game embedded in the JCW member arcade. Fixing only the standalone game does not repair the parent iframe's size. The companion `JCWLUNACY` change introduces `game-window.js` and `game-window.css`; its authentication and age checks are untouched.

## Automated checks

`npm run check`: 59 game checks, including saved reload/cylinder purchases before and after Chapter 12, an input-only twelve-chapter campaign with a successful sub-90-second winning duel, attempt resets, won checkpoint persistence, and standalone/embedded viewport events. The original two-hit duel checks still pass. Additional coverage includes rematch records, progress isolation, quick reloads, counterattacks, camera framing and checkpoint backtracking.

In the site repository: `node --test tests/game-window.test.mjs` checks visible viewport size/offset, rotation, body locking, reopening, and scroll/style restoration.

## Browser checks

Tested the real game renderer/CSS inside a local reproduction of the site's overlay using its actual new viewport controller and stylesheet. The fixture uses an isolated save key and a stationary first frame for repeatable layout checks. A simulated VisualViewport sends independent height/offset changes to reproduce expanded browser chrome. Measurements inspect all ten control rectangles, minimum 64px targets, pairwise overlap, canvas size, and iframe bounds.

| Layout | Visible parent | Game iframe | Playfield | Result |
| --- | --- | --- | --- | --- |
| Portrait | 430 × 832 | 430 × 784 | 430 × 385 | 10 controls, no clipping/overlap |
| Portrait, expanded chrome | 430 × 732, top offset 35 | 430 × 684 | 430 × 285 | 10 controls, no clipping/overlap |
| Small portrait, expanded chrome | 320 × 468, top offset 35 | 320 × 420 | 320 × 120 | 10 controls, no clipping/overlap |
| Compact landscape, expanded chrome | 667 × 275, top offset 35 | 619 × 275 | 619 × 123 | 10 controls, no clipping/overlap |
| Narrow landscape | 568 × 320 | 520 × 320 | 520 × 168 | 10 controls, no clipping/overlap |
| Landscape | 740 × 320 | 692 × 320 | 692 × 168 | 10 controls, no clipping/overlap |
| Single-row breakpoint | 808 × 344 | 760 × 344 | 760 × 242 | 10 controls, no clipping/overlap |
| Landscape | 844 × 390 | 796 × 390 | 796 × 288 | 10 controls, no clipping/overlap |
| Wide landscape | 927 × 340 | 879 × 340 | 879 × 238 | 10 controls, no clipping/overlap |
| Compact landscape, expanded chrome | 750 × 269, top offset 35 | 702 × 269 | 702 × 117 | 10 controls, no clipping/overlap |
| Portrait tablet | 768 × 1024 | 768 × 976 | 768 × 576 | 10 controls, no clipping/overlap |

Browser review also covered the rematch board, pause and retry, Chips’ aim line and the gold reload zone. On an isolated save, Hair trigger reduced the displayed shot interval from 0.22 to 0.18 seconds and charged 180 gold while retaining eight rounds and a 0.78-second reload. The artwork comparison matched 155 crops and built all eight terrain tiles. The standalone HTML ran over the local server, including a saloon rematch.

Also exercised rotation while open, closing/reopening from a scrolled page, and the game's local browser startup. The owner-supplied `audio/theme.m4a` remains in the build and packages.

These are desktop-browser viewport simulations, not a claim of physical iPhone Safari testing. Before a broad mobile release, open the member arcade on an iPhone, expand/collapse Safari's bars, rotate both directions, return from another app, close/reopen the game, and exercise simultaneous move/jump/fire touches.
