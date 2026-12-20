import { SECRETS } from './secrets.js?v=3.3.0';

// The original 48 discoveries still earn the Marshal star, including on older saves.
export const DECK=SECRETS.filter(s=>s.kind==='deck').sort((a,b)=>a.chapter-b.chapter);
const originals=SECRETS.filter(s=>s.kind!=='deck');
export const deckCount=ids=>DECK.reduce((n,s)=>n+Number(ids.includes(s.id)),0);
export const marshalEarned=ids=>ids.length>=originals.length&&originals.every(s=>ids.includes(s.id));
export function claimDiscovery(save,id){
  if(!SECRETS.some(s=>s.id===id)||save.secrets.includes(id))return false;
  save.secrets.push(id);
  save.coins+=15;
  return true;
}

// Every board is free. First clears pay once, then replay is for the fewest turns.
export const TABLES=[
  {id:'lunch',name:'Lunch break',pairs:3,need:1,reward:25,
    quip:'Hack bets his lunch. The chicken objects to the sandwich.'},
  {id:'cellar',name:'Below the bar',pairs:6,need:6,reward:50,
    quip:'Poot hid a second deck under the table. Stank’s using it as a pillow.'},
  {id:'house',name:'Break the house',pairs:8,need:12,reward:100,
    quip:'Those twelve titles have something to say. Start with the first letter of each.'}
];
const faces=['prop_chicken','prop_glove','trail_chip','prop_hat','prop_watch','prop_spurs','prop_bell','prop_badge'];
export function validDealRecords(raw,ids){
  const records={},count=deckCount(ids);
  for(const t of TABLES){
    const n=raw?.[t.id];
    if(t.need<=count&&Number.isSafeInteger(n)&&n>=t.pairs)records[t.id]=n;
  }
  return records;
}
export function makeDeal(save,id,random=Math.random){
  const table=TABLES.find(t=>t.id===id);
  if(!table||deckCount(save.secrets)<table.need)return null;
  const cards=faces.slice(0,table.pairs).flatMap(face=>[face,face]);
  for(let i=cards.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [cards[i],cards[j]]=[cards[j],cards[i]];
  }
  return {table,cards,matched:new Set(),up:[],turns:0,complete:false,banked:false};
}
export function turnCard(d,i){
  if(!Number.isInteger(i)||i<0||i>=d.cards.length||d.complete||d.matched.has(i)||d.up.length===2||d.up.includes(i))return null;
  d.up.push(i);
  if(d.up.length===1)return 'first';
  d.turns++;
  if(d.cards[d.up[0]]!==d.cards[i])return 'miss';
  for(const j of d.up)d.matched.add(j);
  d.up=[];
  d.complete=d.matched.size===d.cards.length;
  return d.complete?'win':'match';
}
export function clearMiss(d){if(d.up.length===2)d.up=[];}
export function bankDeal(save,d){
  if(!d.complete||d.banked||d.matched.size!==d.cards.length)return null;
  d.banked=true;
  const {id,reward}=d.table,old=save.deals[id];
  const gold=old?0:reward;
  save.coins+=gold;
  const best=save.deals[id]=Math.min(old||Infinity,d.turns);
  return {gold,best,record:!old||d.turns<old};
}
