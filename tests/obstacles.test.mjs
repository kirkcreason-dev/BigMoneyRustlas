import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,CHAPTERS,FLOOR,defaultSave,sanitizeSave,startRematch} from '../src/core.js';
import {makeObstacles,hitObstacle,stepObstacles} from '../src/obstacles.js';
import {SECRETS} from '../src/secrets.js';

const tick=(g,n,input={})=>{for(let i=0;i<n;i++)g.step(1/60,input);};
const center=o=>o.x+o.w/2;
const stand=(g,x)=>Object.assign(g.player,{x:x-g.player.w/2,ground:true,y:FLOOR-g.player.h});
const events=(g,name)=>g.events.filter(e=>e.type===name).length;
function scene(chapter,kind){
  const g=new Game(chapter),o=g.obstacles.find(item=>item.kind===kind);
  g.obstacles=[o];
  for(const key of ['enemies','pickups','stashes'])g.world[key]=[];
  return [g,o];
}
function outlaw(g,id,x){
  const foe={id,x:x-21,y:FLOOR-74,w:42,h:74,hp:4,maxHp:4,dead:false,dir:-1,img:'e_shadow'};
  g.world.enemies.push(foe);
  return foe;
}

test('all 30 obstacles have ground, clear wells and secrets, and stay outside every boss encounter',()=>{
  const ids=new Set();
  for(let n=1;n<=CHAPTERS.length;n++){
    const g=new Game(n);
    if(g.world.boss){
      assert.equal(g.obstacles.length,0);
      assert.equal(startRematch({...defaultSave(),unlocked:12},n).obstacles.length,0);
      continue;
    }
    assert.ok(g.obstacles.length>=3);
    for(const o of g.obstacles){
      ids.add(o.id);
      const x=center(o);
      assert.ok(g.world.platforms.some(p=>p.ground&&p.y===FLOOR&&o.x>=p.x&&o.x+o.w<=p.x+p.w),o.id);
      assert.ok(x>=600&&x<g.world.exit-200);
      assert.ok(g.world.checkpoints.every(c=>Math.abs(c.x-x)>250));
      if(o.kind==='anvil')assert.ok(!g.world.platforms.some(p=>p.oneWay&&p.x<o.x+o.w&&p.x+p.w>o.x));
      for(const s of SECRETS.filter(s=>s.chapter===n)){
        if(o.kind==='anvil'||s.y===FLOOR)assert.ok(Math.abs(x-s.x)>o.w/2+76,o.id+' at '+s.id);
      }
    }
  }
  assert.equal(ids.size,30);
});

test('barricades can be jumped, rolled through, shot or slapped, and punish an unprotected collision once',()=>{
  for(const action of ['jump','roll','fire','slap','walk']){
    const [g,o]=scene(1,'barricade');
    stand(g,center(o)-(action==='roll'?90:150));
    g.step(1/60,{move:1,jumpHeld:true,[action]:true});tick(g,48,{move:1,jumpHeld:true});
    assert.equal(g.hits,action==='walk'?1:0,action);
    assert.equal(g.clearedObstacles.has(o.id),action!=='jump',action);
    assert.equal(g.score,['roll','fire','slap'].includes(action)?50:0,action);
    assert.ok(center(g.player)>o.x+o.w,action);
  }
});

test('Sanchez’s gun-free lesson allows a wheel return that takes out a line of enemies and stops at the ledge',()=>{
  const [g,o]=scene(10,'wheel');stand(g,center(o)-230);
  tick(g,38);assert.equal(o.phase,'rolling');assert.ok(o.angle<0);assert.equal(events(g,'obstacle-warn'),1);
  g.step(1/60,{fire:true,slap:true});tick(g,9);
  assert.equal(g.ammo,g.maxAmmo);assert.equal(o.phase,'returned');assert.equal(o.dir,1);
  assert.equal(events(g,'obstacle-return'),1);
  const ledge=o.end+o.w;
  outlaw(g,'first',center(o)+100);outlaw(g,'second',center(o)+180);
  const beyond=outlaw(g,'beyond',ledge+70);
  for(let frame=0;frame<60;frame++)stepObstacles(g,1/60);
  assert.equal(o.phase,'cleared');assert.equal(g.kills,2);assert.equal(g.bestCombo,2);assert.equal(g.score,300);
  assert.equal(beyond.dead,false);assert.equal(g.hits,0);
});

test('a runaway wheel respects its warning and can be shattered, dodged or reflected from either side',()=>{
  for(const side of [-1,1])for(const action of ['wait','roll','fire','return']){
    const [g,o]=scene(1,'wheel');stand(g,center(o)+side*165);g.player.dir=-side;
    const start=o.x;tick(g,30);
    assert.equal(o.x,start);assert.equal(o.phase,'warning');assert.equal(g.hits,0);
    tick(g,15);assert.equal(o.phase,'rolling');assert.equal(o.dir,side);
    if(action==='return'){
      assert.ok(hitObstacle(g,{...o},'return'));assert.equal(o.dir,-side);
      assert.equal(hitObstacle(g,{...o},'return'),false);
    }else g.step(1/60,{[action]:true});
    tick(g,120);
    assert.equal(o.phase,'cleared',action);assert.equal(g.hits,action==='wait'?1:0,action);
  }
});

test('a keg lit from a distance keeps its full warning, damages nearby outlaws once and spares bystanders',()=>{
  const [g,o]=scene(1,'keg');stand(g,center(o)-215);
  tick(g,15,{fire:true});assert.equal(o.phase,'fuse');assert.ok(o.timer>1);
  assert.equal(hitObstacle(g,{...o},'bullet'),false);
  const near=outlaw(g,'near',center(o)+o.radius-2),far=outlaw(g,'far',center(o)-o.radius-2);
  for(let i=0;i<58;i++)stepObstacles(g,1/60);
  assert.equal(near.dead,false);
  for(let i=0;i<60;i++)stepObstacles(g,1/60);
  assert.ok(near.dead);assert.equal(far.dead,false);assert.equal(g.kills,1);assert.equal(g.hits,0);
  assert.equal(events(g,'obstacle-warn'),1);assert.equal(events(g,'obstacle-blast'),1);
});

test('a proximity fuse allows time to run clear or slap it out, even with the default kit',()=>{
  for(const action of ['wait','slap','run']){
    const [g,o]=scene(1,'keg');stand(g,center(o)-115);
    tick(g,12);assert.equal(o.phase,'fuse');assert.equal(g.hits,0);
    tick(g,75,{slap:action==='slap',move:action==='run'?1:0});
    assert.equal(o.phase,'cleared');assert.equal(g.hits,action==='wait'?1:0);
    assert.equal(events(g,'obstacle-blast'),action==='slap'?0:1);
    assert.equal(g.score,action==='slap'?50:0);
  }
});

test('the anvil marks a fixed column, crushes a foe under it and lets a moving player escape',()=>{
  const [g,o]=scene(2,'anvil');stand(g,center(o));
  const x=o.x,y=o.y;
  tick(g,30);assert.equal(o.phase,'warning');assert.equal(o.y,y);assert.equal(g.hits,0);
  assert.equal(hitObstacle(g,{...o},'bullet'),false);
  tick(g,19,{move:-1});assert.equal(o.phase,'falling');assert.ok(o.y>y);
  const trapped=outlaw(g,'trapped',center(o));
  for(let i=0;i<25;i++)stepObstacles(g,1/60);
  assert.equal(o.phase,'cleared');assert.equal(o.x,x);assert.equal(o.y+o.h,FLOOR);
  assert.ok(trapped.dead);assert.equal(g.hits,0);assert.equal(events(g,'obstacle-blast'),1);
  const [caught,second]=scene(2,'anvil');stand(caught,center(second));tick(caught,100);
  assert.equal(caught.hits,1);
});

test('checkpoint restores retain cleared obstacles, reset live hazards and reject unknown IDs',()=>{
  const [g,o]=scene(1,'barricade');stand(g,center(o)-100);tick(g,12,{slap:true});
  assert.equal(g.score,50);assert.equal(o.phase,'cleared');
  const save=defaultSave();save.run=g.snapshot();
  save.run.clearedObstacles.push(o.id,'invalid',makeObstacles(2)[0].id);
  const clean=sanitizeSave(save);
  assert.deepEqual(clean.run.clearedObstacles,[o.id]);
  const restored=new Game(1,{}, {},clean.run),keg=restored.obstacles.find(o=>o.kind==='keg');
  stand(restored,center(keg));stepObstacles(restored,1/60);assert.equal(keg.phase,'fuse');
  restored.retry();
  assert.equal(restored.obstacles.find(o=>o.kind==='keg').phase,'idle');
  assert.equal(restored.obstacles.find(b=>b.id===o.id).phase,'cleared');
  assert.equal(hitObstacle(restored,o,'slap'),false);assert.equal(restored.score,50);
  delete save.run.clearedObstacles;
  assert.deepEqual(sanitizeSave(save).run.clearedObstacles,[]);
});
