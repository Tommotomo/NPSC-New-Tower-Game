import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../dist/ui/floating-scrollbars.js',import.meta.url),'utf8');

// Run the actual adapter, including its initial paint, against a small non-scrolling DOM.
// Only the browser APIs are faked; the observer, scheduling and discovery code stay intact.
function scrollbarFixture() {
  const frames=new Map(), stats={reads:0,scans:0};
  let serial=0, mutations, resized;
  class Element {
    constructor(tag='div',attrs={}) {
      this.tagName=tag.toUpperCase();
      this.attrs=new Map(Object.entries(attrs));
      this.children=[];this.parentElement=null;this.nodeType=1;this.dataset={};
      this.clientWidth=640;this.clientHeight=480;
      this.classList={
        add:(...names)=>this.className=[...new Set([...this.className.split(/\s+/u).filter(Boolean),...names])].join(' '),
        remove:(...names)=>this.className=this.className.split(/\s+/u).filter(name=>!names.includes(name)).join(' '),
        contains:name=>this.className.split(/\s+/u).includes(name),
      };
    }
    get className() { return this.getAttribute('class') || ''; }
    set className(value) { this.setAttribute('class',value); }
    get isConnected() { return this.tagName==='HTML' || Boolean(this.parentElement?.isConnected); }
    getAttribute(name) { return this.attrs.get(name) ?? null; }
    hasAttribute(name) { return this.attrs.has(name); }
    setAttribute(name,value) { this.attrs.set(name,String(value)); }
    append(child) { child.parentElement=this;this.children.push(child); }
    contains(node) {
      for (let current=node;current;current=current.parentElement) if (current===this) return true;
      return false;
    }
    matches(selector) {
      return selector.split(',').some(part=>{
        const child=part.trim().split(/\s*>\s*/u);
        if (child.length>1) return this.matches(child.at(-1)) && Boolean(this.parentElement?.matches(child.slice(0,-1).join('>')));
        const simple=child[0];
        if (simple.includes(':')) return false;
        const tag=/^[a-z][\w-]*/iu.exec(simple)?.[0];
        if (tag && this.tagName!==tag.toUpperCase()) return false;
        if (![...simple.matchAll(/\.([\w-]+)/gu)].every(([,name])=>this.classList.contains(name))) return false;
        if (![...simple.matchAll(/#([\w-]+)/gu)].every(([,id])=>this.getAttribute('id')===id)) return false;
        return [...simple.matchAll(/\[([\w-]+)(?:=["']?([^\]"']+)["']?)?\]/gu)]
          .every(([,name,value])=>value===undefined ? this.hasAttribute(name) : this.getAttribute(name)===value);
      });
    }
    closest(selector) {
      for (let current=this;current;current=current.parentElement) if (current.matches(selector)) return current;
      return null;
    }
    getClientRects() { stats.reads++;return [{}]; }
  }
  const root=new Element('html'), body=new Element('body');root.append(body);
  const element=(attrs={},parent=body)=>{const node=new Element('div',attrs);parent.append(node);return node;};
  const stage=element({class:'cat-nest-stage ranch-pasture-stage'});
  const actor=element({class:'ranch-actor','data-ranch-actor':'horse-1'},stage);
  const sprite=element({class:'ranch-sprite'},actor), tack=element({class:'ranch-tack'},sprite);
  const name=element({class:'cat-nest-name'},actor), pop=element({class:'ranch-pop'},actor);
  const document={
    documentElement:root,scrollingElement:root,body,activeElement:null,
    createElement:tag=>new Element(tag),querySelectorAll:()=>[],addEventListener(){},
    createTreeWalker(scope,show,filter) {
      stats.scans++;
      const nodes=[];
      const visit=node=>{
        for (const child of node.children) {
          const accepted=filter.acceptNode(child);
          if (accepted===1) nodes.push(child);
          if (accepted!==2) visit(child);
        }
      };
      visit(scope);
      return {nextNode:()=>nodes.shift() || null};
    },
  };
  const window={addEventListener(){},requestIdleCallback:()=>++serial};
  runInNewContext(source,{
    document,window,HTMLElement:Element,Node:{ELEMENT_NODE:1},
    NodeFilter:{SHOW_ELEMENT:1,FILTER_ACCEPT:1,FILTER_REJECT:2,FILTER_SKIP:3},
    getComputedStyle:()=>{stats.reads++;return {display:'block',overflowX:'hidden',overflowY:'hidden'};},
    requestAnimationFrame:fn=>{const id=++serial;frames.set(id,fn);return id;},
    MutationObserver:class {constructor(callback){mutations=callback;}observe(){}},
    ResizeObserver:class {constructor(callback){resized=callback;}observe(){}unobserve(){}},
  },{filename:'floating-scrollbars.js'});
  const flush=()=>{const work=[...frames.values()];frames.clear();for (const paint of work) paint();};
  flush(); // Complete the production startup scan so a later mutation can schedule its own frame.
  stats.reads=0;stats.scans=0;
  const attribute=(target,attributeName,value)=>{
    const oldValue=target.getAttribute(attributeName);
    target.setAttribute(attributeName,value);
    return {type:'attributes',target,attributeName,oldValue};
  };
  return {actor,sprite,tack,name,pop,stage,body,element,attribute,frames,stats,flush,
    mutate:records=>mutations(records),resize:()=>resized([])};
}

test('walking and sprite/tack animation frames do not schedule scrollbar scanning or measurement',()=>{
  const f=scrollbarFixture();
  for (let frame=0;frame<120;frame++) {
    f.mutate([
      f.attribute(f.actor,'style',`transform:translate(${frame}px,0);z-index:${frame}`),
      f.attribute(f.sprite,'style',`background-position:-${frame%4*32}px 0;transform:scaleX(-1)`),
      f.attribute(f.tack,'style',`background-position:-${frame%4*32}px 0`),
    ]);
    assert.equal(f.frames.size,0,'animation frame '+frame+' stays outside the scrollbar scheduler');
  }
  assert.deepEqual(f.stats,{reads:0,scans:0});
});

test('ordinary styles and ranch-like sprites outside the clipped pasture still schedule layout discovery',()=>{
  for (const attrs of [{class:'ordinary-card'},{class:'ranch-actor','data-ranch-actor':'outside'},{class:'ranch-sprite'},{class:'ranch-tack'}]) {
    const f=scrollbarFixture(), target=f.element(attrs);
    f.mutate([f.attribute(target,'style','width:240px')]);
    assert.equal(f.frames.size,1,attrs.class);
    f.flush();
    assert.ok(f.stats.scans>0 && f.stats.reads>0,'actual discovery still runs for '+attrs.class);
  }
});

test('selection classes and name/pop style changes remain observable inside a livestock actor',()=>{
  for (const [target,key,value] of [['actor','class','ranch-actor is-selected'],['name','style','font-size:24px'],['pop','style','left:4px']]) {
    const f=scrollbarFixture();
    f.mutate([f.attribute(f[target],key,value)]);
    assert.equal(f.frames.size,1,target+' '+key);
    f.flush();
    assert.ok(f.stats.scans>0 && f.stats.reads>0);
  }
});

test('added/removed name and pop nodes and text changes still request a scrollbar update',()=>{
  for (const type of ['added','removed','text']) {
    const f=scrollbarFixture();
    const record=type==='text'
      ? {type:'characterData',target:{nodeType:3,parentElement:f.name}}
      : {type:'childList',target:f.actor,addedNodes:type==='added' ? [f.pop] : [],removedNodes:type==='removed' ? [f.pop] : []};
    f.mutate([record]);
    assert.equal(f.frames.size,1,type);
  }
});

test('a mixed animation/UI mutation batch schedules once, while real resize notifications remain active',()=>{
  const f=scrollbarFixture();
  f.mutate([
    f.attribute(f.actor,'style','transform:translate(20px,30px)'),
    f.attribute(f.sprite,'style','background-position:-64px 0'),
    f.attribute(f.name,'style','font-size:24px'),
  ]);
  assert.equal(f.frames.size,1);
  f.flush();
  assert.ok(f.stats.scans>0 && f.stats.reads>0);
  f.resize();
  assert.equal(f.frames.size,1,'the ResizeObserver continues to request a measurement');
});
