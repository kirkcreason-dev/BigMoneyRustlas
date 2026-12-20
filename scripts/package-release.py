"""Bundle the playable edition and its complete allowlisted source (Python 3)."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse, json, shutil

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--output',type=Path,default=root/'dist/packages');args=parser.parse_args()
out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)
allowed=['README.md','index.html','game.js','style.css','icon.svg','package.json','package-lock.json','.gitignore','src','scripts','tests','docs','art','sound','fonts','audio/theme.m4a']
files=[]
for name in allowed:
 p=root/name
 files.extend(f for f in sorted(p.rglob('*')) if f.is_file() and '__pycache__' not in f.parts) if p.is_dir() else files.append(p)
html=root/'dist/BigMoneyRustlas.html'
if not html.is_file():raise SystemExit('Run npm run build first.')
shutil.copy2(html,out/'BigMoneyRustlas.html')
version=json.loads((root/'package.json').read_text())['version']
readme=f'''BIG MONEY RUSTLAS — FULL GAME PACKAGE — VERSION {version}

Open BigMoneyRustlas.html in a modern browser to play. Images, font, all 46 original sounds and the supplied theme.m4a are embedded. If local-file saving is restricted, use the local server below.
Direct local-file launching has not been browser-tested here.

SOURCE / LOCAL SERVER
Source contains the game, original art and audio, documentation, tests and build scripts.
Requires Node.js 20+; no package install is needed.
From Source: npm start (then open http://localhost:4173/)
             npm run check
             npm run build
Optional: Python 3 regenerates sounds and packages ZIPs with its standard library.

CONTROLS
A/D or arrows: move. Space: jump (hold for height). J: fire. K: pimp hand.
Shift: dodge. Q: High Noon (RB on controller, or tap the gold meter).
R: reload. E: inspect. Esc: pause. Touch controls appear automatically.
The game uses brass-and-leather buttons, at least 64 x 64 pixels,
with larger Shoot/Jump controls, readiness bars, and a dedicated High Noon button.
Portrait and landscape layouts reserve a separate control area below the playfield.
Version 3.1.1 fills the mobile play area, follows rotation and browser resizing,
keeps status panels separate, and fits compact icons within their buttons.
Version 3.1.3 follows the visible mobile viewport, including toolbar changes and
rotation. The member site also reserves a separate, unobstructed game window.
Sanchez’s training uses the pimp hand; Sugar then learns to draw with his other hand.

NEW IN 3.3
Find a red playing card in each chapter. Open Trail secrets for a clue and
turn over your cards to catch Chips cheating. The original 48 secrets still
earn the Marshal star. Complete the deck for a gold chip dodge trail.
Hack’s Double Deal opens at 1, 6 and 12 cards. Match pairs for a one-time
gold prize per table. Replay to improve your best turn count.
Smash red boards, slap wheels back at the gang and lead enemies under anvils.
Shoot powder kegs to light the fuse or slap them to disarm them.
Look for the new saloon cellar and burial ground. See Source/docs/CROOKED_DECK.md.

NEW IN 3.2
Select Boss rematches to practice any unlocked boss and chase your best time
on each difficulty. Your campaign checkpoint, gold and rewards stay intact.
Tap Reload once in the gold zone for an instant refill. A miss costs no extra time.
Roll through shots for High Noon charge. The final duel uses a fixed pistol.
Blue armor blocks ordinary rounds. Strike on green. The progress bar marks wells.

FRONTIER EXPANSION
12 chapters across three acts. Longer roads, more patrols, clearer story progression.
60 discoveries, 36 gold stashes, 36 optional bounties, 36 lost sheriff badges.
18 permanent store upgrades. 54 fresh illustrated prop and character frames.
Six-frame walking cycle, new original masked Foot design, gunfighter Poot and Chips.
Darker playfields, detailed wells/exits, new pickups, equipment and discovery props.
Chips’ finale is a fast pistol duel: two hits kill, on every difficulty. Read his aim,
dodge his rounds, and shoot during the reload. Gear and High Noon are suspended. Your purchases remain owned.
The optional 90-second bounty times each duel attempt; failed attempts and the
approach do not count, and exceeding 90 seconds does not end the game.
Version-2 saves migrate to the expanded route; upgraded loot survives checkpoints.
See Source/docs/FRONTIER.md and Source/docs/FRONTIER_ART.md.

INTRO, STYLE AND SOUND
The supplied CREASO·NORSE logo opens the skippable/replayable studio intro.
Original poster colors and costumes remain. The studio logo is unchanged.
The supplied audio/theme.m4a plays as the looping gameplay theme.
46 synthesized sound assets and scene ambience remain.
Settings > Test music previews the supplied theme. Effects and music have separate volumes.
The owner explicitly selected audio/theme.m4a for this release.
Other inherited film-image and soundtrack files remain excluded.
Rye font uses SIL Open Font License; see Source/fonts/OFL.txt.

VALIDATION
74 automated checks pass, including an input-only campaign playthrough, all gaps/shelves,
all discoveries, upgrades, migration, two-hit duel restrictions and audio regressions.
Browser checks cover sprite crops, audio output/mute/pause, and phone-sized layouts.
Physical phone/controller testing and subjective listening remain to be done.
Asset scope: Source/docs/ART_AND_RIGHTS.md. No independent legal clearance is claimed.

REPOSITORY
https://github.com/kirkcreason-dev/BigMoneyRustlas
Member arcade: https://jcwlunacy.net/#games
'''
for filename,prefix,full in [('BigMoneyRustlas-source.zip','BigMoneyRustlas',False),('BigMoneyRustlas-Full.zip','Source',True)]:
 target=out/filename;tmp=out/(filename+'.tmp')
 with ZipFile(tmp,'w',ZIP_DEFLATED,compresslevel=6) as z:
  if full:z.write(html,'BigMoneyRustlas.html');z.writestr('README-FIRST.txt',readme)
  for f in files:z.write(f,Path(prefix)/f.relative_to(root))
 with ZipFile(tmp) as z:
  assert z.testzip() is None
  assert z.read(prefix+'/audio/theme.m4a')==(root/'audio/theme.m4a').read_bytes()
  assert sum(name.startswith(prefix+'/sound/') and name.endswith('.wav') for name in z.namelist())==46
 tmp.replace(target)
 print(f'{target.name}: {target.stat().st_size/1048576:.1f} MB; verified')
(out/'START-HERE.md').write_text(f'# Big Money Rustlas — version {version}\n\n'+readme[readme.index('Open BigMoneyRustlas.html'):])
