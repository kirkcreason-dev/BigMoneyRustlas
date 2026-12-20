import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,HEIGHT,FLOOR,CHAPTERS,defaultSave,sanitizeSave,startRematch,recordRematch,settleRun} from '../src/core.js';
import {soundCue} from '../src/audio.js';
import {SOUND_ASSETS} from '../src/sound-bank.js';

const ticks=(game,count,input={})=>{for(let i=0;i<count;i++)game.step(1/60,input);};
const unlocked=()=>({...defaultSave(),unlocked:12,coins:357,run:new Game(2).snapshot()});

test('the gold zone completes manual and automatic reloads with both cylinders and saves the count',()=>{
  for(const items of [{},{reload:true,cylinder:true}])for(const auto of [false,true]){
    const g=new Game(1,{},items);
    if(auto)g.ammo=1;
    g.fire();if(!auto)g.tapReload();
    assert.equal(g.reload,g.reloadDuration);
    ticks(g,Math.floor(30*g.reloadDuration));assert.equal(g.reloadWindow,true);
    g.step(1/60,{reload:true});
    assert.equal(g.reload,0);assert.equal(g.ammo,g.maxAmmo);assert.equal(g.quickLoads,1);
    assert.equal(g.events.filter(e=>e.type==='quick-load').length,1);
    const saved=sanitizeSave({...defaultSave(),run:g.snapshot()});
    assert.equal(new Game(1,{},items,saved.run).quickLoads,1);
  }
});
test('a missed attempt cannot be spammed, adds no delay and cannot bypass the training or duel rules',()=>{
  const g=new Game(1);g.fire();g.tapReload();ticks(g,40,{reload:true});
  assert.ok(g.reload>0);assert.equal(g.quickLoads,0);ticks(g,33);
  assert.equal(g.reload,0);assert.equal(g.ammo,6);
  const lesson=new Game(10);lesson.ammo=0;lesson.tapReload();assert.equal(lesson.reload,0);
  const duel=new Game(12);duel.fire();duel.tapReload();ticks(duel,20);
  assert.equal(duel.reloadWindow,false);duel.tapReload();assert.ok(duel.reload>0);assert.equal(duel.quickLoads,0);
});
test('a duel shot on green counts across the street, a guarded shot and parry do not',()=>{
  for(const [phase,returned,damage] of [['recover',false,1],['idle',false,0],['attack',true,0]]){
    const g=startRematch(unlocked(),12),b=g.world.boss;g.updateBoss(.01);
    b.phase=phase;g.fire();b.phase=returned?'recover':'idle';
    if(returned)g.shots[0].kind='return';
    for(let n=0;n<58;n++)g.updateShots(1/60);
    assert.equal(b.hp,b.maxHp-damage);
    if(phase==='idle')assert.ok(g.events.some(e=>e.type==='guard'));
  }
});
test('the second draw clears the old volley even on the frame of a simultaneous hit',()=>{
  const g=startRematch(unlocked(),12),b=g.world.boss;g.updateBoss(.01);
  b.hp=1;b.phase='attack';g.fire();g.shots[0].x=b.x;
  g.shots.push({x:g.player.x+21,y:g.player.y+20,vx:0,vy:0,life:1,r:7,friendly:false});
  g.updateShots(1/60);assert.equal(b.phase,'rage');assert.equal(g.hp,2);assert.equal(g.shots.length,0);
});
test('rematches require an unlocked showdown, cannot replace a checkpoint or pay out, and keep per-difficulty records',()=>{
  assert.equal(startRematch(defaultSave(),4),null);assert.equal(startRematch(unlocked(),1),null);
  const save=unlocked(),before=structuredClone(save);
  for(const [difficulty,time,record,best] of [['outlaw',32,true,32000],['outlaw',38,false,32000],['story',37,true,37000],['outlaw',28,true,28000]]){
    save.settings.difficulty=difficulty;
    const g=startRematch(save,4);ticks(g,1);
    assert.ok(g.world.boss.active);assert.equal(g.secrets.length,0);
    for(const key of ['checkpoints','pickups','stashes','enemies'])assert.equal(g.world[key].length,0);
    g.time=time;g.damageBoss(100,'slap');
    assert.ok(g.complete);assert.equal(settleRun(save,g),null);
    assert.deepEqual(recordRematch(save,g),{ms:time*1000,record,best});
    assert.equal(recordRematch(save,g),null);
  }
  assert.deepEqual({...save,rematches:{}},before);
  save.rematches['1-outlaw']=99;save.rematches['6-legend']=-2;
  assert.deepEqual(sanitizeSave(save).rematches,{'4-outlaw':28000,'4-story':37000});
});
test('every default rematch punishes stationary fire and ends on a loss without automatic campaign respawn',()=>{
  for(const n of [4,6,9,12]){
    const save=unlocked(),before=structuredClone(save),g=startRematch(save,n);
    ticks(g,60*35,{fire:true});
    assert.ok(g.complete&&g.dead,'chapter '+n);
    assert.equal(g.hits,n===12?2:5);
    assert.equal(g.events.filter(e=>e.type==='rematch-loss').length,1);
    assert.equal(recordRematch(save,g),null);assert.equal(settleRun(save,g),null);assert.deepEqual(save,before);
  }
});
test('boss camera frames both fighters through rotations in either direction',()=>{
  for(const n of [4,6,9,12]){
    const g=startRematch(unlocked(),n),b=g.world.boss,p=g.player;ticks(g,1);
    for(const [width,height] of [[430,385],[932,228],[320,470],[619,123],[1280,720]]){
      for(const x of [b.arena-100,b.x+50,g.world.def.length-p.w]){
        p.x=x;g.sceneWidth=HEIGHT*width/height;g.updateCamera();
        assert.ok(g.cam>=0&&g.cam<=Math.min(p.x,b.x));
        assert.ok(g.cam+g.viewWidth>=Math.max(p.x+p.w,b.x+b.w));
      }
    }
  }
});
test('each trail marks real wells, resumes at the last one, and points to its exit',()=>{
  for(let n=1;n<=CHAPTERS.length;n++){
    const g=new Game(n);
    for(const [i,well] of g.world.checkpoints.entries()){
      assert.equal(g.trailStatus().next,well.x);
      g.player.x=well.x;g.updatePickups(1/60);
      assert.equal(g.trailStatus().reached,i+1);
      assert.deepEqual(new Game(n,{}, {},g.snapshot()).trailStatus(),g.trailStatus());
    }
    assert.equal(g.trailStatus().next,g.world.exit);
    g.player.x=g.world.exit+60;assert.equal(g.trailStatus().progress,100);
  }
});
test('Stank lands on his warning, Poot fires the advertised lanes and Tank can be countered',()=>{
  const stank=startRematch(unlocked(),4),s=stank.world.boss;s.attackCount=1;
  s.active=true;stank.chooseBossAttack(s);const target=s.destination;stank.player.x+=420;
  for(let i=0;i<100&&s.phase!=='recover';i++)stank.updateBoss(1/60);
  assert.equal(s.x,target);assert.equal(s.y,FLOOR-s.h);assert.equal(stank.shots.length,2);
  for(const difficulty of ['story','outlaw','legend']){
    const save=unlocked();save.settings.difficulty=difficulty;
    const poot=startRematch(save,6),p=poot.world.boss;p.active=true;p.enraged=true;
    poot.chooseBossAttack(p);assert.deepEqual(p.lanes,[35,73,111,35]);
    for(let i=0;i<100&&p.phase!=='recover';i++)poot.updateBoss(1/60);
    assert.deepEqual(poot.shots.map(s=>FLOOR-s.y),p.lanes);
  }
  const tank=startRematch(unlocked(),9),b=tank.world.boss;b.active=true;tank.chooseBossAttack(b);
  tank.damageBoss();assert.equal(b.hp,b.maxHp);
  tank.damageBoss(3,'parry');tank.damageBoss(2,'slap');assert.equal(b.hp,b.maxHp-5);
  b.phase='recover';tank.damageBoss();assert.equal(b.hp,b.maxHp-6);
});
test('rolling through a burst rewards one close call and never charges the final pistol duel',()=>{
  for(const n of [2,12]){
    const g=new Game(n);
    for(let i=0;i<3;i++)g.shots.push({x:130,y:g.player.y+25,vx:0,vy:0,r:6,life:1,friendly:false});
    g.step(1/60,{roll:true});assert.equal(g.hp,g.maxHp);assert.equal(g.noon,n===12?0:14);
    assert.equal(g.events.filter(e=>e.type==='clean-dodge').length,n===12?0:1);
  }
  for(const cue of ['clean-dodge','rally','guard','quick-load'])assert.ok(SOUND_ASSETS[soundCue(cue)]);
});
test('backtracking after skipping a well preserves the furthest checkpoint, including on resume',()=>{
  const g=new Game(1),[first,second]=g.world.checkpoints;
  g.player.x=second.x;g.updatePickups(1/60);g.hp--;
  g.player.x=first.x;g.updatePickups(1/60);
  assert.equal(g.checkpoint,second.x);assert.equal(g.hp,g.maxHp-1);
  const restored=new Game(1,{}, {},g.snapshot());
  assert.equal(restored.player.x,second.x);assert.equal(restored.trailStatus().reached,2);
  assert.equal(g.events.filter(e=>e.type==='checkpoint').length,1);
});
