<script setup lang="ts">
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';
import { pokemonSpriteId, shinySpriteUrl } from '../utils/sprite';
import { data as shinyFiles } from '../utils/shinySprites.data';
import PokedexSprite from './PokedexSprite.vue';
import { boxMembers } from '../utils/box.mjs';
import { challengeHeading } from '../utils/eliteBoxView.mjs';
import dictionary from '../../data/en-dict.json';

type Score = { n:number; wins:number; rate:number; interval:[number,number]; avgTurns:number };
type Change = { key:string; disable?:string[]; restore?:string[] };
type Plan = {
  condition:{target:number|string; tier:number; autoSwitch:boolean; night:boolean; encounter?:string; forme?:number; shinyFoe?:boolean};
  catchRate?:number; openingSlots?:number;
  order:string[]; opening:string[]; changes:Change[]; proposed:Change[];
  baseline:Score; adjusted?:Score; selected:Score; measuredGain:number;
  counts:{blocked:number; entered:number; losses:number; exits:number; throws:number|null; caught:number|null};
};
const availableShiny = new Set(shinyFiles);
type Member = {id:number; shiny:boolean; level:number; rank:number; shinyBonus:number; ban:string[]};
const props=defineProps<{
  report:{plans:Plan[]; revision:number|string; coverage:{eligible:number; finalists:number}; pilot:{orders:number}; tieImpact?:{state:string}};
  box:Parameters<typeof boxMembers>[0]; revision:number|string;
}>();
const locale=useLocale();
const { t,tf,pokeName,typeName }=locale;
const plan=computed(()=>props.report.revision===props.revision?props.report.plans[0]:null);
const heading=computed(()=>{
  const q=plan.value?.condition;
  return q && challengeHeading({...q,id:q.target},locale);
});
const members=computed(()=>new Map<string,Member>(boxMembers(props.box).map((m:Member,i:number)=>[props.revision+':'+i,m])));
const score=computed(()=>plan.value?.selected);
const format=(n:number)=>Number(n.toFixed(2)).toString();
const pct=(p:number)=>format(p*100)+'%';
const name=(key:string)=>pokeName(members.value.get(key)!.id);
const slug=(x:string)=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
const moves=new Map(Object.entries(dictionary.moves).map(([zh,en])=>[slug(en),[zh,en]]));
function move(key:string){
  const form=/^(judgment|techno-blast)-([a-z]+)$/.exec(key);
  const entry=moves.get(slug(form?.[1]??(key==='vice-grip'?'vise-grip':key)));
  const label=entry?t(entry[0],entry[1]):key;
  return form?label+' · '+typeName(form[2]):label;
}
const opening=computed(()=>plan.value?.opening.map(key=>({key,member:members.value.get(key)!}))??[]);
const editText=computed(()=>plan.value?.proposed.flatMap(change=>[
  ...(change.restore??[]).map(k=>tf('{name} 恢复「{move}」','Restore {move} for {name}',{name:name(change.key),move:move(k)})),
  ...(change.disable??[]).map(k=>tf('{name} 禁用「{move}」','Disable {move} for {name}',{name:name(change.key),move:move(k)}))
])??[]);
</script>

<template>
  <section v-if="plan && score" class="eb-result" data-elite-result>
    <header>
      <div>
        <strong>{{ t('本次搜索推荐','Recommended in this search') }}<template v-if="report.tieImpact && report.tieImpact.state!=='stable'"> · {{ t('仅按线性顺序','Linear order only') }}</template></strong>
        <div class="eb-secondary" data-elite-heading>{{ heading.name }} · {{ heading.label }}</div>
      </div>
      <div class="eb-score">
        <b>{{ pct(score.rate) }}</b>
        <span>{{ plan.condition.encounter==='league' ? tf('{won}/{n} 次通关','{won}/{n} series cleared',{won:score.wins,n:score.n}) : tf('{won}/{n} 胜','{won}/{n} wins',{won:score.wins,n:score.n}) }}</span>
      </div>
    </header>
    <div class="eb-secondary eb-range">
      <span>{{ plan.condition.night ? t('夜晚模拟','Night simulation') : t('白天模拟','Day simulation') }}</span>
      <span>{{ t('95% 置信区间','95% confidence interval') }} {{ pct(score.interval[0]) }}–{{ pct(score.interval[1]) }}</span>
      <span>{{ tf('平均 {n} 回合','{n} turns on average',{n:format(score.avgTurns)}) }}</span>
    </div>
    <div v-if="plan.catchRate" class="eb-capture" data-elite-capture>
      <strong>{{ tf('每次进场预计捕获率 {p}','Catch chance per encounter {p}',{p:pct(score.rate*plan.catchRate)}) }}</strong>
      <span>{{ tf('击败后每球 {p}','Per throw after a win {p}',{p:pct(plan.catchRate)}) }}</span>
      <span v-if="plan.condition.encounter==='roam'">{{ t('不计树果和大师球','Without berries or a Master Ball') }}</span>
      <span v-else-if="plan.condition.encounter==='zone'">{{ t('不计树果加成','Without berry bonuses') }}</span>
    </div>
    <p v-if="score.wins===0" class="eb-warning" data-elite-zero>
      {{ t('有合法队伍，本次复测未观察到胜利。可扩大搜索范围或稍后再试。','This team is eligible. No wins were observed in the retest. Try a wider search or come back later.') }}
    </p>
    <div class="eb-heading">
      <strong>{{ plan.condition.encounter==='league' ? t('首战阵容','First battle lineup') : t('实际开战顺序','Opening battle order') }}</strong>
      <span class="eb-secondary">{{ plan.condition.autoSwitch?t('自动替换已开','Auto-switch on'):t('自动替换已关','Auto-switch off') }}</span>
    </div>
    <ol class="eb-order" data-elite-opening>
      <li v-for="({key,member},i) in opening" :key="key">
        <span class="eb-position">{{ i+1 }}</span>
        <img v-if="member.shiny && availableShiny.has(`${pokemonSpriteId(member.id)}.png`)"
          :src="shinySpriteUrl(member.id)" alt="" width="40" height="40" />
        <PokedexSprite v-else :mon-id="member.id" alt="" width="40" height="40" />
        <div>
          <strong>{{ name(key) }} <span v-if="member.shiny" class="eb-shiny" :aria-label="t('异色','Shiny')">★</span></strong>
          <b v-if="plan.openingSlots && i < plan.openingSlots" class="eb-lead">{{ t('首发','Lead') }}</b>
          <div class="eb-secondary">Lv.{{ member.level }} · R{{ member.rank }}<template v-if="member.shiny"> · {{ t('图鉴','Dex') }} +{{ member.shinyBonus }}%</template></div>
          <div class="eb-secondary">{{ tf('盒中第 {n} 只','Box entry {n}',{n:Number(key.split(':')[1])+1}) }}</div>
          <div v-if="member.ban.length" class="eb-secondary">{{ t('当前禁用','Disabled now') }} · {{ member.ban.map(move).join(' / ') }}</div>
        </div>
      </li>
    </ol>
    <p class="eb-order-line" data-elite-input>
      <strong>{{ t('编队顺序','Set your team in this order') }}</strong>
      {{ plan.order.map(name).join(' → ') }}
    </p>
    <div class="eb-edit" data-elite-edit>
      <strong v-if="plan.changes.length">{{ editText.join(' · ') }}</strong>
      <strong v-else>{{ t('保留当前禁招','Keep current move settings') }}</strong>
      <template v-if="plan.adjusted">
        <div v-if="!plan.changes.length">{{ t('测试过的调整','Change tested') }} · {{ editText.join(' · ') }}</div>
        <div>
          {{ t('原设置','Current') }} {{ plan.baseline.wins }}/{{ plan.baseline.n }} ({{ pct(plan.baseline.rate) }})
          → {{ t('调整后','Adjusted') }} {{ plan.adjusted.wins }}/{{ plan.adjusted.n }} ({{ pct(plan.adjusted.rate) }})
          <b>{{ plan.measuredGain>0?'+':'' }}{{ format(plan.measuredGain*100) }} {{ t('个百分点','pp') }}</b>
        </div>
        <div class="eb-secondary">{{ plan.changes.length
          ?t('同一队伍、同一组种子复测。需要在游戏内自行调整。','Retested with the same team and seeds. Apply the change in game.')
          :t('复测未能确认稳定提升，推荐沿用原设置。','The gain was inconclusive. Keep the original settings.') }}</div>
      </template>
    </div>
    <details>
      <summary>{{ t('搜索范围与战斗统计','Search coverage and battle counts') }}</summary>
      <div>{{ tf('可选 {n} 只 · 初筛 {orders} 种队序 · 复测 {finalists} 队','{n} eligible · {orders} orders screened · {finalists} teams retested',
        {n:report.coverage.eligible,orders:report.pilot.orders,finalists:report.coverage.finalists}) }}</div>
      <div v-if="plan.condition.encounter">{{ tf('进场 {n} · 胜利 {wins} · 战败 {losses} · 退出 {exits}',
        '{n} entered · {wins} wins · {losses} losses · {exits} exits',
        {n:plan.counts.entered,wins:score.wins,losses:plan.counts.losses,exits:plan.counts.exits}) }}</div>
      <div v-else>{{ tf('未进场 {blocked} · 进场 {n} · 击败 {wins} · 战败 {losses} · 退出 {exits} · 投球 {balls} · 捕获 {caught}',
        '{blocked} blocked · {n} entered · {wins} wins · {losses} losses · {exits} exits · {balls} throws · {caught} caught',
        {blocked:plan.counts.blocked,n:plan.counts.entered,wins:score.wins,losses:plan.counts.losses,exits:plan.counts.exits,balls:plan.counts.throws,caught:plan.counts.caught}) }}</div>
      <div v-if="plan.catchRate">{{ t('按每胜投一球估算捕获率，复测只统计战斗结果。','Estimates assume one throw per win. Retests count battle outcomes only.') }}</div>
      <div v-else-if="plan.condition.encounter==='league'">{{ t('同一队连续打完该地区全部对手才计一次通关。','A clear requires the same team to beat every opponent in the region in one run.') }}</div>
      <div v-else-if="!plan.condition.encounter">{{ t('仅估计本关击败率。精英 I–V 胜利不投球。','This estimates wins for the selected tier. Elite I–V victories do not trigger throws.') }}</div>
    </details>
  </section>
</template>

<style scoped>
.eb-result{container-type:inline-size;display:grid;gap:12px;min-width:0;margin-top:16px;padding-top:16px;border-top:1px solid var(--pc-border);color:var(--vp-c-text-1);font-size:14px;line-height:1.55;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.eb-result header,.eb-heading,.eb-range,.eb-score{display:flex;align-items:center;justify-content:space-between;gap:4px 12px;flex-wrap:wrap}
.eb-result header strong{font-size:16px}
.eb-score{color:var(--vp-c-brand-1);font-weight:600}
.eb-capture{display:flex;align-items:center;flex-wrap:wrap;gap:4px 16px;padding:8px 12px;border-radius:8px;background:var(--vp-c-brand-soft);font-size:14px}
.eb-capture strong{color:var(--vp-c-brand-1)}
.eb-score b{font-size:26px;line-height:1.2}
.eb-secondary,.eb-result details{color:var(--vp-c-text-2);font-size:13px}
.eb-heading{padding-top:12px;border-top:1px solid var(--pc-border)}
.eb-result .eb-order{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0;padding:0}
.eb-result .eb-order li{display:flex;align-items:center;gap:5px;margin:0;padding:8px 6px;min-width:0;border:1px solid var(--pc-border);border-radius:var(--pc-r-md);background:var(--pc-surface)}
.eb-position{font-size:12px;font-weight:700;color:var(--vp-c-brand-1)}
.eb-order img{margin:0;flex:none;object-fit:contain;image-rendering:pixelated}
.eb-order .eb-secondary{font-size:12px}
.eb-shiny,.eb-warning{color:var(--pc-warn)}
.eb-lead{font-size:12px;color:var(--vp-c-brand-1);background:var(--vp-c-brand-soft);padding:2px 5px;margin-left:4px;border-radius:4px}
.eb-result p{margin:0;font-size:13px;line-height:1.6}
.eb-order-line strong{margin-inline-end:6px}
.eb-edit{background:var(--vp-c-brand-soft);padding:10px 12px;border-radius:var(--pc-r-md);display:grid;gap:4px}
.eb-edit b{display:inline-block;color:var(--vp-c-brand-1)}
.eb-result summary{cursor:pointer}
@container (max-width:655px){.eb-result .eb-order{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container (max-width:425px){.eb-result .eb-order{grid-template-columns:1fr}.eb-range{display:grid}}
</style>
