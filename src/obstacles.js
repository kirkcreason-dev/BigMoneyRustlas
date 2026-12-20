// Horizontal centers on the eight travel routes. Keep the arena and the walk up
// to every boss clear. Slots are stable within a chapter for checkpoint saves.
const routes={
  1:[['barricade',764],['keg',2970],['wheel',4480]],
  2:[['wheel',2950],['anvil',4680],['barricade',6400]],
  3:[['barricade',648],['wheel',1930],['keg',3150],['barricade',4250]],
  5:[['barricade',650],['keg',1740],['anvil',3360],['wheel',4440]],
  7:[['barricade',640],['wheel',1930],['keg',4480],['anvil',6870]],
  8:[['keg',830],['anvil',2640],['wheel',3170],['barricade',4250]],
  10:[['wheel',1930],['barricade',2860],['anvil',4590],['wheel',6930]],
  11:[['wheel',1930],['keg',2960],['anvil',3310],['barricade',4250]]
};
const dimensions={barricade:[98,63],wheel:[64,64],keg:[50,68],anvil:[84,56]};
// Keep the suspended anvil below the HUD even at the widest phone zoom.
const floor=594, drop=174, fuseTime=1.15;
const cx=o=>o.x+o.w/2, cy=o=>o.y+o.h/2;
const touches=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;

export function makeObstacles(chapter,cleared=new Set()){
  return (routes[chapter]||[]).map(([kind,x],i)=>{
    const id='trail-'+chapter+'-'+i,[w,h]=dimensions[kind];
    return {id,kind,x:x-w/2,y:floor-h-(kind==='anvil'?drop:0),w,h,
      phase:cleared.has(id)?'cleared':'idle',timer:0,duration:0,dir:-1,angle:0,
      radius:kind==='keg'?146:0};
  });
}

function cue(g,o,type){
  g.emit(type,{kind:o.kind,x:cx(o),y:cy(o)});
}
function warn(g,o,seconds){
  o.phase=o.kind==='keg'?'fuse':'warning';
  o.timer=o.duration=seconds;
  cue(g,o,'obstacle-warn');
}
function clear(g,o,event='obstacle-break'){
  o.phase='cleared';
  g.clearedObstacles.add(o.id);
  cue(g,o,event);
  const blast=event==='obstacle-blast';
  g.effect(cx(o),cy(o),o.kind==='anvil'?'#b1c5cb':blast?'#ff9432':'#fbc170',blast?28:12);
  if(blast)g.shake=Math.max(g.shake,.16);
}
function breakProp(g,o,label){
  clear(g,o);
  g.score+=50;
  g.float(label+' +50',cx(o),o.y-14);
}

// Stop rolling at a ledge or the last stretch before a well. This also keeps
// a returned wheel on the same platform as the outlaws it can knock down.
function launch(g,o,dir,returned){
  const road=g.world.platforms.find(p=>p.ground&&cx(o)>=p.x&&cx(o)<=p.x+p.w);
  const edge=dir<0?road.x:road.x+road.w-o.w;
  o.end=edge;
  for(const well of g.world.checkpoints){
    if(dir*(well.x-cx(o))>0){
      const stop=well.x-dir*115-o.w/2;
      o.end=dir<0?Math.max(o.end,stop):Math.min(o.end,stop);
    }
  }
  o.dir=dir;
  o.phase=returned?'returned':'rolling';
}

export function hitObstacle(g,box,weapon){
  if(g.dead||g.complete)return false;
  for(const o of g.obstacles){
    if(o.kind==='anvil'||o.phase==='returned'||g.clearedObstacles.has(o.id)||!touches(o,box))continue;
    if(o.kind==='keg'){
      if(weapon==='slap')breakProp(g,o,'FUSE OUT');
      else if(o.phase==='idle')warn(g,o,fuseTime);
      else continue; // Bullets pass a lit keg without shortening or restarting its fuse.
    }else if(o.kind==='wheel'&&weapon!=='bullet'){
      launch(g,o,weapon==='slap'?g.player.dir:Math.sign(cx(o)-cx(g.player))||1,true);
      cue(g,o,'obstacle-return');
      g.float('WHEEL OF MISFORTUNE',cx(o),o.y-14,'#b6e3c3');
    }else breakProp(g,o,o.kind==='wheel'?'SPOKES BROKE':'ROAD OPEN');
    return true;
  }
  return false;
}

function explode(g,o){
  const inside=target=>Math.hypot(cx(o)-cx(target),cy(o)-cy(target))<=o.radius;
  clear(g,o,'obstacle-blast');
  for(const enemy of g.world.enemies)if(!enemy.dead&&inside(enemy))g.damageEnemy(enemy,4,'keg');
  if(inside(g.player))g.hurt(cx(o));
}

function stepWheel(g,o,dt){
  if(o.phase==='warning'){
    if(g.player.roll>0&&touches(o,g.player)){breakProp(g,o,'SPOKES BROKE');return;}
    if(o.timer>0)return;
    launch(g,o,o.dir,false);
  }
  const returned=o.phase==='returned';
  const speed=returned?630:260*g.difficulty.speed;
  const travel=Math.min(dt*speed,Math.max(0,(o.end-o.x)*o.dir))*o.dir;
  o.x+=travel;o.angle+=travel/(o.w/2);
  if(returned){
    for(const enemy of g.world.enemies)if(!enemy.dead&&touches(o,enemy))g.damageEnemy(enemy,4,'wheel');
  }else if(touches(o,g.player)){
    if(g.player.roll>0)breakProp(g,o,'SPOKES BROKE');
    else{clear(g,o);g.hurt(cx(o));}
    return;
  }
  if((o.end-o.x)*o.dir<.01)clear(g,o);
}

function stepAnvil(g,o){
  if(o.phase==='warning'){
    if(o.timer>0)return;
    o.phase='falling';o.timer=o.duration=.4;
  }
  const t=1-o.timer/o.duration;
  o.y=floor-o.h-drop*(1-t*t);
  for(const enemy of g.world.enemies)if(!enemy.dead&&touches(o,enemy))g.damageEnemy(enemy,4,'anvil');
  if(touches(o,g.player))g.hurt(cx(o));
  if(o.timer===0)clear(g,o,'obstacle-blast');
}

export function stepObstacles(g,dt){
  const p=g.player;
  for(const o of g.obstacles){
    if(g.dead||g.complete)return;
    if(g.clearedObstacles.has(o.id))continue;
    if(o.phase==='idle'){
      const dx=cx(p)-cx(o);
      if(o.kind==='barricade'&&touches(o,p)){
        if(p.roll>0)breakProp(g,o,'ROAD OPEN');
        else{clear(g,o);g.hurt(cx(o));}
      }else if(o.kind==='wheel'&&Math.abs(dx)<=338){
        o.dir=dx>0?1:-1;
        warn(g,o,.58);
      }else if(o.kind==='keg'&&Math.abs(dx)<=120&&p.y+p.h>floor-110)warn(g,o,fuseTime);
      else if(o.kind==='anvil'&&Math.abs(dx)<=254)warn(g,o,.72);
      continue;
    }
    o.timer=Math.max(0,o.timer-dt);
    if(o.kind==='wheel')stepWheel(g,o,dt);
    else if(o.kind==='anvil')stepAnvil(g,o);
    else if(o.phase==='fuse'&&o.timer===0)explode(g,o);
  }
}
