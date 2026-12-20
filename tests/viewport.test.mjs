import test from 'node:test';
import assert from 'node:assert/strict';
import {fitGameViewport} from '../src/viewport.js';
const fixture=()=>{
 const win=new EventTarget(),viewport=new EventTarget(),styles={};let queued=[];
 Object.assign(win,{innerWidth:430,innerHeight:932,visualViewport:viewport,document:new EventTarget(),requestAnimationFrame:fn=>{queued.push(fn);return queued.length;}});win.parent=win;
 Object.assign(viewport,{width:430,height:732,offsetTop:35,offsetLeft:0});
 return {win,viewport,styles,app:{style:{setProperty:(k,v)=>styles[k]=v}},flush:()=>{const work=queued;queued=[];work.forEach(fn=>fn());}};
};
test('standalone view follows browser toolbar size, viewport offset, rotation and restoration',()=>{
 const f=fixture();fitGameViewport(f.win,f.app);
 assert.equal(f.styles['--view-height'],'732px');assert.equal(f.styles['--view-top'],'35px');
 Object.assign(f.viewport,{width:932,height:330,offsetTop:0});f.viewport.dispatchEvent(new Event('resize'));f.flush();
 assert.equal(f.styles['--view-width'],'932px');assert.equal(f.styles['--view-height'],'330px');
 f.viewport.offsetTop=18;f.viewport.dispatchEvent(new Event('scroll'));f.flush();assert.equal(f.styles['--view-top'],'18px');
 f.viewport.height=390;f.win.dispatchEvent(new Event('pageshow'));f.flush();assert.equal(f.styles['--view-height'],'390px');
});
test('an embedded game fits the iframe rather than parent visual viewport offsets',()=>{
 const f=fixture();f.win.parent={};f.win.innerHeight=684;fitGameViewport(f.win,f.app);
 assert.equal(f.styles['--view-height'],'684px');assert.equal(f.styles['--view-top'],'0px');
 f.win.innerWidth=884;f.win.innerHeight=330;f.win.dispatchEvent(new Event('resize'));f.flush();
 assert.equal(f.styles['--view-width'],'884px');assert.equal(f.styles['--view-height'],'330px');
});
