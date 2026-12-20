import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,defaultSave,sanitizeSave,purchase,BOUNTIES,bountyProgress} from '../src/core.js';
const ticks=(g,n,input={})=>{for(let i=0;i<n;i++)g.step(1/60,input);};

test('purchased cylinder and reload work after save, chapter changes and a Chips duel',()=>{
  let save=defaultSave();save.coins=10000;save.unlocked=12;
  assert.ok(purchase(save,'cylinder'));assert.ok(purchase(save,'reload'));
  save=sanitizeSave(JSON.parse(JSON.stringify(save)));
  for(const chapter of [1,11,12,2]){
    const g=new Game(chapter,save.settings,save.items);g.world.enemies=[];
    const duel=chapter===12;assert.equal(g.maxAmmo,duel?6:8);
    g.fire();g.reloadGun();ticks(g,duel?38:45);assert.ok(g.reload>0);
    ticks(g,3);assert.equal(g.reload,0);assert.equal(g.ammo,duel?6:8);
    assert.equal(save.items.cylinder,true);assert.equal(save.items.reload,true);
  }
});
test('duel bounty excludes the approach and previous attempts, then survives a won checkpoint',()=>{
  const g=new Game(12);ticks(g,600);assert.equal(g.duelTime,0);
  g.player.x=g.world.boss.arena;g.updateBoss(.02);assert.ok(g.duelTime>0);
  g.duelTime=95;g.retry();assert.equal(g.duelTime,0);assert.equal(g.world.boss.active,false);
  // A reload restarts an unfinished boss, so its attempt clock also starts fresh.
  g.duelTime=48;const save=defaultSave();save.unlocked=12;save.run=g.snapshot();
  assert.equal(new Game(12,{}, {},sanitizeSave(save).run).duelTime,0);
  g.duelTime=62.2;g.world.boss.dead=true;save.run=g.snapshot();
  const restored=new Game(12,{}, {},sanitizeSave(save).run);assert.equal(restored.duelTime,63);
  restored.time=400;restored.complete=true;
  const bounty=BOUNTIES.find(b=>b.id==='12-time');assert.equal(bountyProgress(bounty,restored).earned,true);
  restored.duelTime=90.01;assert.equal(bountyProgress(bounty,restored).earned,false);
  assert.equal(restored.complete,true,'missing a bonus never prevents chapter completion');
});
