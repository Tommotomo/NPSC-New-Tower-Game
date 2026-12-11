import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayWindows} from '../dist/ui/play-windows.js';

function fixture(t) {
  const operations = [], observers = [], listeners = new Map();
  class Element {
    constructor(tag = 'div') {
      this.tag = tag; this.ownerDocument = doc; this.dataset = {}; this.attrs = new Map(); this.children = [];
      this.width = 300; this.height = 240; this.parentElement = null; this.hidden = false;
      this.events = new Map(); this.classes = new Set();
      this.classList = {add:value=>this.classes.add(value),remove:value=>this.classes.delete(value),toggle:(key,on)=>on ? this.classes.add(key) : this.classes.delete(key)};
      this.style = new Proxy({setProperty:(key,value)=>{this.style[key]=value;}}, {set:(obj,key,value)=>{operations.push('write:'+key);obj[key]=value;return true;}});
    }
    set innerHTML(html) {
      if (this.tag !== 'section') return;
      this.bar = new Element('header'); this.body = new Element(); this.toggle = new Element('button');
      this.append(this.bar); this.append(this.body); this.bar.append(this.toggle);
    }
    get firstElementChild() { return this.children[0]; }
    append(el) {el.parentElement=this;this.children.push(el);}
    remove() {this.parentElement.children=this.parentElement.children.filter(el=>el!==this);this.parentElement=null;}
    get isConnected() {return this===root || Boolean(this.parentElement?.isConnected);}
    get offsetWidth() {operations.push('read:width');return this.width;}
    get offsetHeight() {operations.push('read:height');return this.height;}
    get offsetLeft() {operations.push('read:left');return parseFloat(this.style.left)||0;}
    get offsetTop() {operations.push('read:top');return parseFloat(this.style.top)||0;}
    get clientWidth() {operations.push('read:rootWidth');return this.width;}
    get clientHeight() {operations.push('read:rootHeight');return this.height;}
    setAttribute(key,value) {this.attrs.set(key,value);}
    querySelector(selector) {return selector==='.tool-body' ? this.body : selector==='button' ? this.toggle : null;}
    contains(el) {for(;el;el=el.parentElement)if(el===this)return true;return false;}
    closest(selector) {for(let el=this;el;el=el.parentElement)if(selector==='.play-window' && el.dataset.panel || selector==='[data-window-action]' && el.dataset.windowAction)return el;return null;}
    addEventListener(type,fn) {this.events.set(type,fn);}
    focus() {doc.activeElement=this;}
  }
  const doc={activeElement:null,createElement:tag=>new Element(tag),querySelector:()=>null};
  doc.defaultView={addEventListener:(type,fn)=>listeners.set(type,fn)};
  const root=new Element();root.width=1000;root.height=800;
  const previousObserver=globalThis.ResizeObserver;
  globalThis.ResizeObserver=class {
    constructor(callback) {this.callback=callback;this.watched=new Set();observers.push(this);}
    observe(el) {this.watched.add(el);}
    unobserve(el) {this.watched.delete(el);}
  };
  t.after(()=>{if(previousObserver===undefined)delete globalThis.ResizeObserver;else globalThis.ResizeObserver=previousObserver;});
  const rendered=[];
  const windows=createPlayWindows(root,{panels:{field:['보급','','SUP'],journal:['일지','','LOG']},sizes:{},render:(id)=>rendered.push(id)});
  function resize(...targets) {observers[0].callback(targets.map(target=>({target})));}
  function key(target,key,extra={}) {root.events.get('keydown')({target,key,preventDefault(){},stopPropagation(){},...extra});}
  return {root,windows,resize,key,operations,rendered,observer:observers[0]};
}

test('refresh renders open windows without reading their layout; actual size changes fit them',t=>{
  const f=fixture(t),win=f.windows.open('field');
  f.operations.length=0;f.rendered.length=0;
  f.windows.refresh();
  assert.deepEqual(f.rendered,['field']);assert.deepEqual(f.operations,[]);
  win.width=900;win.height=740;f.resize(win);
  assert.equal(win.style.left,'92px');assert.equal(win.style.top,'60px');
  f.operations.length=0;f.resize(win);
  assert.ok(f.operations.every(op=>op.startsWith('read:')),'unchanged coordinates are not written again');
  f.windows.close('field',false);assert.ok(!f.observer.watched.has(win));
});

test('viewport changes measure every window before writing positions and preserve keyboard movement',t=>{
  const f=fixture(t),one=f.windows.open('field'),two=f.windows.open('journal');
  f.root.width=400;f.root.height=300;f.operations.length=0;f.resize(f.root);
  const firstWrite=f.operations.findIndex(op=>op.startsWith('write:'));
  assert.ok(firstWrite>0);assert.ok(f.operations.slice(firstWrite).every(op=>op.startsWith('write:')));
  assert.equal(one.style.left,'92px');assert.equal(two.style.left,'92px');
  f.key(one.bar,'ArrowLeft');assert.equal(one.style.left,'82px');
  f.key(one.bar,'ArrowUp');assert.equal(one.style.top,'50px');
  f.key(one.bar,'ArrowRight',{ctrlKey:true});assert.equal(one.style['--window-width'],'310px');
});
