import { fitGameViewport } from './src/viewport.js?v=3.3.0';
import { SoundEngine } from './src/audio.js?v=3.3.0';
import { Game, RELOAD_ZONE, gunStats, startRematch, recordRematch, BOUNTIES, bountyProgress, SLAP_DURATION, slapPose, slapReach, CHAPTERS, ENEMIES, BOSSES, UPGRADES, DIFFICULTIES, WIDTH, HEIGHT, FLOOR, clamp, defaultSave, sanitizeSave, settleRun, purchase } from './src/core.js?v=3.3.0';

import { DECK, TABLES, makeDeal, turnCard, clearMiss, bankDeal, deckCount, marshalEarned, claimDiscovery } from './src/deal.js?v=3.3.0';
import { SECRETS } from './src/secrets.js?v=3.3.0';
import { ASSETS, FRAMES, backgroundUrl } from './src/assets.js?v=3.3.0';
import { canvasSize, prepareArtwork, prepareScenery } from './src/presentation.js?v=3.3.0';

const $=id=>document.getElementById(id), canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false});
fitGameViewport(window, $('app'));
$('app').style.setProperty('--zone-start',RELOAD_ZONE.start*100+'%');
$('app').style.setProperty('--zone-end',RELOAD_ZONE.end*100+'%');
let sceneWidth=WIDTH;
const SAVE_KEY='rustlas_save_v2';
let save=defaultSave(),storageOK=true,game=null,mode='loading',menuReturn='home',lastTime=0,accumulator=0,toastTimer,introTimers=[],assetsReady=false;
const crops={},spriteViews={},keys=new Set(),touchHeld=new Set(),edges={},previousPad={},holdPointers=new Map();
let touchDevice=matchMedia('(pointer:coarse)').matches,padConnected=false,hudCache={};
let scenery={backgrounds:{},tiles:{}},lastHudTime=0;
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const effectsEnabled=()=>save.settings.motion&&!motionPreference.matches;
const hudElements=Object.fromEntries([...document.querySelectorAll('#hud [id],#touch [id]')].map(el=>[el.id,el]));
const atmosphere=ctx.createLinearGradient(0,0,0,HEIGHT);
atmosphere.addColorStop(0,'#1a100608');atmosphere.addColorStop(.6,'#1a100600');atmosphere.addColorStop(1,'#1a100666');
try { const raw=localStorage.getItem(SAVE_KEY)||localStorage.getItem('rustlas_save_v1');save=sanitizeSave(raw?JSON.parse(raw):null); } catch {storageOK=false;}
function persist(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));}catch{if(storageOK)toast('Saving is unavailable in this browser. Keep this tab open to continue.');storageOK=false;}}
/* jcwlunacy.net bridge: when the game runs inside the JCW Lunacy site, progress is
   handed to the page so the site can award badges. Does nothing when played on its own. */
function siteReport(ev,extra={}){
  try{
    if(window.parent===window)return;
    // Keep the member site's original 48-secret Marshal award independent of the new deck.
    const best=Object.values(save.best),cards=deckCount(save.secrets);
    const summary={cleared:best.length,beaten:!!save.beaten,badges:best.reduce((n,b)=>n+(b.relics||0),0),threeStar:best.filter(b=>b.relics>=3).length,
      clean:best.filter(b=>b.clean).length,secrets:save.secrets.length-cards,secretsTotal:SECRETS.length-DECK.length,cards,cardsTotal:DECK.length,chapters:CHAPTERS.length,items:Object.values(save.items).filter(Boolean).length,itemsTotal:UPGRADES.length,gold:save.coins,
      bosses:CHAPTERS.map((c,i)=>c.boss&&save.best[i+1]?c.boss:null).filter(Boolean)};
    window.parent.postMessage({type:'jcw-game',game:'bmr',v:1,ev,summary,...extra},'*');
  }catch{}
}
function saveRun(){if(game&&!game.complete&&!game.arenaOnly){save.run=game.snapshot();persist();}}
function toast(message,duration=3200){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),duration);}
function fmtTime(n){return `${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`;}
function hintText(text){return touchDevice||save.settings.touch?text.replace('A / D to move · SPACE to jump','Arrows to move · JUMP to leap').replace('Hold J to fire · R to reload · K to slap','Hold FIRE · ↻ to reload · SLAP to strike').replace('SHIFT to dodge','DODGE to roll').replace('K returns','SLAP returns').replace('J / K','FIRE / SLAP').replace('press Q','tap HIGH NOON').replace('K / slap','SLAP').replace('K ·','SLAP ·').replace('E ·','LOOK ·'):text;}
function clearInput(){keys.clear();touchHeld.clear();for(const key of Object.keys(edges))delete edges[key];holdPointers.clear();document.querySelectorAll('#touch .pressed,#noon-button.pressed').forEach(b=>b.classList.remove('pressed'));const pad=[...(navigator.getGamepads?.()||[])].find(p=>p?.connected);for(const i of [0,1,4,5,6,9])previousPad[i]=!!pad?.buttons[i]?.pressed;menuPadDown=[0,1,9].some(i=>pad?.buttons[i]?.pressed);}

const audio=new SoundEngine(()=>save.settings,()=>game,()=>mode==='playing');

const btn=(label,action,kind='secondary',extra='')=>`<button class="${kind}" data-action="${action}" ${extra}>${label}</button>`;
const header=(eyebrow,title,sub='',right='')=>`<div class="panel-header"><div class="panel-heading"><span class="eyebrow">${eyebrow}</span><h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>${right||btn('← Back','home','text-button')}</div>`;
const balance=()=>`<div class="balance"><small>YOUR GOLD</small>◈ ${save.coins}</div>`;
function show(html,nextMode){
  clearTimeout(missTimer);currentDeal=null;
  for(const timer of introTimers)clearTimeout(timer);introTimers=[];
  mode=nextMode;clearInput();accumulator=0;$('menu').innerHTML=html;$('menu').scrollTop=0;$('menu').setAttribute('aria-label',nextMode==='playing'?'Game':nextMode+' menu');
  if(game)for(const key of ['jumpBuffer','rollBuffer','slapBuffer','fireBuffer'])game.player[key]=0;
  for(const cv of $('menu').querySelectorAll('[data-portrait]')){const name=cv.dataset.portrait,r=crops[name];if(spriteViews[name]&&r){const c=cv.getContext('2d'),h=570,w=h*r.w/r.h;const view=spriteViews[name],scale=h/r.h;c.drawImage(view,0,0,view.width,view.height,(480-w)/2-2*scale,600-h-2*scale,w+4*scale,h+4*scale);}}
  for(const cv of $('menu').querySelectorAll('[data-item-art]')){const view=spriteViews[cv.dataset.itemArt];if(view){const scale=Math.min(144/view.width,110/view.height);cv.getContext('2d').drawImage(view,(160-view.width*scale)/2,(120-view.height*scale)/2,view.width*scale,view.height*scale);}}
  const playing=mode==='playing';document.body.classList.toggle('game-playing',playing);$('hud').hidden=!playing;$('touch').hidden=!playing||!(touchDevice||save.settings.touch);$('hint').hidden=!playing;
  document.body.classList.toggle('touch-mode',touchDevice||save.settings.touch);
  if(!playing){clearTimeout(toastTimer);$('toast').classList.remove('show');}
  if(playing){audio.musicPlay();$('hint').textContent=hintText(game.secretPrompt||game.lastSign);document.body.classList.toggle('melee-only',!!(game.world.def.training||game.world.def.meleeOnly));}else{audio.pause(mode==='paused');}
  resize();
  if(html)requestAnimationFrame(()=>{const el=$('menu').querySelector('.match-table button,button.primary:not(:disabled)')||$('menu').querySelector('button:not(:disabled),select,input[type=range]');el?.focus({preventScroll:true});});
}
function intro(){
  clearTimeout(toastTimer);$('toast').classList.remove('show');
  const still=!save.settings.motion||matchMedia('(prefers-reduced-motion: reduce)').matches;
  show(`<div class="studio-intro ${still?'intro-still':''}" data-intro="studio"><h1 class="sr-only">CREASO·NORSE presents Big Money Rustlas</h1><div class="intro-stage intro-studio" aria-hidden="true"><span class="intro-overline">A GAME BY</span><img src="${ASSETS.studio}" alt="" width="444" height="90"><span class="intro-rule"></span><span class="intro-presents">PRESENTS</span></div><div class="intro-stage intro-game" aria-hidden="true"><img src="${ASSETS.logo}" alt="" width="1774" height="887"><span class="intro-game-label">THE FIRST OFFICIAL VIDEO GAME</span><p>A badge. Six bullets. A town to take back.</p></div><div class="intro-bottom"><span>CREASO·NORSE</span>${btn('Skip intro →','skip-intro','intro-skip')}</div></div>`,'intro');
  introTimers.push(setTimeout(()=>{const screen=$('menu').querySelector('.studio-intro');if(mode==='intro'&&screen)screen.dataset.intro='game';},2700));
  introTimers.push(setTimeout(()=>{if(mode==='intro')home();},6100));
}
function home(){
  game=null;
  const continuation=save.run?`CONTINUE CHAPTER ${save.run.chapter}`:save.unlocked>1&&!save.beaten?`RIDE ON · CHAPTER ${save.unlocked}`:save.beaten?'RIDE AGAIN':'START YOUR STORY';
  show(`<div class="home"><header class="topbar"><div class="brand-mark"><img src="icon.svg" alt="Sheriff star"><span>BIG MONEY RUSTLAS</span></div><div class="topbar-right"><span class="official">THE FIRST OFFICIAL VIDEO GAME</span>${btn('⚙','settings','icon-button','aria-label="Settings"')}</div></header><div class="title-lockup"><h1><img class="title-wordmark" src="${ASSETS.logo}" alt="Big Money Rustlas"></h1><span class="title-kicker">THE OFFICIAL GAME</span></div><div class="home-bottom"><p class="home-tagline">A BADGE. SIX BULLETS. A TOWN TO TAKE BACK.</p><div class="button-row">${btn(`${continuation} <span aria-hidden="true">→</span>`,'continue','primary')}${btn('Chapter select','chapters')}${save.unlocked>=4?btn('Boss rematches','rematches'):''}${btn('The general store','shop')}${btn('Bounty board','bounties')}${btn('Trail secrets','journal')}</div><p class="save-label">${save.run?'Your checkpoint is waiting.':save.beaten?'Mud Bug is free. There’s still gold in those hills.':'Twelve chapters. Four showdowns. Sixty dirty little secrets.'}</p><footer class="home-foot"><button class="studio-brand" data-action="intro" aria-label="Replay CREASO NORSE intro"><img src="${ASSETS.studio}" alt="CREASO·NORSE" width="444" height="90"></button><span>KEYBOARD · CONTROLLER · TOUCH</span>${btn('Field guide','guide','text-button')}<button class="text-button" data-action="credits" style="padding:0;font-size:9px">CREDITS / V3.3.0</button></footer></div></div>`,'home');
}
function chapters(){
  const completed=Object.keys(save.best).length,badges=Object.values(save.best).reduce((n,b)=>n+b.relics,0);
  show(`<div class="panel-screen">${header('THE ROAD TO MUD BUG','Every town has a story.','Choose a chapter or practice a showdown without changing your checkpoint.',balance())}<div class="button-row">${btn('Boss rematches','rematches','secondary')}${btn('← Main menu','home','text-button')}</div><div class="map-grid">${CHAPTERS.map((c,i)=>{const n=i+1,locked=n>save.unlocked,b=save.best[n];return `<button class="chapter-card ${locked?'locked':''} ${n===save.unlocked?'current':''}" data-action="chapter:${n}" ${locked?'disabled':''} aria-label="Chapter ${n}: ${c.name}${locked?', locked':''}"><div class="chapter-art" style="background-image:url('${backgroundUrl(c.bg)}')"><span class="chapter-number">${String(n).padStart(2,'0')}</span><span class="chapter-type">${locked?'LOCKED':c.boss?'SHOWDOWN':'CHAPTER'}</span></div><div class="chapter-info"><h3>${c.name}</h3><div class="chapter-meta"><span>${locked?'FINISH PREVIOUS CHAPTER':b?`${'★'.repeat(b.relics)}${'☆'.repeat(3-b.relics)}`:c.place}</span><span>${b?fmtTime(b.time):locked?'': '→'}</span></div><div class="chapter-bounties">${locked?'':`${BOUNTIES.filter(b=>b.chapter===n&&save.bounties.includes(b.id)).length}/3 BOUNTIES · ${save.secrets.includes(DECK[i].id)?DECK[i].card+" FOUND":"CARD MISSING"}`}</div></div></button>`;}).join('')}</div><div class="panel-footer"><span>${completed}/${CHAPTERS.length} CHAPTERS CLEARED · ${badges}/${CHAPTERS.length*3} LOST BADGES</span><div class="button-row">${btn('General store','shop','text-button')}${btn('← Main menu','home','secondary')}</div></div></div>`,'chapters');
}
function story(chapter){
  if(chapter>save.unlocked)return;const c=CHAPTERS[chapter-1];
  const portrait=c.boss?`${BOSSES[c.boss].prefix}1`:c.training?'rl_sanchez_arms_crossed':'rl_sugarwolf_gun_idle';
  show(`<div class="story-screen"><div class="story-art" style="background-image:url('${backgroundUrl(c.bg)}')"><span class="chapter-stamp">CHAPTER ${String(chapter).padStart(2,'0')}</span><canvas class="story-portrait" data-portrait="${portrait}" width="480" height="600" aria-label="${c.boss?BOSSES[c.boss].name:c.training?'Sanchez':'Sugar Wolf'}"></canvas></div><div class="story-copy"><span class="eyebrow">${c.act}<br>${c.place} / ${c.boss?'WANTED DEAD OR DEFEATED':'THE STORY SO FAR'}</span><h2>${c.name}</h2><div class="story-quote">“${c.quote}”</div><p>${c.story}</p><div class="mission"><b>YOUR MISSION</b>${c.objective}</div>${bountyStrip(chapter)}<div class="button-row">${btn('Saddle up →',`start:${chapter}`,'primary')}${c.boss?btn('Practice boss',`rematch:${chapter}`):''}${btn('← Chapters','chapters','text-button')}</div><p class="tiny" style="margin-bottom:0">${DIFFICULTIES[save.settings.difficulty].name.toUpperCase()} · 3 LOST BADGES · CHECKPOINTS SAVE AUTOMATICALLY</p></div></div>`,'story');
}
function start(chapter,resume=false,rematch=false){
  if(chapter>save.unlocked||!CHAPTERS[chapter-1])return;
  const next=rematch?startRematch(save,chapter):new Game(chapter,save.settings,save.items,resume?save.run:null);
  if(!next)return;
  audio.init();game=next;
  saveRun();hudCache={};
  $('hud').classList.toggle('practice',rematch);
  hudElements['well-marks'].innerHTML=game.world.checkpoints.map(well=>
    '<i style="left:'+100*well.x/game.world.exit+'%"></i>').join('');
  game.marshal=marshalEarned(save.secrets);
  game.goldSpur=deckCount(save.secrets)===DECK.length;
  for(const secret of game.secrets)secret.found=save.secrets.includes(secret.id);
  show('','playing');$('hint').textContent='';$('hint').classList.remove('discovery');updateHud();
  if(!rematch)toast(game.world.def.duel?'Borrowed six-shooter · Two hits to lose':resume?'Back in the saddle.':`Chapter ${chapter} · ${CHAPTERS[chapter-1].name}`,1800);
  lastTime=performance.now();
}
const seconds=ms=>(ms/1000).toFixed(2)+'s';
function rematches(){
  game=null;
  const cards=CHAPTERS.map((c,i)=>{
    if(!c.boss)return '';
    const n=i+1,b=BOSSES[c.boss],locked=n>save.unlocked;
    const best=save.rematches[n+'-'+save.settings.difficulty];
    return `<article class="match-card ${locked?'locked':''}">
      <div class="match-art" style="background-image:url('${backgroundUrl(c.bg)}')">
      <canvas width="480" height="600" data-portrait="${b.prefix}1" aria-hidden="true"></canvas>
      <span class="eyebrow">CH. ${n} · ${c.duel?'2 HITS TO LOSE':b.hp+' HP'}</span></div>
      <div class="match-copy"><h3>${b.name}</h3><p>${b.tip}</p>
      <strong>${best?'BEST · '+seconds(best):locked?'REACH CHAPTER '+n:'NO TIME YET'}</strong>
      ${btn(locked?'Locked':'Draw →',`rematch:${n}`,'primary',locked?'disabled':'')}</div></article>`;
  }).join('');
  show(`<div class="panel-screen rematches">${header('MUD BUG · '+DIFFICULTIES[save.settings.difficulty].name,'Boss rematches','Jump straight into any unlocked showdown. Beat your best time on this difficulty. Your campaign checkpoint and gold stay put.')}
    <div class="match-grid">${cards}</div><div class="button-row">${btn('← Chapters','chapters')}${btn('Main menu','home','text-button')}</div></div>`,'rematches');
}
function rematchResult(){
  const b=game.world.boss,win=recordRematch(save,game);
  if(win)persist();
  const hp=b.hp+(game.world.def.duel&&!b.enraged?14:0);
  show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">${b.name} · ${DIFFICULTIES[game.settings.difficulty].name}</span>
    <h2>${win?(win.record?'New best time!':'Showdown won.'):'Dust yourself off.'}</h2>
    <p>${win?'You took down '+b.name+' in '+seconds(win.ms)+'. Best on this difficulty · '+seconds(win.best):hp+' HP left. '+b.tip}</p>
    <div class="run-summary"><span><b>${game.hits}</b> HITS TAKEN</span><span><b>${game.parries}</b> SHOTS RETURNED</span></div>
    <div class="button-row">${btn('Fight again',`rematch:${game.chapter}`,'primary')}${btn('Choose boss','rematches')}${btn('Main menu','home','text-button')}</div>
    </div></div>`,'rematch-result');
}
function resume(){show('','playing');lastTime=performance.now();}
function pause(){
  if(!game||game.complete)return;
  if(game.arenaOnly){
    show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">BOSS REMATCH · ${game.world.boss.name}</span>
      <h2>Hold your fire.</h2><p>${game.world.boss.tip}</p>
      <div class="button-row">${btn('Resume','resume','primary')}${btn('Fight again',`rematch:${game.chapter}`)}${btn('Choose boss','rematches')}${btn('Main menu','home','text-button')}</div></div></div>`,'paused');
    return;
  }
  saveRun();
  const trail=game.trailStatus();
  const destination=trail.next===game.world.exit?(game.world.boss&&!game.world.boss.dead?'Showdown':'Exit'):'Next well';
  const kit=game.world.def.training?'Pimp hand only':game.world.def.duel?'Borrowed six · 0.65s reload · 2 hits to lose':game.maxAmmo+' rounds · '+game.reloadDuration.toFixed(2)+'s reload';
  show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">TAKE A BREATHER, SHERIFF</span><div class="pause-layout"><div><h2>Hold your fire.</h2><div class="trail-readout"><b>Ch. ${game.chapter} · ${game.world.def.name}</b>
    <span>${trail.progress}% · ${trail.reached}/${trail.total} ${trail.total===1?'well':'wells'} · ${destination} →</span>
    <span>${kit}</span></div><div class="pause-menu">${btn('Back in the saddle','resume','primary')}${btn('Restart chapter','restart')}${btn('Bounty board','bounties')}${btn('Trail secrets','journal')}${btn('Field guide','guide')}${btn('Settings','settings')}${btn('Save & quit','quit')}</div></div><div class="pause-info"><span class="eyebrow">CHAPTER ${game.chapter}</span><h3>${game.world.def.name}</h3><p>GOLD ON THE TRAIL</p><strong>◈ ${game.coins}</strong><p>LOST BADGES</p><strong>${game.relics} / 3</strong><p>TRAIL SCORE</p><strong>${game.score.toLocaleString()}</strong>${game.world.def.training||game.world.def.duel?'':`<p>Press Reload in the gold zone for an instant refill.</p>`}${game.world.def.duel?'<p><b>DUEL KIT</b><br>6 rounds · 0.65s reload · 2 hits to lose. Purchased gear is stored for other chapters. The 90-second bounty is optional and restarts with each attempt.</p>':''}${bountyStrip(game.chapter,game)}<p>Your last checkpoint and collected items are saved. Gold is banked when the chapter is complete.</p></div></div></div></div>`,'paused');
}
function storeArt(id){return 'prop_'+({heart:'medicine',reload:'ammo',magnet:'horseshoe',boots:'spurs',shield:'badge',slap:'glove',cylinder:'revolver',trigger:'revolver',pierce:'ammo',powder:'ammo',spurs:'spurs',dodge:'spurs',noon:'watch',charge:'badge',medic:'medicine',stash:'stash',bounty:'cards',parry:'glove'})[id];}
function loadout(items){
  const gun=gunStats(items);
  return `<div class="loadout"><span><b>${gun.maxAmmo}</b> ROUNDS</span><span><b>${gun.reloadDuration.toFixed(2)}s</b> RELOAD</span><span><b>${items.trigger?'0.18':'0.22'}s</b> BETWEEN SHOTS</span></div>`;
}
function shop(){
  show(`<div class="panel-screen">${header('MUD BUG GENERAL STORE','A little edge goes a long way.','Permanent upgrades for the trail. Chapter 10 is slap only. Chapter 12 uses a borrowed six-shooter and stores your gear.',balance())}${loadout(save.items)}<div class="shop-grid">${UPGRADES.map(it=>{const owned=save.items[it.id],afford=save.coins>=it.cost;return `<article class="shop-item ${owned?'owned':''}"><canvas class="store-art" data-item-art="${storeArt(it.id)}" width="160" height="120" aria-hidden="true"></canvas><h3>${it.name}</h3><p>${it.desc}</p>${btn(owned?'✓ OWNED':afford?`BUY · ◈ ${it.cost}`:`◈ ${it.cost} · NEED ${it.cost-save.coins} MORE`,`buy:${it.id}`,'primary',owned||!afford?'disabled':'')}</article>`;}).join('')}</div><footer class="panel-footer"><span>UPGRADES APPLY WHEN YOU ENTER A CHAPTER.<br>NO ADS. NO REAL-MONEY PURCHASES.</span>${btn('← Back',`back:${menuReturn}`,'secondary')}</footer></div>`,'shop');
}
function settings(){
  const s=save.settings;
  const volume=(key,label)=>`<div class="settings-row volume-row"><label for="${key}">${label}</label><div><input id="${key}" type="range" min="0" max="100" step="5" value="${s[key]}"><output id="${key}-value" for="${key}">${s[key]}%</output></div></div>`;
  const toggle=(key,title,desc)=>`<div class="settings-row"><div><strong>${title}</strong><small>${desc}</small></div>${btn(s[key]?'ON':'OFF',`toggle:${key}`,`toggle ${s[key]?'':'off'}`,`aria-pressed="${s[key]}" aria-label="${title}"`)}</div>`;
  show(`<div class="center-screen"><div class="dialog settings-dialog"><span class="eyebrow">MAKE YOURSELF AT HOME</span><h2>Settings</h2><div class="settings-row"><div><strong>Difficulty</strong><small id="difficulty-desc">${DIFFICULTIES[s.difficulty].description}<br>Applies to newly started chapters.</small></div><select id="difficulty" aria-label="Difficulty">${Object.entries(DIFFICULTIES).map(([id,d])=>`<option value="${id}" ${s.difficulty===id?'selected':''}>${d.name}</option>`).join('')}</select></div>${toggle('sound','Sound effects','Layered gunfire, elastic slaps, footsteps, and ambience.')}${toggle('music','Music','The Big Money Rustlas theme.')}${volume('soundVolume','Effects volume')}${volume('musicVolume','Music volume')}<div class="sound-preview">${btn('Test sounds','sound-preview','secondary')}${btn('Test music','music-preview','secondary')}<span id="sound-status" role="status">Play a short effects preview.</span></div>${toggle('motion','Screen effects','Camera shake and impact accents. Respects reduced-motion preferences.')}${toggle('touch','Show touch controls','Touch devices show these automatically.')}<div class="button-row settings-actions">${btn('Done',`back:${menuReturn}`,'primary')}${btn('Reset progress','reset','text-button')}</div></div></div>`,'settings');
  for(const key of ['soundVolume','musicVolume'])$(key).addEventListener('input',e=>{save.settings[key]=Number(e.target.value);$(key+'-value').textContent=save.settings[key]+'%';audio.applySettings();persist();});
  $('difficulty').addEventListener('change',e=>{save.settings.difficulty=e.target.value;persist();$('difficulty-desc').innerHTML=`${DIFFICULTIES[e.target.value].description}<br>Applies to newly started chapters.`;});
}
function guide(){
  show(`<div class="panel-screen">${header('THE SHERIFF’S FIELD GUIDE','Stay quick. Shoot straight.','Everything you need to take Mud Bug back.')}<div class="guide-grid"><div><h3>The controls</h3><div class="key-table"><span>Move</span><span><kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd></span><span>Jump · hold for height</span><span><kbd>SPACE</kbd> / <kbd>W</kbd> / <kbd>↑</kbd></span><span>Fire · hold to keep shooting</span><span><kbd>J</kbd> / <kbd>X</kbd></span><span>Slap · return incoming bullets</span><span><kbd>K</kbd> / <kbd>C</kbd></span><span>High Noon · unleash a full meter</span><kbd>Q</kbd><span>Reload · time the gold zone</span><kbd>R</kbd><span>Dodge · brief invulnerability</span><kbd>SHIFT</kbd><span>Drop through a platform</span><span><kbd>S</kbd> / <kbd>↓</kbd></span><span>Inspect something suspicious</span><kbd>E</kbd><span>Pause</span><span><kbd>ESC</kbd> / <kbd>P</kbd></span></div><div class="guide-note">Controller: left stick / D-pad to move, A to jump, X or RT to fire, Y to slap, B to dodge, LB to reload, LT to inspect, RB for High Noon, Start to pause. Touch controls appear on phones and tablets.</div></div><div><h3>A few things to remember</h3><p><b>Six bullets. Unlimited nerve.</b> Your revolver reloads automatically when empty. Press Reload (R / LB) when the bar hits gold to finish instantly. You get one try per reload. Miss it and you still reload normally. Chips’ borrowed pistol has a fixed reload.</p><p><b>A slap beats a bullet.</b> Slap incoming shots to return them for triple damage. Your arm stretches across the street: wind up, let the palm connect, then recover. Dodge cancels the swing. Roll through a shot for a Close Call and 14 High Noon charge once per roll. Slap and dodge meters show when you can act again; a tap just before they refill is remembered. In Sanchez’s lesson, the pimp hand is your only weapon. The return to town teaches Sugar to draw with his other hand.</p><p><b>Make it High Noon.</b> Combat, returned shots, badges, and gold stashes charge your meter. Press Q, controller RB, or the High Noon button when full for five seconds of faster firing and stronger, faster slaps. It refills your revolver, but you still need to dodge.</p><p><b>Break into Chips’ fortune.</b> Three star-stamped gold stashes sit along each trail. Shoot or slap them for gold and High Noon charge. The bounty board offers 36 optional challenges, each worth 20 extra gold once you finish the chapter.</p><p><b>Chips plays for keeps.</b> The last showdown is a fast pistol duel: two hits kill you. You carry a borrowed six-shooter with a 0.65-second reload. Your purchases stay owned and work again in other chapters. High Noon stays outside the street. The optional 90-second bounty starts when Chips draws and resets after a loss; you can still finish after 90 seconds. Move when his aim locks, dodge the shot, and fire during his reload.</p><p><b>Watch the warning.</b> Enemies flash a gold tell before attacking. Follow the dashed paths. Roll past Stank’s rush, dodge Poot’s sweep, and return Tank’s volleys. Blue armor blocks ordinary bullets. Attack on green.</p><p><b>Chips’ road crew.</b> Jump, roll or smash through barricades. Slap a wheel back at the gang. Get out of the red circle when a keg lights, or slap the fuse out. A striped patch means an anvil is about to land. Lead an outlaw under it.</p><p><b>Wells are your lifeline.</b> They restore health and ammunition, and save your checkpoint. Health packs stay on the trail until you need them. Falling costs a heart. Losing all hearts sends you back with your collected loot intact.</p><p><b>Look up.</b> Each chapter hides three lost sheriff badges. Recover them for bonus gold. Clear without dying to earn a clean-run mark, then replay for a faster time and higher score.</p><p><b>The frontier is deeply weird.</b> Inspect odd props with E, slap suspicious objects, or hold down to pay your respects. Each of 60 secrets earns 15 gold once. Find the 48 original discoveries for the Marshal star. Each chapter also hides a red playing card. Your first card opens Hack’s Double Deal in Trail secrets.</p><p><b>Gold buys a permanent advantage.</b> It is banked when you finish a chapter. Visit the general store between chapters to improve your gear.</p></div></div><div class="panel-footer"><span>PROGRESS SAVES ON THIS BROWSER AND DEVICE.</span>${btn('Let’s ride',`back:${menuReturn}`,'primary')}</div></div>`,'guide');
}
function results(result){
  const final=game.chapter===CHAPTERS.length,c=game.world.def;
  show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">CHAPTER ${game.chapter} COMPLETE / ${result.first?'FIRST CLEAR':'BACK FOR MORE'}</span><h2>${final?'The town is yours.':'That’s a day’s work.'}</h2><p>${c.after}${final?'':` Next: ${CHAPTERS[game.chapter].name}.`}</p><div class="stats"><div class="stat"><strong>${fmtTime(result.time)}</strong><span>TRAIL TIME</span></div><div class="stat"><strong>${result.score.toLocaleString()}</strong><span>SCORE</span></div><div class="stat"><strong>+${result.reward}</strong><span>GOLD BANKED</span></div><div class="stat"><strong>${result.relics}/3</strong><span>LOST BADGES</span></div></div><div class="awards"><span class="award">★ CHAPTER CLEARED</span><span class="award ${result.relics===3?'':'missing'}">${result.relics===3?'★':'☆'} BADGE COLLECTOR</span><span class="award ${result.deaths===0?'':'missing'}">${result.deaths===0?'★':'☆'} NO DEATHS</span></div><div class="bounty-results"><span class="eyebrow">${result.bounties.length?`NEW BOUNTIES · +${result.bountyGold} GOLD INCLUDED`:'BOUNTIES ON THIS TRAIL'}</span>${bountyStrip(game.chapter,game)}</div><div class="run-summary"><span><b>${result.bestCombo||0}×</b> BEST STREAK</span><span><b>${result.parries||0}</b> SHOTS RETURNED</span>${game.world.def.duel?`<span><b>${game.duelTime.toFixed(2)}s</b> WINNING DUEL</span>`:game.world.def.training?'':`<span><b>${game.quickLoads}</b> QUICK RELOADS</span>`}</div><div class="button-row">${btn(final?'The final word →':'Next chapter →',final?'ending':`chapter:${game.chapter+1}`,'primary')}${btn('General store','shop')}${btn('Ride this trail again',`chapter:${game.chapter}`)}${btn('Chapters','chapters','text-button')}</div></div></div>`,'results');
}
function ending(){
  show(`<div class="center-screen ending"><div class="dialog"><span class="eyebrow">MUD BUG IS FREE</span><h2>Some legends<br>run in the family.</h2><p>Chips falls. Beneath the gold and the paint is Grizzly Wolf—Sugar’s own father. The truth lands harder than any bullet. But the badge still means something.</p><p>With the town free and the road quiet, Sugar Wolf rides into the sunset. Mud Bug will remember its sheriff.</p><div class="story-quote">“A town worth saving. A story worth telling.”</div><div class="credits">BIG MONEY RUSTLAS<br>THE FIRST OFFICIAL VIDEO GAME<br><br>You completed all twelve chapters. Return to the trail to find all 36 lost badges and set new records.</div><div class="button-row">${btn('Back to the trail','chapters','primary')}${btn('Credits','credits')}</div></div></div>`,'ending');
}
function credits(){
  show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">THE FIRST OFFICIAL VIDEO GAME</span><h2>Big Money Rustlas</h2><p>Sugar Wolf’s story, from the dusty road to the last showdown in Mud Bug.</p><div class="credits-studio"><img src="${ASSETS.studio}" alt="CREASO·NORSE" width="444" height="90"></div><div class="credits">A CREASO·NORSE GAME<br><br>FEATURING<br>Sugar Wolf · Big Baby Chips · Dirty Sanchez<br>Raw Stank · Dusty Poot · Tank · Hack Benjamin<br><br>BASED ON BIG MONEY RUSTLAS<br>Licensed title and fictional characters.<br>Original poster styling, illustrated worlds, and character animation.<br>Sugar Wolf · Shaggy 2 Dope<br>Big Baby Chips · Violent J<br>Hack Benjamin · Jumpsteady<br>Other characters use original covered-face designs.<br>Original sound effects and the supplied Big Money Rustlas theme.<br>Rye typeface © Sorkin Type Co · SIL Open Font License.<br>60 frontier secrets, movie callbacks, and original encounters.<br><br>GAME EDITION<br>Twelve-chapter campaign · Version 3.3.0<br><br>Thanks for riding with us.</div><div class="button-row">${btn('Main menu','home','primary')}${btn('Replay intro','intro')}${save.beaten?btn('Chapter select','chapters'):''}</div></div></div>`,'credits');
}
const deckFaces=['prop_chicken','prop_barrel','prop_axe','prop_jar','prop_spurs','prop_piano',
  'prop_coffin','prop_shovel','prop_revolver','prop_glove','prop_population','prop_watch'];
const artCanvas=(id,css='')=>`<canvas class="${css}" data-item-art="${id}" width="160" height="120" aria-hidden="true"></canvas>`;
const deckFace=(card,found)=>found
  ?`<span class="evidence ${'♦♥'.includes(card.card[1])?'ruby':''}"><b>${card.card}</b>${artCanvas(deckFaces[card.chapter-1])}<b>${card.card}</b></span>`
  :artCanvas('trail_card','card-back');

let aceRun=0;
function journal(){
  aceRun=0;
  const count=deckCount(save.secrets),marshal=marshalEarned(save.secrets);
  const entries=SECRETS.filter(s=>!s.card);
  const playing=menuReturn==='paused'&&game;
  const focus=playing?game.chapter:save.run?.chapter||save.unlocked;
  const index=DECK.findIndex(s=>s.chapter===focus);
  const intro=count===DECK.length?'Gold chip dodge unlocked. Read the first letter of each title in order. Follow the message from left to right.':
    'A poker game cost Mud Bug its deed. Find a red card on every trail to catch Chips cheating.';
  show(`<div class="panel-screen ledger">
    <div class="book-head"><div><span class="eyebrow">TRAIL SECRETS · ${save.secrets.length} / ${SECRETS.length} DISCOVERED</span>
      <h2>Chips’ Crooked Deck</h2></div>${btn(playing?'← Pause':'← Back','back:'+menuReturn,'secondary')}</div>
    <div class="poker-felt">
      <div class="poker-intro">${artCanvas('trail_chip','gold-chip')}<div><strong>${count} / 12 cards</strong><p>${intro}</p></div>
      ${btn('Hack’s Double Deal →','tables','primary')}</div>
      <div class="evidence-grid">${DECK.map((s,i)=>{
        const found=save.secrets.includes(s.id);
        return `<button data-action="clue:${i}" aria-pressed="${i===index}" aria-label="Chapter ${s.chapter}, ${found?s.name:'card clue'}">
          ${deckFace(s,found)}<span>CH. ${String(s.chapter).padStart(2,'0')}</span></button>`;
      }).join('')}</div>
      <div id="evidence-note" aria-live="polite"></div>
    </div>
    <div class="book-head"><div><span class="eyebrow">THE TUMBLEWEED COUNCIL · ${save.secrets.length-count} / ${entries.length}</span>
    <h2>${marshal?'Tumbleweed Marshal':'Trail secrets'}</h2></div><p>${marshal?'Your Marshal star follows you on every ride.':'Find the original 48 secrets to earn your Marshal star. Each discovery pays 15 gold.'}</p></div>
    <div class="journal-grid">${entries.map((s,i)=>{
      const found=save.secrets.includes(s.id);
      return `<article class="journal-entry ${found?'found':''}"><span class="eyebrow">${String(i+1).padStart(2,'0')} / CHAPTER ${s.chapter} ${found?'· DISCOVERED':''}</span><h3>${found?s.name:'Unknown business'}</h3><p>${found?s.text:s.clue}</p><small>${found?'✓ 15 GOLD CLAIMED':s.action==='slap'?'TRY A SLAP':s.action==='down'?'HOLD DOWN TO BOW':'E / INSPECT'}</small></article>`;
    }).join('')}</div><div class="panel-footer">${balance()}${btn('Back','back:'+menuReturn,'primary')}</div></div>`,'journal');
  showClue(index);
}

function showClue(index,tapped=false){
  const s=DECK[index];
  if(!s||mode!=='journal')return;
  const found=save.secrets.includes(s.id);
  for(const [i,b] of $('menu').querySelectorAll('.evidence-grid button').entries())b.setAttribute('aria-pressed',i===index);
  if(tapped&&deckCount(save.secrets)===DECK.length){
    // Follow the title acrostic. Count the four aces from left to right.
    aceRun=s.card[0]==='A'&&index===8+aceRun?aceRun+1:index===8?1:0;
    if(aceRun===4){
      aceRun=0;
      audio.sfx('deal-match');
      $('evidence-note').innerHTML=`<div><span class="eyebrow">★ SECRET HAND · 5 OF A KIND</span><h3>Hack’s fifth ace</h3></div>
        <p>Hack lifts the bread. “That’s mustard, Sheriff.” The chicken pecks the stain. A second ace of hearts slides out. Chips folds the whole damn town.</p>
        <span class="fifth-ace" aria-label="A second ace of hearts">A♥</span>`;
      return;
    }
  }
  $('evidence-note').innerHTML=`<div><span class="eyebrow">CH. ${s.chapter} · ${CHAPTERS[s.chapter-1].name}</span>
    <h3>${found?s.name:'Where to look'}</h3></div><p>${found?s.text:s.clue}</p>`;
}

let currentDeal=null,missTimer=0;
function tables(){
  const count=deckCount(save.secrets);
  show(`<div class="panel-screen ledger"><div class="book-head">
    <div><span class="eyebrow">HATCHETMAN SALOON · ${count} / 12 CARDS</span><h2>Hack’s Double Deal</h2></div>
    ${btn('← Deck','journal','secondary')}</div>
    <div class="poker-felt table-select"><p>Hack’s dealing doubles. Turn over two cards at a time and match every pair. The first win at each table pays gold. Play again for a lower turn count.</p>
    <div class="table-list">${TABLES.map((t,i)=>{
      const locked=count<t.need,best=save.deals[t.id];
      return `<article>${artCanvas(['prop_chicken','prop_barrel','trail_chip'][i])}
        <h3>${t.name}</h3><p>${t.pairs} pairs · ${best?'Best '+best+' turns':'+'+t.reward+' gold'}</p>
        ${btn(locked?'Find '+t.need+(t.need===1?' card':' cards'):'Deal me in','deal:'+t.id,'primary',locked?'disabled':'')}</article>`;
    }).join('')}</div>
    <p>${count?'Play for free. Your trail checkpoint stays put.':'Find your first red card to open the lunch table. Tap a card in the deck for a clue.'}</p></div>
    <div class="button-row">${btn('Back to the deck','journal','secondary')}${btn(menuReturn==='paused'?'Back to pause':'Main menu','back:'+menuReturn,'text-button')}</div></div>`,'tables');
}
function dealCards(id){
  const d=makeDeal(save,id);
  if(!d)return;
  show(`<div class="deal-screen"><div class="deal-wrap">
    <div class="deal-head">${btn('← Tables','tables','secondary')}<div><span>HACK’S DOUBLE DEAL</span><h3>${d.table.name}</h3></div>
      <strong id="turn-count" aria-live="polite"></strong></div>
    <div class="match-table table-${d.table.pairs}">${d.cards.map((face,i)=>
      `<button data-action="flip:${i}">${artCanvas('trail_card','card-back')}${artCanvas(face,'pair-face')}</button>`
    ).join('')}</div>
    <div class="dealer-note" id="dealer-note" role="status"></div></div></div>`,'deal');
  currentDeal=d;paintDeal('Turn two cards. Match every pair.');
}
function paintDeal(line){
  const d=currentDeal;
  $('turn-count').innerHTML=d.matched.size/2+' / '+d.table.pairs+' PAIRS<br>'+d.turns+(d.turns===1?' TURN':' TURNS');
  $('dealer-note').textContent=line;
  for(const [i,b] of $('menu').querySelectorAll('.match-table button').entries()){
    const hit=d.matched.has(i),up=d.up.includes(i)||hit;
    b.classList.toggle('up',up);b.classList.toggle('paired',hit);
    b.disabled=hit;
    b.setAttribute('aria-label','Card '+(i+1)+(up?', '+d.cards[i].split('_')[1]:' face down')+(hit?', matched':''));
  }
}
function flip(i){
  const d=currentDeal;
  if(!d||mode!=='deal')return;
  const result=turnCard(d,i);
  if(!result)return;
  audio.sfx(result==='match'||result==='win'?'deal-match':'deal-flip');
  paintDeal(({first:'Pick the matching card.',match:'A pair! Keep going.',miss:'No pair. Remember those two.',win:'Clean sweep!'})[result]);
  if(result==='miss'){
    missTimer=setTimeout(()=>{
      if(currentDeal===d){clearMiss(d);paintDeal('Try another pair.');}
    },870);
  }else if(result==='win'){
    const {best,record,gold}=bankDeal(save,d);
    persist();
    $('menu').querySelector('.deal-head button').disabled=true;
    $('dealer-note').innerHTML=`<div class="deal-won"><span class="eyebrow">TABLE CLEARED · ${record?'NEW BEST':'BEST'} ${best} TURNS</span>
      <h3>${gold?'+'+gold+' gold':'That’s a clean sweep.'}</h3>
      <p>${d.table.quip}</p><div class="button-row">${btn('Play again','deal:'+d.table.id,'primary')}${btn('Tables','tables')}</div></div>`;
    $('dealer-note').querySelector('button').focus();
  }else if(result==='match'){
    const buttons=[...$('menu').querySelectorAll('.match-table button')];
    (buttons.slice(i+1).find(b=>!b.disabled)||buttons.find(b=>!b.disabled))?.focus({preventScroll:true});
  }
}
function bountyStrip(chapter,run=null){
  return `<div class="bounty-strip">${BOUNTIES.filter(b=>b.chapter===chapter).map(b=>{
    const claimed=save.bounties.includes(b.id),p=run?bountyProgress(b,run):null;
    return `<div class="bounty-line ${claimed?'claimed':p?.met?'on-track':''}"><span aria-hidden="true">${claimed?'★':'☆'}</span><span><b>${b.name}</b><small>${b.description}</small></span><em>${claimed?'CLAIMED':p?p.label:`+${save.items.bounty?30:20} ◈`}</em></div>`;
  }).join('')}</div>`;
}
function bounties(){
  show(`<div class="panel-screen">${header('MUD BUG BOUNTY OFFICE','Make a name for yourself.',`${save.bounties.length} / ${BOUNTIES.length} bounties claimed. Earn ${save.items.bounty?30:20} gold per stamp by finishing the chapter.`,balance())}<div class="bounty-board">${CHAPTERS.map((c,i)=>`<article class="bounty-poster ${i+1>save.unlocked?'locked':''}"><span class="eyebrow">CHAPTER ${String(i+1).padStart(2,'0')} · ${i+1>save.unlocked?'TRAIL LOCKED':'WANTED'}</span><h3>${c.name}</h3>${bountyStrip(i+1,menuReturn==='paused'&&game?.chapter===i+1?game:null)}${menuReturn==='paused'?'':btn(i+1>save.unlocked?'Finish the previous trail':'Ride this trail →',`chapter:${i+1}`,'text-button',i+1>save.unlocked?'disabled':'')}</article>`).join('')}</div><div class="panel-footer"><span>GOLD STASHES · LOST BADGES · FEATS OF FRONTIER NONSENSE</span>${btn('Back',`back:${menuReturn}`,'primary')}</div></div>`,'bounties');
}
function back(where){if(where==='paused'&&game)pause();else if(where==='chapters')chapters();else if(where==='results'&&game?.result)results(game.result);else home();}
function action(value){
  const [name,arg]=value.split(':');audio.init();
  if(name==='flip'){flip(Number(arg));return;}
  audio.sfx('click');
  if(name==='clue'){
    showClue(Number(arg),true);
    $('evidence-note')?.scrollIntoView({block:'nearest'});
  }else if(name==='tables')tables();
  else if(name==='deal')dealCards(arg);
  else if(name==='journal'&&mode==='tables')journal();
  else if(name==='rematches')rematches();else if(name==='rematch')start(Number(arg),false,true);else if(name==='intro')intro();else if(name==='skip-intro')home();
  else if(name==='continue'){if(save.run)start(save.run.chapter,true);else story(save.beaten?1:save.unlocked);}
  else if(name==='home')home();else if(name==='chapters')chapters();else if(name==='chapter')story(Number(arg));else if(name==='start')start(Number(arg));
  else if(name==='resume')resume();else if(name==='restart')show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">A FRESH RUN</span><h2>Ride this trail again?</h2><p>This restarts the current chapter. Your banked gold, upgrades, and discovered secrets stay with you.</p><div class="button-row">${btn('Keep riding','resume','primary')}${btn('Restart chapter','restart-confirm')}</div></div></div>`,'restart');else if(name==='restart-confirm')start(game.chapter);else if(name==='quit'){saveRun();home();}
  else if(['shop','settings','guide','journal','bounties'].includes(name)){if(!['shop','settings','guide','journal','bounties'].includes(mode))menuReturn=mode;({shop,settings,guide,journal,bounties})[name]();}
  else if(name==='back')back(arg);
  else if(name==='buy'){if(purchase(save,arg)){
      const scroll=$('menu').scrollTop;persist();audio.sfx('buy');shop();$('menu').scrollTop=scroll;
      const item=UPGRADES.find(i=>i.id===arg);
      toast(`${item.name} · ${item.desc} · ${save.coins} gold left`);
    }}
  else if(name==='toggle'){
    save.settings[arg]=!save.settings[arg];persist();audio.applySettings();applyPreferences();settings();requestAnimationFrame(()=>$('menu').querySelector(`[data-action="toggle:${arg}"]`)?.focus());
  }else if(name==='music-preview'){audio.previewMusic().then(ok=>{if($('sound-status'))$('sound-status').textContent=ok?'Playing the Big Money Rustlas theme.':save.settings.music?'Music is unavailable in this browser.':'Turn Music on to hear the theme.';});}else if(name==='sound-preview'){audio.preview().then(ok=>{if($('sound-status'))$('sound-status').textContent=ok?'Revolver · reload · pimp hand · ricochet · gold':save.settings.sound?'Audio is unavailable in this browser.':'Turn sound effects on to hear the preview.';});}else if(name==='ending')ending();else if(name==='credits')credits();
  else if(name==='reset')show(`<div class="center-screen"><div class="dialog"><span class="eyebrow">START FROM SCRATCH</span><h2>Hang up this badge?</h2><p class="reset-warning">This erases all saved chapters, gold, upgrades, and records on this device. Your next ride will begin at chapter one.</p><div class="button-row">${btn('Keep my progress','settings','primary')}${btn('Erase saved progress','erase')}</div></div></div>`,'reset');
  else if(name==='erase'){save=defaultSave();game=null;persist();applyPreferences();home();toast('A fresh start. Welcome back to Mud Bug.');}
}
$('menu').addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b&&!b.disabled)action(b.dataset.action);});
$('pause').addEventListener('click',pause);
function applyPreferences(){document.body.classList.toggle('reduced-motion',!effectsEnabled());}
motionPreference.addEventListener('change',applyPreferences);
applyPreferences();

const keyActions={KeyQ:'special',Space:'jump',KeyW:'jump',ArrowUp:'jump',KeyR:'reload',ShiftLeft:'roll',ShiftRight:'roll',KeyE:'interact',KeyJ:'fire',KeyX:'fire',KeyK:'slap',KeyC:'slap'};
const gameKeys=new Set(['KeyQ','Space','KeyW','ArrowUp','KeyR','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowDown','KeyA','KeyD','KeyS','KeyJ','KeyK','KeyX','KeyC','KeyE','Escape','KeyP']);
addEventListener('keydown',e=>{
  if(!assetsReady)return;
  if(mode==='intro'&&['Enter','Space','Escape'].includes(e.code)){e.preventDefault();if(!e.repeat)home();return;}
  if(e.code==='Tab'&&mode!=='playing'){
    const list=[...$('menu').querySelectorAll('button:not(:disabled),select,input[type=range]')];if(list.length){const first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}return;
  }
  if(e.code==='Escape'||(e.code==='KeyP'&&mode==='playing')){
    if(e.repeat)return;e.preventDefault();goBack();return;
  }
  if(mode==='deal'&&e.code.startsWith('Arrow')){
    e.preventDefault();
    moveDealFocus(e.code);
    return;
  }
  if(mode!=='playing')return;if(gameKeys.has(e.code))e.preventDefault();
  if(!keys.has(e.code)&&keyActions[e.code])edges[keyActions[e.code]]=true;keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{clearInput();if(mode==='playing')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(mode==='playing')pause();audio.pause(true);}});
addEventListener('pagehide',saveRun);
addEventListener('gamepaddisconnected',()=>{if(padConnected&&mode==='playing'){pause();toast('Controller disconnected. Reconnect or use the keyboard.');}padConnected=false;});
window.onAndroidPause=()=>{if(mode==='playing')pause();};
function goBack(){
  if(mode==='playing'||mode==='restart')pause();
  else if(mode==='paused')resume();
  else if(mode==='rematch-result')rematches();
  else if(mode==='deal')tables();
  else if(mode==='tables')journal();
  else if(['settings','guide','shop','journal','bounties'].includes(mode))back(menuReturn);
  else if(mode!=='home'&&mode!=='loading')home();
}
window.onAndroidBack=goBack;
for(const button of document.querySelectorAll('#touch button,#noon-button')){
  button.addEventListener('contextmenu',e=>e.preventDefault());
  button.addEventListener('pointerdown',e=>{if(mode!=='playing'||button.disabled)return;e.preventDefault();audio.init();button.setPointerCapture(e.pointerId);button.classList.add('pressed');const control=button.dataset.hold||button.dataset.tap;holdPointers.set(e.pointerId,{button,control});if(button.dataset.hold)touchHeld.add(control);if(['jump','fire','slap'].includes(control)||button.dataset.tap)edges[control]=true;});
  // A captured movement finger can slide between directions while the other fires.
  if(button.closest('.touch-move'))button.addEventListener('pointermove',e=>{
    const held=holdPointers.get(e.pointerId);if(!held)return;
    const next=document.elementFromPoint(e.clientX,e.clientY)?.closest('.touch-move button');
    if(!next||next===held.button)return;
    const previous=held.control,oldButton=held.button;
    held.control=next.dataset.hold;held.button=next;
    if(![...holdPointers.values()].some(h=>h.control===previous)){
      touchHeld.delete(previous);oldButton.classList.remove('pressed');
    }
    touchHeld.add(held.control);next.classList.add('pressed');
  });
  button.addEventListener('click',e=>{if(e.detail===0&&mode==='playing'&&!button.disabled){const action=button.dataset.tap||button.dataset.hold;if(!['left','right','down'].includes(action))edges[action]=true;}});
  const release=e=>{const held=holdPointers.get(e.pointerId);if(!held)return;holdPointers.delete(e.pointerId);if(![...holdPointers.values()].some(p=>p.control===held.control))touchHeld.delete(held.control);if(![...holdPointers.values()].some(p=>p.button===held.button))held.button.classList.remove('pressed');};
  button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
}
function readInput(){
  let move=(keys.has('KeyD')||keys.has('ArrowRight')||touchHeld.has('right')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')||touchHeld.has('left')?1:0);
  const input={move,special:!!edges.special,jump:!!edges.jump,jumpHeld:keys.has('Space')||keys.has('KeyW')||keys.has('ArrowUp')||touchHeld.has('jump'),fire:!!edges.fire||keys.has('KeyJ')||keys.has('KeyX')||touchHeld.has('fire'),slap:!!edges.slap||keys.has('KeyK')||keys.has('KeyC')||touchHeld.has('slap'),down:keys.has('KeyS')||keys.has('ArrowDown')||touchHeld.has('down'),reload:!!edges.reload,roll:!!edges.roll,interact:!!edges.interact};
  const pad=[...(navigator.getGamepads?.()||[])].find(p=>p?.connected);
  if(pad){
    if(!padConnected){padConnected=true;toast('Controller connected. A jump · X fire · Y slap · B dodge');}
    const pressed=i=>!!pad.buttons[i]?.pressed;
    const axis=Math.abs(pad.axes[0])>.2?pad.axes[0]:0;input.move=axis||((pressed(15)?1:0)-(pressed(14)?1:0))||input.move;
    input.jumpHeld||=pressed(0);input.fire||=pressed(2)||pressed(7);input.slap||=pressed(3);input.down||=pressed(13);
    for(const [i,k]of [[0,'jump'],[1,'roll'],[4,'reload'],[5,'special'],[6,'interact']]){if(pressed(i)&&!previousPad[i])input[k]=true;previousPad[i]=pressed(i);}
    if(pressed(9)&&!previousPad[9]){menuPadDown=true;pause();}previousPad[9]=pressed(9);
  }else{padConnected=false;for(const k of Object.keys(previousPad))delete previousPad[k];}
  for(const k of Object.keys(edges))delete edges[k];return input;
}
let menuPadStamp=0,menuPadDown=false;
function moveDealFocus(direction){
  if(!currentDeal||currentDeal.complete)return;
  const grid=$('menu').querySelector('.match-table');
  const list=[...grid.querySelectorAll('button')];
  const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const delta={ArrowUp:-cols,ArrowDown:cols,ArrowLeft:-1,ArrowRight:1}[direction];
  const i=list.indexOf(document.activeElement);
  if(i<0){list.find(b=>!b.disabled)?.focus();return;}
  const vertical=Math.abs(delta)>1;
  const rows=list.length/cols;
  for(let step=1;step<=(vertical?rows:cols);step++){
    const next=vertical?(i+list.length+step*delta)%list.length:
      i-i%cols+(i%cols+cols+step*delta)%cols;
    if(next!==i&&!list[next].disabled){list[next].focus();return;}
  }
  // The last two cards can be in different rows and columns.
  for(let step=1;step<list.length;step++){
    const next=(i+list.length+step*Math.sign(delta))%list.length;
    if(!list[next].disabled){list[next].focus();return;}
  }
}
function pollMenuPad(now){
  const pad=[...(navigator.getGamepads?.()||[])].find(p=>p?.connected);if(!pad){menuPadDown=false;return;}
  const a=pad.buttons[0]?.pressed,b=pad.buttons[1]?.pressed,start=pad.buttons[9]?.pressed;
  if((a||b||start)&&!menuPadDown){if(start&&mode==='paused')resume();else if(b)goBack();else if(a)document.activeElement?.click();}menuPadDown=!!(a||b||start);previousPad[9]=!!start;
  const dir=(pad.buttons[13]?.pressed||pad.buttons[15]?.pressed||pad.axes[1]>.6||pad.axes[0]>.6?1:0)-(pad.buttons[12]?.pressed||pad.buttons[14]?.pressed||pad.axes[1]<-.6||pad.axes[0]<-.6?1:0);
  if(dir&&now-menuPadStamp>220){
    menuPadStamp=now;
    if(mode==='deal'&&!currentDeal?.complete){
      const vertical=pad.buttons[12]?.pressed||pad.buttons[13]?.pressed||Math.abs(pad.axes[1])>.6;
      moveDealFocus(vertical?(dir>0?'ArrowDown':'ArrowUp'):(dir>0?'ArrowRight':'ArrowLeft'));
      return;
    }
    const list=[...$('menu').querySelectorAll('button:not(:disabled),select,input[type=range]')];if(list.length){const i=list.indexOf(document.activeElement);list[(i+dir+list.length)%list.length].focus();}}
}

function updateHud(){
  if(!game)return;const g=game,p=g.player;
  const set=(id,key,html)=>{if(hudCache[id]!==key){hudElements[id].innerHTML=html;hudCache[id]=key;return true;}};
  const bar=(id,value)=>{const v=Math.round(clamp(value,0,1)*100);if(hudCache[id]!==v){hudElements[id].style.transform=`scaleX(${v/100})`;hudCache[id]=v;}};
  if(set('health',`${g.hp}/${g.maxHp}`,`${'♥'.repeat(Math.max(0,g.hp))}<span class="empty">${'♡'.repeat(g.maxHp-Math.max(0,g.hp))}</span>`)){hudElements.health.setAttribute('aria-label',`${g.hp} of ${g.maxHp} health`);hudElements.health.classList.toggle('low-health',g.hp<=(g.world.def.duel?1:2));}
  set('shield',g.shield,g.shield?'◇ ARMOR READY':'');set('place-label',g.chapter,g.world.def.place);
  set('gold',g.coins,String(g.coins));set('badges',g.relics,`${'★'.repeat(g.relics)}<span style="opacity:.35">${'☆'.repeat(3-g.relics)}</span>`);
  const training=g.world.def.training||g.world.def.meleeOnly;set('rounds',`${training}/${g.ammo}`,training?'':Array.from({length:g.maxAmmo},(_,i)=>`<i class="round ${i>=g.ammo?'empty':''}"></i>`).join(''));
  const duel=g.world.def.duel,loading=g.reload>0,ready=g.reloadWindow;
  const clock=duel&&!g.arenaOnly&&!save.bounties.includes('12-time');
  hudElements['duel-clock'].hidden=!clock&&!g.arenaOnly;
  if(clock||g.arenaOnly){
    const left=Math.ceil(90-g.duelTime+1e-8);
    const clockText=g.arenaOnly?`REMATCH · ${g.time.toFixed(1)}s`:g.duelTime<=90+1e-8?`BONUS · ${Math.min(90,left)}s LEFT`:'BONUS EXPIRED · KEEP FIGHTING';
    set('duel-clock',clockText,clockText);
  }
  const label=training?'PIMP HAND':ready?'RELOAD NOW!':loading?`RELOAD · ${g.reloadDuration.toFixed(2)}s`:duel?'BORROWED SIX':g.maxAmmo===8?'EIGHT-SHOOTER':'SIX-SHOOTER';
  set('weapon-label',label,label);
  set('touch-reload-label',ready,ready?'NOW!':'RELOAD');
  const status=ready?'ready':loading&&!duel&&!g.reloadAttempted?'timing':loading?'loading':'idle';
  if(hudCache.reloadState!==status){
    hudCache.reloadState=status;
    $('hud').dataset.reload=status;$('touch').dataset.reload=status;
    for(const id of ['reload-track','touch-reload-track'])hudElements[id].hidden=!loading;
  }
  if(loading)for(const id of ['reload-fill','touch-reload-fill'])bar(id,1-g.reload/g.reloadDuration);
  bar('trail-fill',p.x/g.world.exit);
  if(hudCache.trail!==hudCache['trail-fill']||hudCache.checkpoint!==g.checkpoint){
    const trail=g.trailStatus();
    hudCache.trail=hudCache['trail-fill'];hudCache.checkpoint=g.checkpoint;
    const title=g.arenaOnly?'BOSS REMATCH':'CH. '+String(g.chapter).padStart(2,'0')+' · '+trail.progress+'% · '+trail.reached+'/'+trail.total+(trail.total===1?' WELL':' WELLS');
    set('chapter-label',title,title);
    for(const [i,well] of g.world.checkpoints.entries()){
      const mark=hudElements['well-marks'].children[i];
      mark.className=well.hit?'saved':well.x===trail.next?'next':'';
    }
  }
  for(const [ability,duration]of [['slap',g.noonTime>0?.36:.5],['roll',g.items.dodge?.62:.85]]){const ready=p[ability+'CD']<=0;set(ability+'-status',ready,ready?'READY':'WAIT');bar(ability+'-fill',1-p[ability+'CD']/duration);bar('touch-'+ability+'-fill',1-p[ability+'CD']/duration);}
  const noonState=g.world.def.duel?'duel':g.noonTime>0?'active':g.noon>=100?'ready':'charging';
  const noonLabel=g.world.def.duel?'PISTOLS':g.noonTime>0?`${Math.ceil(g.noonTime)}s BURST`:g.noon>=100?'UNLEASH':`${Math.floor(g.noon)}%`;
  bar('touch-fire-fill',g.reload>0?1-g.reload/g.reloadDuration:1-p.fireCD/(g.noonTime>0?.13:g.items.trigger?.18:.22));
  set('touch-noon-status',noonLabel,noonLabel);bar('touch-special-fill',g.world.def.duel?0:g.noonTime>0?g.noonTime/(g.items.noon?7:5):g.noon/100);
  set('noon-status',noonLabel,noonLabel);bar('noon-fill',g.world.def.duel?0:g.noonTime>0?g.noonTime/(g.items.noon?7:5):g.noon/100);
  if(hudCache.noonState!==noonState){hudCache.noonState=noonState;for(const button of [hudElements['noon-button'],hudElements['touch-noon']]){button.dataset.state=noonState;button.disabled=noonState!=='ready';button.setAttribute('aria-label',noonState==='ready'?'Unleash High Noon (Q or RB)':noonState==='active'?'High Noon active':noonState==='duel'?'High Noon unavailable during the pistol duel':'High Noon charging: earn charge with combat and loot');}}
  set('run-score',g.score,g.score.toLocaleString());
  set('combo-label',g.combo>1?g.combo:0,g.combo>1?`${g.combo}× QUICK JUSTICE`:'TRAIL SCORE');bar('combo-fill',g.combo>1?g.comboTimer/3:0);
  const b=g.world.boss,active=!!b?.active&&!b.dead;
  $('boss-hud').hidden=!active;
  if(hudCache.fight!==active){hudCache.fight=active;document.body.classList.toggle('showdown',active);}
  if(active){
    const open=g.duelOpen||!duel&&b.phase==='recover';
    const title=duel?`CHIPS · ${b.enraged?2:1}/2`:b.name;
    set('boss-name',title,title);bar('boss-fill',b.hp/b.maxHp);
    const warning={charge:'DODGE!',slam:'JUMP!',crossfire:'DODGE!',quickdraw:'AIM LOCKED',double:'DOUBLE SHOT',fan:'FAN FIRE',volley:'JUMP!',high:'STAY LOW'};
    const cue=b.phase==='tell'?(b.attack==='crossfire'&&b.lanes?.length===4?'4 SHOTS!':warning[b.attack])
      :open?(duel?'FIRE NOW':'STRIKE NOW'):b.phase==='rage'?'SECOND DRAW':g.armored?'ARMORED':duel?'GUARDED':b.enraged?'LAST STAND':'';
    set('boss-state',cue,cue);
    const phase=open?'open':b.phase;
    if(hudCache.bossPhase!==phase){hudCache.bossPhase=phase;$('boss-hud').dataset.phase=phase;}
  }
}
function processEvents(){
  for(const e of game.events){
    audio.sfx(e.type,e);
    if(e.type==='obstacle-blast')game.impact(e.x,e.y,e.kind);
    if(e.type==='checkpoint'){
      saveRun();const trail=game.trailStatus();
      toast(e.retry?e.message:'Well '+trail.reached+'/'+trail.total+' · Saved · Health and ammo full',1400);
    }
    if(e.type==='reload'&&!game.world.def.duel&&!game.reloadTipSeen){
      game.reloadTipSeen=true;
      if(!game.world.boss?.active)toast('Tap Reload in the gold zone for an instant refill.',1900);
    }
    if(e.type==='hint'&&!game.secretPrompt)$('hint').textContent=hintText(e.text);
    if(e.type==='secret-prompt'){
      $('hint').classList.toggle('discovery',!!e.text);
      $('hint').textContent=hintText(e.text||game.lastSign);
    }
    if(e.type==='secret'&&claimDiscovery(save,e.id)){
      game.marshal=marshalEarned(save.secrets);
      const count=deckCount(save.secrets);
      game.goldSpur=count===DECK.length;
      saveRun();
      if(e.card){
        const reward=game.goldSpur?' · Gold chip dodge unlocked':TABLES.some(t=>t.need===count)?' · New table in Trail secrets':'';
        toast(`${e.card} · ${e.name} · ${count}/12 · +15 gold${reward}`,3400);
      }else toast(`${e.name} · +15 gold. ${e.text}`,7000);
      siteReport('secret');
    }
    if(e.type==='noon-ready')toast('HIGH NOON READY · Q / RB / tap the gold button');
    if(e.type==='high-noon')toast(`HIGH NOON · ${game.items.noon?'Seven':'Five'} seconds. Make them count.`,2000);
    if(e.type==='relic')toast(`Lost sheriff badge · ${game.relics} of 3 recovered`);
    if(e.type==='boss-start'){
      clearTimeout(toastTimer);$('toast').classList.remove('show');
    }
    if(e.type==='rematch-win'||e.type==='rematch-loss'){rematchResult();break;}
    if(e.type==='boss-defeated'&&!game.arenaOnly){saveRun();toast(`${e.name} is down. Ride through the exit →`);siteReport('boss',{boss:Object.keys(BOSSES).find(k=>BOSSES[k].name===e.name)||''});}
    if(e.type==='rage')toast('Round two · Chips draws faster.',1250);
    if(e.type==='complete'){game.result=settleRun(save,game);persist();if(game.result)siteReport('complete',{chapter:game.chapter,final:game.chapter===CHAPTERS.length,difficulty:game.settings.difficulty,kills:game.kills,parries:game.parries,bestCombo:game.bestCombo,deaths:game.deaths,relics:game.relics});results(game.result);}
  }
  game.events=[];
}

function sprite(name,x,y,h,flip=false,alpha=1){
  const view=spriteViews[name];if(!view)return;
  const r=crops[name],scale=h/r.h;
  ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);if(flip !== (FRAMES[name]?.baseFacing===-1))ctx.scale(-1,1);
  ctx.drawImage(view,0,0,view.width,view.height,-view.width*scale/2,-h-2*scale,view.width*scale,view.height*scale);
  ctx.restore();
}
function shadow(x,y,w){ctx.fillStyle='#160d0844';ctx.beginPath();ctx.ellipse(x,y,w,6,0,0,Math.PI*2);ctx.fill();}
function text(s,x,y,size=12,color='#f8e1ad',align='center',font='Arial'){ctx.font=`bold ${size}px ${font}`;ctx.textAlign=align;ctx.fillStyle=color;ctx.shadowColor='#100b09';ctx.shadowBlur=4;ctx.fillText(s,x,y);ctx.shadowBlur=0;}
function drawStar(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.43:r;const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();}
function drawPlatforms(g){
  const w=g.world;const row=g.world.def.training?2:w.def.bg==='bg_hideout'?3:w.def.ground==='ground_wood'?1:0;
  for(const p of w.platforms){
    if(p.x+p.w<g.cam-60||p.x>g.cam+g.viewWidth+60)continue;
    const name='terrain'+(row*2+(p.oneWay?1:0)),im=scenery.tiles[name];
    if(!p.oneWay){ctx.fillStyle=['#4d321d','#291d14','#363537','#25201c'][row];ctx.fillRect(p.x,p.y,p.w,p.h);}
    if(im){const h=im.height,tileW=im.width;ctx.save();ctx.beginPath();ctx.rect(p.x,p.y-5,p.w,p.oneWay?80:p.h+5);ctx.clip();
      const start=p.x+Math.floor(Math.max(0,g.cam-p.x)/tileW)*tileW;
      for(let x=start;x<Math.min(p.x+p.w,g.cam+g.viewWidth+tileW);x+=tileW-1)ctx.drawImage(im,x,p.y-3,tileW,h);
      ctx.restore();
    }
  }
}
function drawWell(x,y,active){shadow(x,y,53);sprite(active?'prop_well_lit':'prop_well',x,y+4,166);}

// Transparent glazes keep the same landmarks recognizable from noon to night.
const trailLight=['#672e0a33','#4a192844','#170e2999','#4d161a66','#19092552','#551b1555',
  '#280e2766','#15162e4a','#1d0e2966','#3e61473b','#7f270f55','#190e2499'];
function drawWorld(g){
  const w=g.world,t=g.time,bg=scenery.backgrounds[w.def.bg],motion=effectsEnabled();ctx.fillStyle='#19120e';ctx.fillRect(0,0,sceneWidth,HEIGHT);
  if(bg&&(w.def.bg==='bg_burial'||w.def.bg==='bg_cellar')){
    // The vault and the chapel are landmarks. Pan across a single print.
    const bw=Math.max(HEIGHT*bg.width/bg.height,sceneWidth*1.095);
    const bh=Math.max(HEIGHT,bw/1.85);
    const position=clamp(g.cam/Math.max(1,w.length-g.viewWidth),0,1);
    ctx.drawImage(bg,-(bw-sceneWidth)*position,(HEIGHT-bh)*.56,bw,bh);
  }else if(bg){
    const bh=HEIGHT,bw=bg.width/bg.height*bh;
    const offset=g.cam*.23;
    // Mirrored edges prevent a visible jump in the skyline as the camera scrolls.
    for(let i=Math.floor(offset/bw);i*bw-offset<sceneWidth;i++){
      const x=Math.floor(i*bw-offset);
      ctx.save();ctx.translate(x+(i%2?bw:0),0);if(i%2)ctx.scale(-1,1);
      ctx.drawImage(bg,0,0,bw+1,bh);ctx.restore();
    }
  }
  ctx.fillStyle=trailLight[g.chapter-1];ctx.fillRect(0,0,sceneWidth,HEIGHT);
  if(g.chapter===8||g.chapter===10||g.chapter===12){
    const drift=motion?g.time*18:0;
    ctx.save();ctx.globalAlpha=g.chapter===10?.18:.27;
    for(let i=0;i<7;i++){
      const x=((i*373+drift+sceneWidth*4-g.cam*.10)%(sceneWidth+440)+sceneWidth+440)%(sceneWidth+440)-220;
      ctx.drawImage(scenery.haze,x-220,340+i%3*64,440,108);
    }
    ctx.restore();
  }
  ctx.fillStyle=atmosphere;ctx.fillRect(0,0,sceneWidth,HEIGHT);
  const zoom=sceneWidth/g.viewWidth;
  const shake=motion&&g.shake>0?(Math.random()-.5)*g.shake*32:0;ctx.save();ctx.translate(shake,FLOOR*(1-zoom)-g.camY*zoom+shake*.4);ctx.scale(zoom,zoom);ctx.translate(-Math.round(g.cam),0);
  drawPlatforms(g);
  drawLivingTrail(g,motion);
  drawSecrets(g);
  drawObstacles(g,motion);
  drawStashes(g,motion);
  for(const c of w.checkpoints){
    if(c.x<g.cam-90||c.x>g.cam+g.viewWidth+90)continue;
    drawWell(c.x+25,FLOOR,c.hit);
    text(c.hit?'CHECKPOINT SAVED':'REST & SAVE',c.x+25,FLOOR-185,10,c.hit?'#f8db93':'#e8d8ba');
    if(c.hit){ctx.globalAlpha=.2+.1*Math.sin(t*3);ctx.strokeStyle='#eac777';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(c.x+25,FLOOR-3,58,12,0,0,7);ctx.stroke();ctx.globalAlpha=1;}
  }
  const exit=w.exit,locked=w.boss&&!w.boss.dead;
  sprite(locked?'prop_exit_locked':'prop_exit',exit+20,FLOOR+3,194);
  text(locked?'SHOWDOWN':'RIDE ON',exit+20,FLOOR-133,12,'#ffe2a7','center','Rye');
  for(const c of w.pickups){if(c.got||c.x<g.cam-50||c.x>g.cam+g.viewWidth+50)continue;const bob=motion?Math.sin(t*3+c.x)*4:0;
    sprite(c.type==='coin'?'prop_coin':c.type==='relic'?'prop_badge':'prop_medicine',c.x,c.y+bob+15,c.type==='relic'?37:c.type==='heart'?35:26);
  }
  for(const e of w.enemies){if(e.dead||e.x<g.cam-130||e.x>g.cam+g.viewWidth+130)continue;shadow(e.x+e.w/2,surfaceBelow(g,e.x+e.w/2,e.y+e.h),25);const bob=e.attack==='walk'?Math.sin(e.t*10)*2:0;
    ctx.save();const ex=e.x+e.w/2,ey=e.y+e.h+bob;ctx.translate(ex,ey);if(motion&&e.stagger>0)ctx.rotate(Math.sign(e.knock)*e.stagger*.55);sprite(e.kind==='foot'?(e.phase==='dash'?'foot_kick':e.phase==='aim'?'foot_windup':e.phase==='recover'?'foot_recover':Math.abs(e.vx)>0?'foot_step'+(1+Math.floor(e.t*7)%2):'foot_idle'):e.kind==='pie'?(e.phase==='aim'?'raider_throw':'raider_idle'):e.img,0,0,e.h+24,e.dir<0,e.flash>0?.68:1);ctx.restore();
    if(e.phase==='aim'){
      const x=e.x+e.w/2;
      ctx.save();ctx.globalAlpha=.7;ctx.strokeStyle='#ffb454';ctx.lineWidth=3;ctx.setLineDash([8,6]);
      ctx.beginPath();ctx.moveTo(x,e.y+26);
      if(e.attack==='lob'){
        for(let i=1;i<=12;i++){const t=i/10;ctx.lineTo(x+e.dir*260*g.difficulty.speed*t,e.y+26-360*t+325*t*t);}
      }else ctx.lineTo(x+e.dir*(e.attack==='charge'?190:115),e.y+26);
      ctx.stroke();ctx.restore();text('!',e.x+e.w/2,e.y-37,27,'#ffcb65');ctx.strokeStyle='#ffc96f';ctx.lineWidth=2;ctx.beginPath();ctx.arc(e.x+e.w/2,e.y-47,17,0,7);ctx.stroke();}
    if(e.hp<e.maxHp){ctx.fillStyle='#33251b';ctx.fillRect(e.x,e.y-20,e.w,3);ctx.fillStyle='#e0a667';ctx.fillRect(e.x,e.y-20,e.w*e.hp/e.maxHp,3);}
  }
  for(const d of g.defeats){ctx.save();ctx.translate(d.x,d.y);if(motion)ctx.rotate((.38-d.life)*Math.sign(d.vx)*2);sprite(d.img,0,0,d.h,d.dir<0,d.life/.38);ctx.restore();}
  const b=w.boss;
  if(b&&!b.dead){
    shadow(b.x+b.w/2,FLOOR,b.w*.6);
    if(b.phase==='tell'){
      ctx.save();ctx.globalAlpha=motion?.45+.15*Math.sin(t*22):.6;ctx.fillStyle='#f9bb58';
      if(g.world.def.duel){
        const x=b.x+b.w/2,y=b.y+42,angle=Math.atan2(b.targetY-y,b.targetX-x),length=Math.hypot(b.targetY-y,b.targetX-x);
        ctx.globalAlpha=.94;ctx.strokeStyle='#ffcd69';ctx.lineWidth=4;ctx.setLineDash([15,9]);
        for(const offset of b.attack==='fan'?[-.075,0,.075]:[0]){
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle+offset)*length,y+Math.sin(angle+offset)*length);ctx.stroke();
        }
        ctx.setLineDash([]);ctx.translate(b.targetX,b.targetY);
        ctx.strokeStyle='#fff1c5';ctx.beginPath();ctx.arc(0,0,27,0,Math.PI*2);ctx.stroke();
        for(let i=0;i<4;i++){ctx.rotate(Math.PI/2);ctx.beginPath();ctx.moveTo(20,0);ctx.lineTo(36,0);ctx.stroke();}
      }
      else if(b.attack==='slam'){
        const x=b.destination+b.w/2;
        ctx.beginPath();ctx.ellipse(x,FLOOR-5,88,13,0,0,7);ctx.fill();
        ctx.strokeStyle='#ffdda4';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x,FLOOR-86);ctx.lineTo(x,FLOOR-15);
        ctx.lineTo(x-14,FLOOR-30);ctx.moveTo(x,FLOOR-15);ctx.lineTo(x+14,FLOOR-30);ctx.stroke();
      }
      else if(b.lanes?.length){
        ctx.globalAlpha=.85;ctx.strokeStyle='#ffce76';ctx.lineWidth=4;ctx.setLineDash([18,10]);
        for(const height of new Set(b.lanes)){
          ctx.beginPath();ctx.moveTo(b.x+b.w/2,FLOOR-height);
          ctx.lineTo(b.dir<0?b.arena-100:w.def.length,FLOOR-height);ctx.stroke();
        }
      }else if(b.attack==='charge'){
        ctx.fillRect(Math.min(b.x,b.destination),FLOOR-8,Math.abs(b.x-b.destination)+b.w,8);
        ctx.translate(b.destination+b.w/2,FLOOR-18);ctx.scale(b.dir,1);
        for(const x of [0,-24,-48]){ctx.beginPath();ctx.moveTo(x,-28);ctx.lineTo(x+16,-14);ctx.lineTo(x,0);ctx.fill();}
      }
      ctx.restore();text('!',b.x+b.w/2,b.y-38,35,'#ffcf79');
    }
    if(g.armored){
      ctx.save();ctx.strokeStyle='#a5d5ff';ctx.lineWidth=6;
      ctx.beginPath();ctx.arc(b.x+b.w/2,b.y+b.h/2,66,(b.dir===1?0:Math.PI)-1.1,(b.dir===1?0:Math.PI)+1.1);
      ctx.stroke();ctx.restore();
    }
    if(g.duelOpen||!w.def.duel&&b.phase==='recover'){
      ctx.save();ctx.strokeStyle='#aefcb6';ctx.lineWidth=5;
      ctx.beginPath();ctx.ellipse(b.x+b.w/2,FLOOR,60,11,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    let frame=b.phase==='tell'?5:b.phase==='attack'?7:1+Math.floor(t*5)%3;
    const name=b.kind==='chips'?(b.phase==='attack'?'chips_fire':'chips_idle'):b.kind==='poot'?(b.phase==='attack'?'poot_fire':'poot_idle'):b.enraged?`${b.prefix}gold${1+Math.floor(t*6)%5}`:`${b.prefix}${frame}`;
    sprite(spriteViews[name]?name:`${b.prefix}1`,b.x+b.w/2,b.y+b.h,b.h+20,b.dir<0,b.flash>0?(motion&&Math.floor(t*30)%2?.55:.8):1);
  }
  for(const s of g.shots){
    const color=s.friendly?(s.kind==='return'?'#bbf0c0':s.charged?'#fff3b6':'#ffe1a3'):'#ff9259';ctx.fillStyle=color;ctx.strokeStyle=color;
    if(s.kind==='axe'){ctx.save();ctx.translate(s.x,s.y);ctx.rotate(t*9);sprite('prop_axe',0,15,30);ctx.restore();}
    else if(s.kind==='wave'){ctx.lineWidth=4;ctx.beginPath();ctx.arc(s.x,s.y,14,Math.PI,0);ctx.stroke();}
    else {
      ctx.save();ctx.translate(s.x,s.y);ctx.rotate(Math.atan2(s.vy,s.vx));
      ctx.shadowColor=color;ctx.shadowBlur=8;
      ctx.beginPath();ctx.moveTo(s.friendly?-24:-45,0);ctx.lineTo(0,-4);ctx.lineTo(0,4);ctx.fill();
      ctx.beginPath();ctx.ellipse(0,0,10,s.friendly?3:6,0,0,Math.PI*2);
      ctx.fillStyle=s.friendly?color:'#fff4ce';ctx.fill();
      if(!s.friendly){ctx.strokeStyle='#c43618';ctx.lineWidth=2;ctx.stroke();}
      ctx.restore();
    }
  }
  const p=g.player,feet=p.y+p.h,ground=surfaceBelow(g,p.x+21,feet);shadow(p.x+21,ground,Math.max(10,24-(ground-feet)*.035));
  if(g.noonTime>0){ctx.save();ctx.strokeStyle='#ffe4a3';ctx.globalAlpha=.55;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x+21,feet-40,34,57,0,0,7);ctx.stroke();if(motion){for(let i=0;i<4;i++)drawStar(p.x+21+Math.cos(t*5+i*1.57)*38,feet-40+Math.sin(t*5+i*1.57)*49,4,'#ffe4a3');}ctx.restore();}
  const pimpMode=w.def.training||w.def.meleeOnly;
  let pose='idle',prefix=pimpMode?'rl_sugarwolf_slap_':'rl_sugarwolf_gun_';
  if(p.action>0)pose=p.actionKind==='slap'?'slap2':'shoot';else if(p.roll>0||p.ground&&p.duck)pose='crouch';else if(!p.ground)pose='jump';else if(Math.abs(p.vx)>35)pose=`walk${Math.floor((p.stride||0)/32)%6}`;
  let name=pose.startsWith('walk')?'sugar_'+pose:prefix+pose;
  if(pose==='slap2'){
    name='pimp_'+slapPose(p.action);
  }else if(pimpMode&&pose==='idle')name='pimp_ready';else if(pimpMode&&pose==='crouch')name='pimp_low';
  if(!spriteViews[name])name=prefix+'idle';
  let alpha=p.invuln>0?(motion?(Math.floor(t*14)%2?.45:1):.7):1;if(g.dead)alpha=.35;
  const playerHeight=109*(crops[name]?.h||480)/480;
  ctx.save();if(FRAMES[name]?.bodyHeight){
    const f=FRAMES[name],scale=109/f.bodyHeight,xScale=scale*(g.items.slap?1.18:1),r=crops[name];
    ctx.translate(p.x+p.w/2,p.y+p.h+2);ctx.scale(p.dir*xScale,scale);ctx.globalAlpha=alpha;
    const view=spriteViews[name];ctx.drawImage(view,r.x-f.anchorX-2,r.y-f.baseY-2);
  }else if(p.roll>0){ctx.translate(p.x+p.w/2,p.y+p.h-24);if(motion)ctx.rotate(p.dir*(1-p.roll/.26)*Math.PI*2);sprite(name,0,35,playerHeight,p.dir<0,alpha);}else{
    ctx.translate(p.x+21,feet+2);
    if(motion){const squash=(p.landing||0)/.16;ctx.scale(1+squash*.09,1-squash*.09);ctx.rotate(p.vx/340*.035-p.dir*(p.recoil||0)*.32);}
    if(pose==='shoot'&&p.ground&&Math.abs(p.vx)>35){
      ctx.save();ctx.beginPath();ctx.rect(-90,-42,180,46);ctx.clip();sprite('sugar_walk'+(Math.floor((p.stride||0)/32)%6),0,0,109,p.dir<0,alpha);ctx.restore();
      ctx.save();ctx.beginPath();ctx.rect(-160,-160,320,118);ctx.clip();sprite(name,0,0,playerHeight,p.dir<0,alpha);ctx.restore();
    }else sprite(name,0,0,pose.startsWith('walk')?109:playerHeight,p.dir<0,alpha);
  }ctx.restore();
  if(motion&&p.recoil>.058&&p.actionKind==='fire'&&p.roll<=0){
    ctx.save();ctx.translate(p.x+21+p.dir*58,p.y+34);ctx.scale(p.dir,1);
    ctx.globalAlpha=p.recoil/.12;ctx.fillStyle='#ffdf88';ctx.beginPath();
    ctx.moveTo(0,0);for(const [x,y] of [[22,-9],[16,-3],[40,0],[16,3],[22,9]])ctx.lineTo(x,y);
    ctx.fill();ctx.restore();
  }
  if(p.action>0&&p.actionKind==='slap'&&slapPose(p.action)==='extend'){
    const tip=p.x+p.w/2+p.dir*slapReach(p.action,g.items.slap);
    ctx.save();ctx.globalAlpha=.65;ctx.strokeStyle='#ffe1a0';ctx.lineWidth=3;
    for(const dy of [-20,0,20]){ctx.beginPath();ctx.moveTo(tip+p.dir*5,p.y+20+dy);ctx.lineTo(tip+p.dir*18,p.y+20+dy*1.35);ctx.stroke();}ctx.restore();
  }
  if(g.marshal){drawStar(p.x+p.w/2,p.y-41+Math.sin(t*3)*4,10,'#f8db86');}
  if(g.goldSpur&&p.roll>0){
    const trail=motion?3:1;
    for(let i=0;i<trail;i++){
      const d=(i+1)*23;
      sprite('trail_chip',p.x+21-p.dir*d,feet-6-Math.sin(p.roll*12+i)*10,23-i*3,false,1-i*.25);
    }
  }
  if(g.shield){ctx.strokeStyle='#c8dfa77a';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x+p.w/2,p.y+p.h/2,38,60,0,0,7);ctx.stroke();}
  for(const q of g.particles){ctx.globalAlpha=clamp(q.life/q.max,0,1);ctx.fillStyle=q.color;ctx.fillRect(q.x-q.r/2,q.y-q.r/2,q.r,q.r);}ctx.globalAlpha=1;
  if(motion)for(const hit of g.impacts){
    const progress=1-hit.life/.22;ctx.save();ctx.translate(hit.x,hit.y);ctx.globalAlpha=1-progress;ctx.strokeStyle=hit.kind==='parry'?'#c9f8db':hit.kind==='guard'?'#b4d2ff':'#ffe6ac';ctx.lineWidth=3*(1-progress)+1;
    const radius=12+progress*(hit.kind==='keg'?134:hit.kind==='anvil'?60:38);ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(Math.cos(a)*(radius+5),Math.sin(a)*(radius+5));ctx.lineTo(Math.cos(a)*(radius+17),Math.sin(a)*(radius+17));ctx.stroke();}ctx.restore();
  }
  for(const f of g.texts){ctx.globalAlpha=Math.min(1,f.life*2);text(f.text,f.x,f.y,12,f.color);}ctx.globalAlpha=1;ctx.restore();
  if(motion&&g.hurtFlash>0){ctx.strokeStyle=`rgba(176,48,26,${g.hurtFlash*.9})`;ctx.lineWidth=22;ctx.strokeRect(0,0,sceneWidth,HEIGHT);}
  if(g.dead){ctx.fillStyle='#160c08aa';ctx.fillRect(0,0,sceneWidth,HEIGHT);text('BACK IN THE SADDLE…',sceneWidth/2,HEIGHT/2,30,'#efd4a1','center','Rye');}
  // Fine dust drifts at a fixed cost, away from the combat silhouette.
  if(motion){ctx.fillStyle='#f4dbad55';for(let i=0;i<14;i++){const x=(i*107+t*12)%sceneWidth,y=170+(i*59)%270+Math.sin(t+i)*5;ctx.fillRect(x,y,2,2);}}
}
function render(){
  const scale=canvas.height/HEIGHT;
  ctx.setTransform(scale,0,0,scale,0,0);ctx.imageSmoothingEnabled=true;
  if(game)drawWorld(game);else{ctx.fillStyle='#17130f';ctx.fillRect(0,0,sceneWidth,HEIGHT);}
}
function resize(){
  const bounds=canvas.getBoundingClientRect();
  const size=canvasSize(bounds.width,bounds.height,devicePixelRatio||1);
  const changed=canvas.width!==size.width||canvas.height!==size.height;
  if(changed){canvas.width=size.width;canvas.height=size.height;}
  sceneWidth=HEIGHT*canvas.width/canvas.height;
  if(game){
    game.sceneWidth=sceneWidth;
    game.updateCamera();
  }
  render();
}
addEventListener('resize',resize);
new ResizeObserver(resize).observe(canvas);
window.visualViewport?.addEventListener('resize',resize);
function frame(now){
  const delta=Math.min((now-lastTime)/1000,.1);lastTime=now;
  if(mode==='playing'&&game){
    accumulator+=delta;let first=true,input;
    while(accumulator>=1/60&&mode==='playing'){
      if(first){input=readInput();first=false;}else input={...input,jump:false,roll:false,reload:false,interact:false,special:false};
      if(mode!=='playing')break;accumulator-=1/60;game.step(1/60,input);processEvents();
    }
    if(!first&&mode==='playing'){if(game.reload>0||game.world.boss?.active||now-lastHudTime>=50){updateHud();lastHudTime=now;}render();}
  }else{accumulator=0;pollMenuPad(now);}
  requestAnimationFrame(frame);
}
async function loadAssets(){
  // Only the prepared sprites and scenery need to remain referenced during play.
  const images={};
  let count=0;const failures=[];const entries=Object.entries(ASSETS);
  await Promise.all(entries.map(([name,url])=>new Promise(resolve=>{
    const im=new Image();im.onload=()=>{images[name]=im;done();};im.onerror=()=>{failures.push(name);done();};
    const done=()=>{count++;$('loading-progress').style.width=`${count/entries.length*80}%`;$('loading-text').textContent=`Packing the saddle · ${Math.round(count/entries.length*80)}%`;resolve();};im.src=url;
  })));
  if(failures.length)throw new Error('Missing art '+failures.join(', '));
  const prepared=await prepareArtwork(images,FRAMES,progress=>{
    const percent=Math.round(80+progress*20);
    $('loading-progress').style.width=percent+'%';
    $('loading-text').textContent='Preparing the trail · '+percent+'%';
  });
  Object.assign(crops,prepared.crops);Object.assign(spriteViews,prepared.views);
  scenery=prepareScenery(images,crops);scenery.lanternGlow=prepareLanternGlow();
  scenery.haze=prepareLanternGlow('#b4dadc88','#b4dadc00');
  assetsReady=true;$('loading').hidden=true;resize();intro();lastTime=performance.now();requestAnimationFrame(frame);
  if(!storageOK)toast('Browser storage is unavailable. Progress will last for this session.');
}
loadAssets().catch(error=>{
  $('loading').hidden=false;
  $('loading').innerHTML=`<div class="load-error"><h2>The wagon lost a wheel.</h2><p>Some game art couldn’t load. Check your connection and try again.</p><button class="primary" id="retry-load">Try again</button></div>`;$('retry-load').onclick=()=>location.reload();
  console.error('The game could not start.',error);
});

function dangerTag(line,x,y){
  ctx.font='bold 17px Arial';
  const w=ctx.measureText(line).width/2+10;
  ctx.fillStyle='#27140df5';ctx.strokeStyle='#ffbc50';ctx.lineWidth=1.5;
  ctx.fillRect(x-w,y-20,w*2,28);ctx.strokeRect(x-w,y-20,w*2,28);
  text(line,x,y,17,'#ffdc85');
}

function drawObstacles(g,motion){
  for(const o of g.obstacles){
    if(o.phase==='cleared'||o.x>g.cam+g.viewWidth+170||o.x+o.w<g.cam-170)continue;
    const x=o.x+o.w/2,y=o.y+o.h/2,warning=o.phase==='warning';
    const left=o.duration?o.timer/o.duration:0;
    const oscillation=motion?Math.sin(g.time*16):0;
    ctx.save();
    shadow(x,FLOOR,o.w*.58);
    if(o.kind==='keg'&&o.phase==='fuse'){
      ctx.beginPath();ctx.arc(x,y,o.radius,0,Math.PI*2);
      ctx.fillStyle='rgba(238,50,5,'+(.13+.04*oscillation)+')';ctx.fill();
      ctx.lineWidth=4;ctx.strokeStyle='#db3d1b';ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,o.radius,-Math.PI/2,Math.PI*(left*2-.5));
      ctx.strokeStyle='#ffda6b';ctx.stroke();
      dangerTag('SLAP FUSE',x,o.y-40);
      drawStar(x+3,o.y,10+oscillation*2,'#fff3aa');
    }
    if(o.kind==='anvil'){
      if(o.phase!=='falling'){
        ctx.lineWidth=6;ctx.strokeStyle='#382012';ctx.beginPath();
        ctx.moveTo(x,-80);ctx.lineTo(x,o.y+12);ctx.stroke();
        ctx.lineWidth=3;ctx.strokeStyle='#a16f35';ctx.setLineDash([6,2]);ctx.stroke();ctx.setLineDash([]);
      }
      if(warning||o.phase==='falling'){
        ctx.fillStyle='#ef231f35';ctx.fillRect(o.x,o.y+o.h,o.w,FLOOR-o.y-o.h);
        ctx.strokeStyle='#ffe595';ctx.lineWidth=2;ctx.setLineDash([9,8]);ctx.beginPath();
        for(const edge of [o.x,o.x+o.w]){
          ctx.moveTo(edge,o.y+o.h);ctx.lineTo(edge,FLOOR);
        }
        ctx.stroke();ctx.setLineDash([]);
        ctx.fillStyle='#9f2011';ctx.fillRect(o.x-8,FLOOR-10,o.w+16,16);
        ctx.beginPath();ctx.strokeStyle='#ffce5d';ctx.lineWidth=6;
        for(let i=0;i<=o.w;i+=14){ctx.moveTo(o.x+i-4,FLOOR+4);ctx.lineTo(o.x+i+5,FLOOR-8);}
        ctx.stroke();
        if(warning){
          dangerTag('ANVIL ↓',x,FLOOR-121);
          ctx.fillStyle='#ffd75d';ctx.fillRect(o.x,FLOOR-110,o.w*left,4);
        }
      }
    }
    if(o.kind==='wheel'){
      if(warning){
        dangerTag('SLAP BACK',x,o.y-24);
        for(let i=0;i<3;i++){
          const a=x+o.dir*(48+16*i+oscillation*4);
          ctx.beginPath();ctx.moveTo(a,y-12);ctx.lineTo(a+o.dir*10,y);ctx.lineTo(a,y+12);
          ctx.lineWidth=8;ctx.strokeStyle='#511c0e';ctx.stroke();
          ctx.lineWidth=4;ctx.strokeStyle='#ffcd54';ctx.stroke();
        }
      }
      if(o.phase==='returned'){
        ctx.strokeStyle='#a3ffce';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,o.w*.53,0,2*Math.PI);ctx.stroke();
        if(motion)for(let i=-1;i<=1;i++){
          ctx.fillStyle='#98ffcc99';ctx.fillRect(x-o.dir*39,y+i*14,-o.dir*(i?42:68),3);
        }
      }
    }
    ctx.translate(x,y);
    if(o.kind==='wheel'&&motion)ctx.rotate(o.angle);
    ctx.drawImage(spriteViews['trail_'+o.kind],-o.w/2,-o.h/2,o.w,o.h);
    ctx.restore();
  }
}

function drawEvidence(s,g){
  const motion=effectsEnabled();
  const lift=motion?Math.sin(g.time*3+s.x)*5:0;
  ctx.translate(0,-39+(s.found?0:lift));ctx.rotate(s.found?.08:-.12);
  if(!s.found){
    ctx.shadowColor='#ffbe43';ctx.shadowBlur=12;
    sprite('trail_card',0,32,64);
    ctx.shadowBlur=0;
    drawStar(24,-31,7,'#fff3a6');
    return;
  }
  if(motion&&s.fx>3.7)ctx.scale(.1+.9*(4-s.fx)/.3,1);
  ctx.fillStyle='#ffedc2';ctx.fillRect(-21,-30,42,60);
  ctx.strokeStyle='#753415';ctx.lineWidth=2;ctx.strokeRect(-21,-30,42,60);
  const ink='♥♦'.includes(s.card[1])?'#9b1c13':'#271a11';
  text(s.card[0],0,-5,20,ink,'center','Rye');text(s.card[1],0,21,26,ink,'center','Georgia');
}

function drawSecrets(g){
  for(const s of g.secrets){
    if(s.x<g.cam-80||s.x>g.cam+g.viewWidth+80)continue;ctx.save();ctx.translate(s.x,s.y);
    if(s.kind==='deck'){drawEvidence(s,g);ctx.restore();continue;}
    if(s.kind==='hack'){sprite(s.found?'hack_tip':'hack_idle',0,0,133,g.player.x<s.x);text('HACK BENJAMIN',0,-150,10,'#e8cf96');}
    else{const name=({paper:'sign',crate:'stash',jail:'coffin'})[s.kind]||s.kind;
      const size=({bucket:42,cactus:80,hitch:85,barrel:67,population:124,sign:89,pot:45,hat:57,piano:96,jar:40,chair:88,bell:100,chicken:45,rock:37,coffin:98,cards:40,watch:42,rope:44,shovel:90,stash:51})[name]||60;
      sprite('prop_'+name,0,2,size);
      if(s.kind==='population'){text('MUD BUG',0,-86,12,'#3d2313','center','Rye');text('POPULATION',0,-68,7,'#4c321b');text(String(Math.max(1,69-g.kills)),0,-44,17,'#3d2313');}
    }
    if(!s.found){ctx.globalAlpha=.45+.4*Math.sin(g.time*3+s.x);drawStar(25,-74,4,'#f4ce7e');ctx.globalAlpha=1;}
    if(s.fx>0){
      const t=4-s.fx;ctx.globalAlpha=Math.min(1,s.fx);
      if(s.effect==='notes'){for(let i=0;i<4;i++)text('♪',Math.sin(t*2+i)*28,-70-t*19-i*15,19,'#e9ce8c');}
      else if(s.effect==='horse'){ctx.setLineDash([7,7]);ctx.strokeStyle='#eddbb588';ctx.beginPath();ctx.ellipse(0,-90,48,20,0,0,7);ctx.stroke();ctx.beginPath();ctx.moveTo(29,-90);ctx.lineTo(45,-125);ctx.lineTo(61,-116);ctx.moveTo(-28,-78);ctx.lineTo(-32,-44);ctx.moveTo(28,-78);ctx.lineTo(32,-44);ctx.stroke();}
      else if(s.effect==='mustache'){ctx.fillStyle='#241711';ctx.beginPath();ctx.ellipse(-12,-80,16,7,-.2,0,7);ctx.ellipse(12,-80,16,7,.2,0,7);ctx.fill();}
      else if(s.effect==='chickens')for(let i=0;i<4;i++)text('EGG',-60+i*38,-70-Math.abs(Math.sin(t*3+i))*25,10,'#efe1b3');
      else if(s.effect==='tumbleweeds'){ctx.strokeStyle='#ceac78';for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(t*65+i*35-80,-15,13,0,7);ctx.stroke();}}
      else if(s.effect==='boot'){ctx.fillStyle='#574031';ctx.fillRect(t*10,-90-Math.sin(t)*40,14,30);ctx.fillRect(t*10,-65-Math.sin(t)*40,28,9);}
      else if(s.effect==='ghost'){ctx.fillStyle='#f5e4c177';ctx.beginPath();ctx.arc(0,-80-Math.sin(t*2)*10,16,Math.PI,0);ctx.lineTo(16,-48);ctx.lineTo(0,-54);ctx.lineTo(-16,-48);ctx.fill();}
      else {for(let i=0;i<5;i++)drawStar(Math.sin(i+t)*40,-55-t*12-i*7,5,'#e8c575');}
    }
    ctx.restore();
  }
}

function surfaceBelow(g,x,feet){
  let y=HEIGHT+160;
  for(const q of g.world.platforms)if(x>=q.x&&x<=q.x+q.w&&q.y>=feet-5)y=Math.min(y,q.y);
  return y;
}
// Small original prop illustrations are drawn once, then reused as sprites.
function drawStashes(g,motion){
  for(const c of g.world.stashes){if(c.x<g.cam-100||c.x>g.cam+g.viewWidth+100)continue;shadow(c.x+25,c.y+49,31);sprite(c.broken?'prop_stash_broken':'prop_stash',c.x+25,c.y+51,c.broken?36:56);if(!c.broken&&Math.abs(g.player.x-c.x)<140)text('SMASH FOR GOLD',c.x+25,c.y-18,9,'#f7dc9d');}
}
function drawLivingTrail(g,motion){
  const saloon=g.world.def.bg==='bg_saloon',woods=g.world.def.training,t=motion?g.time:0;
  if(saloon){
    const first=Math.floor(g.cam/580);
    for(let i=first;i<=Math.ceil((g.cam+g.viewWidth)/580);i++){
      const x=i*580+290,y=215+(i%2)*20;ctx.save();ctx.translate(x,y-75);ctx.rotate(Math.sin(t*1.25+i)*.035);
      ctx.strokeStyle='#26180f';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-100);ctx.lineTo(0,75);ctx.stroke();
      ctx.translate(0,75);ctx.drawImage(scenery.lanternGlow,-96,-93,192,192);
      sprite('prop_lantern',0,30,67);ctx.restore();
    }
  }else if(!woods&&g.world.def.bg!=='bg_cellar'){
    const first=Math.floor(g.cam/850);
    for(let i=first;i<=Math.ceil((g.cam+g.viewWidth)/850);i++){
      const x=i*850+(t*23+i*157)%700,ground=surfaceBelow(g,x,FLOOR);
      if(ground!==FLOOR)continue;
      shadow(x,FLOOR,16);ctx.save();ctx.translate(x,FLOOR-16-Math.abs(Math.sin(t*2+i))*3);ctx.rotate(t*1.4+i);sprite('prop_tumbleweed',0,19,38);ctx.restore();
    }
  }
  if(woods&&motion){ctx.fillStyle='#c8ae6a88';for(let i=0;i<8;i++){const x=g.cam+(i*173+t*18)%g.viewWidth,y=110+(i*61+t*25)%380;ctx.save();ctx.translate(x,y);ctx.rotate(t+i);ctx.beginPath();ctx.ellipse(0,0,5,2,0,0,7);ctx.fill();ctx.restore();}}
}

function prepareLanternGlow(inner='#f9bc5940',outer='#f9bc5900'){
  const cv=document.createElement('canvas');cv.width=cv.height=192;const c=cv.getContext('2d');
  const light=c.createRadialGradient(96,96,1,96,96,96);light.addColorStop(0,inner);light.addColorStop(1,outer);c.fillStyle=light;c.fillRect(0,0,192,192);return cv;
}
siteReport('hello');
