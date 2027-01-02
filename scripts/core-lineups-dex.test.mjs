import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import * as vue from 'vue';
import { compileScript, parse } from 'vue/compiler-sfc';
import * as renderer from 'vue/server-renderer';
import route from '../docs/.vitepress/data/core-route.json' with { type: 'json' };
import { trainingComponents } from './training-components.mjs';

const filename = 'CoreLineups.vue';
const source = readFileSync(new URL('../docs/.vitepress/theme/components/' + filename, import.meta.url), 'utf8');
// Open the requested detail in SSR without a DOM or changes to the page API.
const { descriptor } = parse(source.replace('</script>', `
const refs = {mode,selected,tier,useLoan,screen,full};
for (const [key, value] of Object.entries(detail)) refs[key].value = value;
</script>`), { filename });
const { content } = compileScript(descriptor, { id: 'core', inlineTemplate: true, templateOptions: { ssr: true } });
const load = new Function('module', 'require', 'detail', transformSync(content, { format: 'cjs' }).code);

function renderFor(t) {
  const imports = {
    ...trainingComponents({t}),
    vue, 'vue/server-renderer':renderer, vitepress:{withBase:String},
    '../utils/i18n':{useLocale:()=>({t,pokeName:String,regionName:String,typeName:String,localePath:String})},
    '../utils/sprite':{pokemonSpriteUrl:String,shinySpriteUrl:String}, '../../data/core-route.json':route
  };
  return detail => {
    const mod = {exports:{}};
    load(mod, k=>imports[k], detail);
    return renderer.renderToString(vue.h(mod.exports.default));
  };
}

for (const [lang,code] of ['zh','en','ja'].entries()) {
  const t = (...labels) => labels[lang];
  const render = renderFor(t);
  test(code+' distinguishes Shiny raid odds from the fixed non-raid chance', async()=>{
    const html = await render({full:false});
    const section = html.split('data-elite-history')[1].split('</section>')[0];
    const odds = section.match(/<p[^>]*>([^<]+)</)[1];
    assert.ok(odds.includes(t('普通异色挑战的单球捕获率为 1%', 'Outside raids, Shiny catch odds are 1% per throw', '通常の色違いの捕獲率は1球あたり1%')));
    assert.ok(odds.includes(t('异色团战从 1% 起，后期递增', 'Shiny raid odds start at 1% and rise later', '色違いレイドは1%から始まり、後半は段階的に上がります')));
    assert.doesNotMatch(odds,/250|251/);
    assert.ok(section.includes('v0.6.342') && !section.includes('v0.6.341'));
  });
  test(code+' keeps missing control versions separate from the loan team',async()=>{
    for (const [id,wins] of [[486,'933'],[646,'1,000'],[64602,'708']]) {
      const html = await render({mode:'target',selected:id,tier:20});
      const note = html.split('data-elite-control')[1].split('</p>')[0];
      assert.ok(note.includes(wins+' / 1,000'));
      assert.ok(note.includes(t('实测版本未记录','Test version not recorded','検証バージョン不明')));
      assert.doesNotMatch(note,/0[.]6[.]34/);
      const version = route.targets.find(row=>row.id===id).high.version;
      assert.ok(html.includes(t('历史成绩','Historical results','過去の成績')+' v'+version));
    }
  });
  test(code+' compares historical tiers even when the higher tier won less often',async()=>{
    const html = await render({mode:'target',selected:73831,tier:20,full:true});
    assert.ok(html.includes('v0.6.341 / v0.6.342'));
    assert.ok(html.includes(t('击败率也可能更低','can have a lower win rate','勝率が下がることがあります')));
    assert.ok(html.includes('100% / 84.1%'));
  });
}

for (const en of [false,true]) {
  const t = (zh,english) => en ? english : zh;
  const render = renderFor(t);
  const label = t('异色图鉴','Shiny Dex');
  function check(card,id,bonus,loan) {
    assert.equal(card.includes('class="loan"'),loan);
    assert.equal(card.includes('aria-label="'+t('借入','Loan')+'"'),loan);
    assert.equal(card.includes(t('普通色 · ','Regular · ')),id<0);
    assert.equal(card.includes('class="training-dex"'),id>0);
    if(id>0) assert.ok(card.includes('aria-label="'+label+' +'+bonus+'%"'));
    assert.match(card,/Lv\.100/);
    assert.match(card,/>R5<\/span>/);
    assert.ok(card.includes(t('忌','Avoid')) && card.includes(t('喜','Likes')));
    assert.doesNotMatch(card,/data-stat="\w+"[^>]*>[^<]*[+−]\d/);
  }
  test(t('精英逐只显示本档借员和自有图鉴','Elite guests and owned members show the measured tier'), async()=>{
    for(const target of route.targets) for(const [tier,team] of [[6,target.low],[20,target.high]]) {
      if(!team) continue;
      const html = await render({mode:'target',selected:target.id,tier});
      const cards = [...html.matchAll(/<li\b[^>]*>[\s\S]*?<\/li>/g)];
      assert.equal(cards.length,6);
      team.ids.forEach((id,i)=>check(cards[i][0],id,tier,id===team.loan));
    }
  });
  test(t('地下按借位槽显示满档图鉴，排除普通色','Underground marks loan slots and skips regular forms'), async()=>{
    for(const useLoan of [true,false]) {
      const plan = useLoan ? route.underground.loan : route.underground.own;
      for(const [screen,day] of plan.screens.entries()) {
        const html = await render({mode:'day',useLoan,screen,tier:6});
        const cards = [...html.matchAll(/<div class="(?:loan)?"[^>]*><span class="profile-top"[\s\S]*?<\/div>/g)];
        assert.equal(cards.length,30);
        day.trips.forEach((trip,i)=>trip.ids.forEach((id,j)=>check(cards[i*3+j][0],id,20,j===trip.guest)));
      }
    }
  });
}
