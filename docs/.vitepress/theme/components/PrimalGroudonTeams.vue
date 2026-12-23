<script setup>
import {computed,ref} from 'vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';
import TeamSimulationLink from './TeamSimulationLink.vue';
import {useLocale} from '../utils/i18n';
import {groudon,regionsFor,groudonRequest} from '../utils/primalGroudon.mjs';
import {challengeHeading} from '../utils/eliteBoxView.mjs';

const props=defineProps({diff:{type:String,required:true}});
const locale=useLocale();
const {t,tf,pokeName,regionName}=locale;
const plans=computed(()=>groudon.plans[props.diff]);
const choices=ref({});
const pick=plan=>plan.points.find(p=>p.dex===choices.value[plan.name])??plan.points[0];
const names=computed(()=>({
  shared:t('普通捕获至精英 V 同队','One team through Elite V'),
  lower:props.diff==='capture'?t('斗笠菇队','Breloom team'):t('低图鉴加成','Lower Dex bonus'),
  palkia:t('帕路奇亚队','Palkia team'),
  slowbro:t('只换第 2 位','Change slot 2 only'),
  mantine:t('巨翅飞鱼队','Mantine team'),
  pair:t('低图鉴加成','Lower Dex bonus'),
  unfed:t('超级呆壳兽不开口味','Mega Slowbro without taste')
}));
function flavor(key){
  if(!key)return t('未开口味','No taste');
  return key==='spa'?t('喜涩 · 厌辣','Dry +20% · −Atk'):t('喜辣 · 厌涩','Spicy +20% · −SpA');
}
const rows=computed(()=>plans.value.map(plan=>{
  const point=pick(plan);
  const req=groudonRequest(props.diff,plan,point);
  const names=plan.ids.map(id=>pokeName(id));
  const regions=regionsFor(plan).map(regionName).join(t('、',', '));
  const dex=point.dex?tf('{regions}各 {p}%','{p}% each in {regions}',{regions,p:point.dex}):t('无需图鉴加成','No Dex bonus needed');
  return {plan,point,req,names,dex,key:[props.diff,plan.name,point.dex].join('/'),
    rate:(point.wins*100/groudon.trials).toFixed(1),turns:(point.turns/groudon.trials).toFixed(1)};
}));
const copied=ref(''),failed=ref('');
async function copy(row){
  const target={...row.req,id:row.req.target};
  const heading=challengeHeading(target,locale);
  const team=row.names.map((name,i)=>(i+1)+'. '+name+' ('+flavor(row.plan.flavors[i])+')');
  const text=[heading.name+' · '+heading.label+' · '+t('胜率 ','Win rate ')+row.rate+'%',
    t('全员异色 Lv.100 R5 · 自动替换开启 · 已开口味均满味','All Shiny Lv.100 R5 · Auto-switch on · Max taste where enabled'),
    t('异色图鉴 · ','Shiny Dex · ')+row.dex,...team].join('\n');
  copied.value=failed.value='';
  try{await navigator.clipboard.writeText(text);copied.value=row.key;}
  catch{failed.value=row.key;}
}
</script>

<template>
  <section class="primal" :aria-label="t('核心池配队','Core teams')">
    <div class="conditions">
      <strong>{{ t('全员异色 · Lv.100 · R5','All Shiny · Lv.100 · R5') }}</strong>
      <strong>{{ t('自动替换开启','Auto-switch on') }}</strong>
      <span>{{ t('满味 +20%（每只 16 颗），未开口味另标。','Max taste +20% (16 cubes each) unless marked.') }}</span>
    </div>
    <p class="context">{{ t('按地下通道、方块首领和糖果工厂的 63 只方案复用。','These teams reuse a 63-member roster for the Underground, Pokéblock Bosses and Candy Factory. Extra training is marked.') }}</p>
    <p v-if="diff==='capture'||diff==='chroma'" class="context">{{ diff==='capture'?t('每胜投 1 球，基础捕获率 1%。捕获成功后开启精英 I。','Each win gives one throw at a base 1% catch chance. Catch it to unlock Elite I.'):t('通关精英 V 后，每胜投 1 球，基础捕获率 1%。','After Elite V, each win gives one throw at a base 1% catch chance.') }}</p>
    <p v-else-if="diff!=='1'" class="context">{{t('本阶仅需首通，不投球。','Clear this tier once. No catch attempt.') }}</p>
    <article v-for="({plan,point,req,names:members,dex,key,rate,turns},index) in rows" :key="plan.name" class="formation" :class="{lead:index===0}">
      <div class="head">
        <strong class="plan-title">{{ names[plan.name] }}</strong>
        <span class="score">{{ t('胜率','Win rate') }} <b>{{ rate }}%</b></span>
        <span class="detail">{{ tf('平均 {n} 回合','Avg. {n} turns',{n:turns}) }}</span>
        <span v-if="!plan.extra.length" class="reuse">{{ t('全队复用','All six reused') }}</span>
        <span v-else class="extra">{{ t('另练','Train separately') }} · {{ plan.extra.map(id=>pokeName(id)).join(t('、',', ')) }}</span>
      </div>
      <TeamAvatarStrip :ids="plan.ids" :names="members" :shinies="req.team.map(m=>m.shiny)" :captions="plan.flavors.map(flavor)" size="md" show-order />
      <div class="dex-line">
        <span>{{ t('异色图鉴','Shiny Dex') }} · <b>{{ dex }}</b></span>
        <div v-if="plan.points.length>1" class="points" role="group" :aria-label="names[plan.name]+' · '+t('图鉴进度','Dex progress')">
          <button v-for="p in plan.points" :key="p.dex" type="button" :aria-pressed="point===p" @click="choices[plan.name]=p.dex">{{ p.dex }}%</button>
        </div>
      </div>
      <div class="foot">
        <span class="detail">{{ tf('{w} 胜 / {n} 场','Battle wins · {w} / {n}',{w:point.wins,n:groudon.trials}) }}</span>
        <TeamSimulationLink :request="req" />
        <button type="button" class="pc-btn pc-btn-sm" @click="copy(rows[index])">{{copied===key?t('已复制','Copied'):t('复制配队','Copy team')}}</button>
        <span v-if="failed===key" role="alert">{{t('无法复制，请允许使用剪贴板。','Allow clipboard access to copy this team.') }}</span>
      </div>
    </article>
    <details class="notes">
      <summary>{{t('获取前置与实测条件','Prerequisites and trial conditions')}} · v{{groudon.version}}</summary>
      <p>{{t('先取得所列的异色传说及对应的异色超级进化石。盖欧卡与帕路奇亚均用普通形态。','Obtain the listed Shiny Legendary and matching Shiny Mega Stone first. Use regular-form Kyogre or Palkia.') }}</p>
      <p>{{t('图鉴百分比是同一队实测时各地区同时采用的进度。每 10% 增加 2% 属性。按卡片顺序编队，不禁用招式。','The listed regions were tested together at the selected Shiny Dex progress. Each 10% adds 2% to stats. Use the numbered order with all moves enabled.') }}</p>
    </details>
  </section>
</template>

<style scoped>
.primal {margin-top:12px;min-width:0;font-size:14px;line-height:1.55;font-variant-numeric:tabular-nums;}
.conditions,.head,.foot,.dex-line,.points {display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;}
.conditions strong,.reuse {color:var(--vp-c-brand-1)}
.conditions strong,.extra,.reuse {border-radius:5px;padding:3px 8px;background:var(--vp-c-brand-soft);font-weight:700;}
.conditions span,.detail,.context,.notes p {font-size:13px;color:var(--vp-c-text-2);}
.primal .context,.notes p {margin:5px 0;line-height:1.6;}
.formation {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin:14px 0;padding:16px;border:1px solid var(--keyline);border-radius:12px;background:var(--vp-c-bg);}
.formation.lead {border-top:3px solid var(--vp-c-brand-1);}
.plan-title {font-size:16px;}
.score {display:inline-flex;align-items:baseline;gap:5px;white-space:nowrap;}
.score b {font-size:21px;color:var(--vp-c-brand-1);}
.extra,.reuse {margin-left:auto;font-size:13px;}
.extra {background:var(--vp-c-warning-soft);color:var(--vp-c-warning-1);}
.dex-line {justify-content:space-between;font-size:13px;}
.points {gap:4px;}
.points button {padding:5px 9px;border-radius:6px;min-height:34px;background:var(--vp-c-bg-soft);font-weight:600;}
.points button[aria-pressed=true] {background:var(--vp-c-brand-1);color:var(--vp-c-bg);}
.points button:hover {outline:1px solid var(--vp-c-brand-1)}
.foot {border-top:1px solid var(--keyline);padding-top:10px;gap:8px;}
.foot .detail {margin-right:auto;}
.notes {margin:10px 0;}
.notes summary {cursor:pointer;font-weight:600;}
@container (max-width:620px){.formation {padding:11px;gap:10px}.head {gap:4px 10px}.plan-title,.foot .detail {width:100%}.extra,.reuse {margin-left:0}.points button{padding-inline:7px}.points{gap:4px}.foot{gap:6px}.conditions{gap:5px}.formation :deep(.ps-avatar-cap){white-space:normal;line-height:1.3;}}
</style>
