import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import * as vue from 'vue';
import * as renderer from 'vue/server-renderer';
import {parse,compileScript} from 'vue/compiler-sfc';
import * as themes from '../docs/.vitepress/theme/utils/undergroundThemes.mjs';

const file=new URL('../docs/.vitepress/theme/components/UndergroundCaveSelect.vue',import.meta.url);
const {descriptor,errors}=parse(readFileSync(file,'utf8'),{filename:file.pathname});
assert.deepEqual(errors,[]);
const {content}=compileScript(descriptor,{id:'bay',inlineTemplate:true,templateOptions:{ssr:true}});
const {code}=transformSync(content,{format:'cjs'});

for(const en of [false,true])test('opening bay choices, clear action and return locks '+(en?'EN':'ZH'),async()=>{
  const t=(zh,english)=>en?english:zh;
  const imports={vue,'vue/server-renderer':renderer,'../utils/undergroundThemes.mjs':themes,
    '../utils/i18n':{useLocale:()=>({t,typeName:k=>k})},
    '../utils/domainI18n':{useDomainI18n:()=>({trUgTheme:name=>name})},
    './UndergroundTypes.vue':({types})=>vue.h('em',types.join('/'))};
  const module={exports:{}};
  new Function('module','require',code)(module,k=>imports[k]);
  const render=props=>renderer.renderToString(vue.h(module.exports.default,{bay:1,label:t('坑 2','Bay 2'),...props}));
  const opening=['dark','crystal','ancient','flooded'];
  const full=await render({modelValue:'crystal',opening});
  const keys=html=>[...html.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]).sort();
  assert.deepEqual(keys(full),['crystal','galleries','volcanic']);
  // Replacing the empty option on clear makes a native select jump to its first cave.
  assert.match(full,/<select[^>]*>\s*<option value=""[^>]*>/);
  assert.ok(full.includes(t('清空此坑','Clear bay')));
  assert.ok(full.includes(themes.caveTypes.crystal.join('/')));
  const empty=await render({modelValue:'',opening:['dark','']});
  assert.match(empty,/<select[^>]*>\s*<option value=""[^>]*disabled/);
  assert.equal(keys(empty).length,5);
  assert.ok(!keys(empty).includes('dark'));
  assert.ok(empty.includes(t('选择洞窟','Select cave')));
  const frozen=await render({modelValue:'crystal',disabled:true});
  assert.equal(keys(frozen).length,6);
  assert.ok(!frozen.includes(t('清空此坑','Clear bay')));
  assert.match(frozen,/<button[^>]*disabled/);
  assert.match(frozen,/<select[^>]*disabled/);
});
