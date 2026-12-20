import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSave, sanitizeSave, Game, CHAPTERS} from '../src/core.js';
import {SECRETS} from '../src/secrets.js';
import {DECK,TABLES,bankDeal,claimDiscovery,clearMiss,deckCount,makeDeal,marshalEarned,turnCard} from '../src/deal.js';
import {FRAMES} from '../src/assets.js';
import {soundScene,soundCue} from '../src/audio.js';
import {SOUND_ASSETS} from '../src/sound-bank.js';

const ids=DECK.map(s=>s.id);
const original=SECRETS.filter(s=>!s.card).map(s=>s.id);
const withCards=n=>({...defaultSave(),secrets:ids.slice(0,n)});
const pairOrder=()=>.9999;
function solve(d){
  for(let i=0;i<d.cards.length;i+=2){
    assert.equal(turnCard(d,i),'first');
    assert.equal(turnCard(d,i+1),i+2===d.cards.length?'win':'match');
  }
}

test('each chapter has a distinct card and the completed deck has a solvable hidden message',()=>{
  assert.deepEqual(DECK.map(s=>s.chapter),CHAPTERS.map((_,i)=>i+1));
  assert.equal(new Set(ids).size,12);
  assert.equal(new Set(DECK.map(s=>s.card)).size,12);
  assert.equal(DECK.map(s=>s.name[0]).join(''),'COUNTTHEACES');
  assert.deepEqual(DECK.slice(8).map(s=>s.card),['A♠','A♣','A♦','A♥']);
  for(const c of DECK){
    assert.ok(c.clue&&c.text);
    const g=new Game(c.chapter);
    if(g.world.boss)assert.ok(c.x<g.world.boss.arena-270);
    assert.equal(g.secrets.find(s=>s.card)?.id,c.id);
  }
});

test('existing Marshal saves preserve their star and cards can never substitute for missing originals',()=>{
  const s=sanitizeSave({version:3,secrets:original,coins:101});
  assert.equal(s.secrets.length,48);
  assert.ok(marshalEarned(s.secrets));
  assert.equal(marshalEarned([...ids,...original.slice(1)]),false);
  assert.deepEqual(s.deals,{});
  assert.equal(deckCount(s.secrets),0);
  for(const id of ids){
    assert.equal(claimDiscovery(s,id),true);
    assert.equal(claimDiscovery(s,id),false);
  }
  assert.equal(claimDiscovery(s,'fake'),false);
  assert.equal(s.coins,281);
  assert.equal(deckCount(s.secrets),12);
  assert.deepEqual(sanitizeSave(s).secrets,s.secrets);
});

test('tables unlock at one, six and twelve different cards and each symbol has exactly one mate',()=>{
  assert.deepEqual(TABLES.map(t=>t.need),[1,6,12]);
  assert.equal(makeDeal(withCards(12),'unlisted'),null);
  for(const t of TABLES){
    assert.equal(makeDeal(withCards(t.need-1),t.id),null);
    const save=withCards(t.need);
    const d=makeDeal(save,t.id,()=>.19);
    assert.equal(d.cards.length,t.pairs*2);
    const unique=new Set(d.cards);
    assert.equal(unique.size,t.pairs);
    for(const k of unique){
      assert.ok(FRAMES[k],k);
      assert.equal(d.cards.filter(c=>c===k).length,2);
    }
    assert.notDeepEqual(d.cards,makeDeal(save,t.id,pairOrder).cards);
  }
  assert.equal(makeDeal({secrets:Array(12).fill(ids[0])},'house'),null);
});

test('a mismatch blocks a third flip until resolved and repeats cannot score',()=>{
  const s=withCards(1),d=makeDeal(s,'lunch',pairOrder);
  for(const n of [-1,NaN,1.2,6])assert.equal(turnCard(d,n),null);
  assert.equal(turnCard(d,0),'first');
  assert.equal(turnCard(d,0),null);
  assert.equal(turnCard(d,2),'miss');
  assert.equal(turnCard(d,1),null);
  assert.equal(d.turns,1);
  assert.equal(bankDeal(s,d),null);
  clearMiss(d);
  assert.equal(turnCard(d,0),'first');
  assert.equal(turnCard(d,1),'match');
  assert.equal(turnCard(d,0),null);
  assert.equal(d.turns,2);
  assert.equal(d.matched.size,2);
  assert.equal(s.coins,0);
});

test('first wins pay 175 gold in total, replays improve records without disturbing a live chapter',()=>{
  const s=withCards(12);
  s.run=new Game(1).snapshot();
  const checkpoint=structuredClone(s.run);
  for(const t of TABLES){
    const d=makeDeal(s,t.id,pairOrder);
    turnCard(d,0);turnCard(d,2);clearMiss(d);
    solve(d);
    assert.deepEqual(bankDeal(s,d),{best:t.pairs+1,record:true,gold:t.reward});
    assert.equal(bankDeal(s,d),null);
    assert.equal(turnCard(d,0),null);
    const next=makeDeal(s,t.id,pairOrder);
    solve(next);
    assert.deepEqual(bankDeal(s,next),{best:t.pairs,record:true,gold:0});
  }
  const saved=sanitizeSave(JSON.parse(JSON.stringify(s)));
  assert.equal(saved.coins,175);
  assert.deepEqual(saved.deals,{lunch:3,cellar:6,house:8});
  const d=makeDeal(saved,'house',pairOrder);
  solve(d);
  assert.deepEqual(bankDeal(saved,d),{best:8,record:false,gold:0});
  assert.deepEqual(s.run,checkpoint);
});

test('saved results reject locked tables, impossible scores and unknown games',()=>{
  const s=withCards(6);
  s.deals={lunch:5,cellar:3,house:8,fake:10};
  assert.deepEqual(sanitizeSave(s).deals,{lunch:5});
  s.deals={lunch:Infinity,cellar:6.5};
  assert.deepEqual(sanitizeSave(s).deals,{});
});

test('the new landscapes, obstacle warnings and matching actions have art and audio',()=>{
  assert.equal(soundScene(new Game(5)),'saloon');
  assert.equal(soundScene(new Game(8)),'desert');
  for(const name of ['anvil','keg','wheel','barricade','card','chip'])assert.ok(FRAMES['trail_'+name]);
  for(const type of ['deal-flip','deal-match','obstacle-warn','obstacle-blast','obstacle-return','obstacle-break']){
    for(const kind of ['keg','anvil','wheel','barricade'])assert.ok(SOUND_ASSETS[soundCue(type,{kind})]);
  }
});
