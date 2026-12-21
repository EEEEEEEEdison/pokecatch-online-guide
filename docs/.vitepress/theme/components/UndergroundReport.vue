<script setup>
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';
import PokedexSprite from './PokedexSprite.vue';

const props=defineProps({result:Object,fromFloor:Number,pct:Function});
const {t,pokeName}=useLocale();
const d=computed(()=>props.result.depth);
const report=computed(()=>props.result.underground);
const examples=computed(()=>[report.value.lowest,report.value.highest].filter(Boolean));
const wildLosses=computed(()=>props.result.n-props.result.wins-report.value.guardDefeats);
const count=n=>n.toLocaleString('en-US');
const number=n=>Number(n.toFixed(2));
const floor=n=>t(number(n)+' 层','Floor '+number(n));
const runs=n=>t(count(n)+' 场',count(n)+(n===1?' run':' runs'));

function crossingText(c){
  const guard=c.guard?pokeName(c.guard):'';
  return guard
    ?t(`同在第 ${c.floor} 层，这场遇到守卫${guard}，整层用 ${c.turns} 回合通过。`,
       `On floor ${c.floor}, the guard was ${guard}. The team cleared the floor in ${c.turns} rounds.`)
    :t(`这场用 ${c.turns} 回合通过第 ${c.floor} 层，共打赢 ${c.battles} 场战斗。`,
       `The team cleared floor ${c.floor} in ${c.turns} rounds across ${c.battles} ${c.battles===1?'battle':'battles'}.`);
}
function guardText(run){
  const top=report.value.guards[0];
  const total=t(`全程打赢 ${run.guardWins} 场守卫战`,`The team beat ${run.guardWins} ${run.guardWins===1?'guard':'guards'}`);
  if(!top||(run.end?.guard&&run.end.id===top.id&&!run.topGuardWins))return total+t('。','.');
  const name=pokeName(top.id);
  return total+(run.topGuardWins
    ?t(`，其中 ${run.topGuardWins} 次击败${name}。`,`, including ${run.topGuardWins} ${run.topGuardWins===1?'win':'wins'} against ${name}.`)
    :t(`，途中没遇到守卫${name}。`,` without facing ${name} as a guard.`));
}
function lossText(end){
  const hp=props.pct(end.partyHp);
  const opener=end.partyHp===1?t('全队满血迎战','The team started at full HP')
    :t(`连战 ${end.fightsSinceHeal} 场后，全队剩余 ${hp} 体力`,
      `After ${end.fightsSinceHeal} ${end.fightsSinceHeal===1?'fight':'fights'} without a full heal, the team started with ${hp} HP`);
  const status={freeze:t('冰冻','Freezing'),sleep:t('睡眠','Sleep'),paralysis:t('麻痹','Paralysis'),confusion:t('混乱','Confusion')};
  const missed=Object.entries(end.missedActions).map(([key,n])=>
    t(`${status[key]}让队伍少出手 ${n} 次。`,`${status[key]} cost the team ${n} ${n===1?'action':'actions'}. `)).join('');
  return opener+t('。','. ')+missed+t(
    `${end.turns} 回合后，对手还剩 ${props.pct(end.foeHp)} 体力。`,
    `After ${end.turns} ${end.turns===1?'round':'rounds'}, the foe had ${props.pct(end.foeHp)} HP left.`);
}
</script>

<template>
  <div class="underground">
    <div class="overview">
      <div>
        <small>{{ t('常见通过范围','Typical last floor cleared') }}</small>
        <strong>{{ d.high<fromFloor?t('未过首层','No floor cleared'):d.low===d.high?floor(d.low):t(d.low+'–'+d.high+' 层','Floors '+d.low+'–'+d.high) }}</strong>
        <small>{{ t('本次有 '+pct(report.typical/result.n)+' 的挑战落在此范围',pct(report.typical/result.n)+' of runs in this range') }}</small>
      </div>
      <div>
        <small>{{ t('平均通过至','Average clear') }}</small>
        <strong>{{ floor(d.mean) }}</strong>
        <small>{{ t('中位数','Median') }} {{ floor(d.median) }}</small>
      </div>
      <div>
        <small>{{ t('通过第 '+report.milestone+' 层','Cleared floor '+report.milestone) }}</small>
        <strong>{{ pct(report.passed/result.n) }}</strong>
        <small>{{ count(report.passed) }} / {{ runs(result.n) }}</small>
      </div>
    </div>
    <small class="note">{{ t('平均打到 '+floor(d.reached)+'，战败层不算通过。常见范围取第 10 至 90 百分位，通关率按中位数向上取到最近的守卫层。','Runs reached floor '+number(d.reached)+' on average. The failed floor is excluded from clears. The range spans the 10th to 90th percentiles. The clear rate uses the first guard floor at or above the median.') }}</small>
    <p v-if="fromFloor>1" class="note">{{ t('从第 '+fromFloor+' 层出发，首层战败记为通过至第 '+(fromFloor-1)+' 层。','Starting at floor '+fromFloor+' means a first-floor loss counts as clearing through floor '+(fromFloor-1)+'.') }}</p>

    <div class="caption">
      <b>{{ report.highest?t('最低与最高场次对照','Lowest and highest runs'):t('所有场次通过层数相同','All runs cleared the same number of floors') }}</b>
      <small>{{ t('并列时展示最早一场','Ties show the first matching run') }}</small>
    </div>
    <div class="examples">
      <div v-for="(run,i) in examples" :key="run.trial" class="example">
        <div class="headline">
          <b v-if="run.cleared<fromFloor">{{ t('未通过起始层','Lost on the first floor') }}</b>
          <b v-else>{{ !report.highest?t('均通过至','All cleared through'):i?t('最高通过至','Best clear'):t('最低通过至','Lowest clear') }} {{ floor(run.cleared) }}</b>
          <small><template v-if="run.ties>1">{{ t('共 '+runs(run.ties),runs(run.ties)+' tied') }} · </template>{{ t('第 '+count(run.trial)+' 场','Run '+count(run.trial)) }}</small>
        </div>
        <p v-if="run.crossing">{{ crossingText(run.crossing) }}</p>
        <p v-if="run.crossing && run.guardWins">{{ guardText(run) }}</p>
        <div v-if="run.end" class="encounter">
          <PokedexSprite :mon-id="run.end.id" alt=""/>
          <div>
            <b>{{ t('第 '+run.end.floor+' 层败给','Lost on floor '+run.end.floor+' to ') }}{{ run.end.guard?t('守卫','guard '):t('野生','wild ') }}{{ pokeName(run.end.id) }}</b>
            <p>{{ lossText(run.end) }}</p>
          </div>
        </div>
        <p v-else>{{ t('已通过第 '+d.limit+' 层，到达地下通道终点。','Cleared the final floor, '+count(d.limit)+'.') }}</p>
      </div>
    </div>

    <div class="caption"><b>{{ t('挑战结束原因','How runs ended') }}</b><small>{{ runs(result.n) }}</small></div>
    <div class="segments" aria-hidden="true">
      <i :style="{flex:report.guardDefeats}"></i><i :style="{flex:wildLosses}"></i><i :style="{flex:result.wins}"></i>
    </div>
    <div class="legend">
      <span v-if="report.guardDefeats">{{ t('败给守卫','Lost to guards') }} <b>{{ pct(report.guardDefeats/result.n) }}</b> · {{ runs(report.guardDefeats) }}</span>
      <span v-if="wildLosses" class="wild">{{ t('败给野生对手','Lost to wild opponents') }} <b>{{ pct(wildLosses/result.n) }}</b> · {{ runs(wildLosses) }}</span>
      <span v-if="result.wins" class="cleared">{{ t('通关','Cleared') }} <b>{{ pct(result.rate) }}</b> · {{ runs(result.wins) }}</span>
    </div>
    <div v-if="report.guards.length" class="guards">
      <small>{{ t('最常败给的守卫','Most frequent guard losses') }}</small>
      <span v-for="g in report.guards.slice(0,3)" :key="g.id">{{ pokeName(g.id) }} · {{ runs(g.n) }}</span>
    </div>
  </div>
</template>

<style scoped>
.underground {--wild:#ce8536;--clear:#34926d;line-height:1.55}
.underground small,.note {display:block;color:var(--quiet);font-size:13px}
.note {margin-top:6px}
.underground p {margin:4px 0 0;line-height:1.55;font-size:14px}
.overview,.examples {display:grid;gap:12px}
.overview {grid-template-columns:1.2fr 1fr 1fr;padding:14px 18px;background:var(--tint);border-radius:6px}
.overview strong {display:block;color:var(--accent);font-size:23px;line-height:1.4;margin:2px 0}
.caption,.headline,.legend,.guards {display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 16px}
.caption,.headline {justify-content:space-between}
.caption {margin:16px 0 8px}
.caption b {font-size:16px}
.examples {grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
.example {padding:12px 14px;border:1px solid var(--pc-border);border-radius:6px}
.headline b {font-size:17px;color:var(--accent)}
.encounter {display:flex;align-items:center;gap:10px;margin-top:8px}
.encounter img {width:48px;height:48px;image-rendering:pixelated;flex:none}
.encounter p {margin:0}
.segments {display:flex;overflow:hidden;height:8px;border-radius:3px}
.segments i,.legend span::before {background:var(--accent)}
.segments i:nth-child(2),.legend .wild::before {background:var(--wild)}
.segments i:last-child,.legend .cleared::before {background:var(--clear)}
.legend span::before {content:"";display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:2px}
.legend,.guards {margin-top:8px}
@container (max-width:760px){
  .examples {grid-auto-flow:row}
  .overview {padding:12px}
  .overview strong {font-size:19px}
}
@container (max-width:580px){
  .overview {grid-template-columns:1fr 1fr;gap:10px}
  .overview>div:first-child {grid-column:1/-1;border-bottom:1px solid var(--pc-border);padding-bottom:8px}
  .overview>div:first-child strong {font-size:23px}
  .example {padding:10px}
  .guards small {width:100%}
}
</style>
