<script setup>
import {onMounted,ref} from 'vue';
import {useLocale} from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import {caveNames} from '../utils/undergroundNames.mjs';

const props=defineProps(['box','opening','ready','boxPath']);
const emit=defineEmits(['finish','fill','regular']);
const {t}=useLocale();
const { trUgTheme } = useDomainI18n();
const dialog=ref(null);
const key=props.box.undergroundSeedIssue??'LEGACY';
const canFill=key==='SCREEN'&&props.box.undergroundSeed?.shown.length===0;
const shown=ref(props.opening?.length===4?[...props.opening]:['','','','']);
const reasons={
  SCREEN:['导出时没能核对四个洞窟。若导出后没有派队，可按游戏里的坑号补填。','The export could not verify all four caves. If you have not sent any teams since exporting, fill in the current bays.','エクスポート時に4つの洞窟を確認できませんでした。その後まだ派遣していなければ、ゲームの枠番号に合わせて入力できます。'],
  BUSY:['导出时还有队伍在外或等待领取，下一次出发的状态还没确定。收齐后再导出即可。','Some teams were still out or awaiting collection. Collect them first, then export again.','エクスポート時に探索中または回収待ちのチームがあり、次の出発時の状態が確定していません。全チームを回収してから、もう一度エクスポートしてください。'],
  LOCKED:['未能确认已开放四个坑位。种子配队需要四坑全部解锁。','Four unlocked bays are required. This export could not confirm all four.','4枠すべての解放を確認できませんでした。シードでの編成には4枠すべての解放が必要です。'],
  POOL:['未能核对全部遭遇和掉落条件。当前种子配队需要六区合流、联盟通关以及相应的石板和化石进度。','The encounter and loot pools could not be verified. Seeded plans need all six regions joined, Leagues cleared and the relevant plate and fossil progress.','出現するポケモンとドロップの条件を確認できませんでした。シードで編成するには、6地方の合流・リーグ制覇に加え、プレートと化石の進捗条件を満たす必要があります。'],
  DATE:['导出时游戏中的地下日期尚未更新。打开游戏的地下派遣页后重新导出。','The Underground day had not rolled over. Open the dispatch screen in the game and export again.','エクスポート時に地下通路の日付がまだ更新されていませんでした。ゲームで地下通路の派遣画面を開き、もう一度エクスポートしてください。'],
  DONE:['导出时今天的十趟已经派完。下个游戏日再导出，即可计算新一轮。','All ten trips had been dispatched at export. Export again on the next game day.','エクスポート時点で今日の10回分はすべて派遣済みです。ゲーム内の日付が変わったら、もう一度エクスポートしてください。'],
  COUNTER:['缺少可靠的出发序号、已派次数或队员占用记录。请在游戏中核对派遣状态后重新导出。','The launch counter, trip count or used team members could not be verified. Check your dispatches and export again.','出発番号、派遣回数、使用済みのポケモンを確認できません。ゲームで派遣状況を確認し、もう一度エクスポートしてください。'],
  VERSION:['当前游戏版本与已验证的 0.6.354 不符，无法可靠预测战斗和奖励。','The game build differs from the verified 0.6.354 build. Battles and drops cannot be predicted reliably.','ゲームのバージョンが検証済みの0.6.354と異なるため、バトルと報酬を正確に予測できません。'],
  UNAVAILABLE:['书签没有读到完整的地下状态。请重新打开游戏的地下派遣页，再导出一次。','The bookmark could not read the Underground state. Reopen the dispatch screen and export again.','ブックマークで地下通路の状態をすべて取得できませんでした。ゲームで派遣画面を開き直し、もう一度エクスポートしてください。'],
  LEGACY:['这份 Box 缺少当天的出发数据。旧书签、普通备份或直接导入的存档可能不包含这些信息。请用新版书签重新导出。','Daily launch data is missing. Older bookmarks, regular backups and direct saves may omit it. Export with the latest bookmark.','今日の出発データがありません。古いブックマーク、通常のバックアップ、セーブデータの直接読み込みでは含まれない場合があります。最新のブックマークで再度エクスポートしてください。'],
  EXPIRED:['这份 Box 的出发数据属于上个游戏日，今日序号和队员占用需要重新确认。请重新导出。','Launch data belongs to an earlier game day. Export again for today’s counter and available Pokémon.','出発データが前日以前のものです。今日の出発番号と使えるポケモンを確認するため、もう一度エクスポートしてください。'],
  INVALID:['地下数据不完整或记录不一致，请用新版书签重新导出。','Underground data is incomplete or inconsistent. Export again using the latest bookmark.','地下通路のデータに不足または不一致があります。最新のブックマークでもう一度エクスポートしてください。'],
  CAPACITY:['浏览器空间不足，上次只保存了普通 Box。腾出空间后可重新导入原文件。','Storage was low, so only the regular Box was saved. Free space and reimport the original file.','ブラウザの空き容量が足りず、前回は通常のボックスだけを保存しました。空き容量を確保し、元のファイルを読み込み直してください。']
};
onMounted(()=>dialog.value.showModal());
</script>

<template>
  <dialog ref="dialog" aria-labelledby="ug-gap-title" class="seed-prompt" @cancel.prevent="emit('finish',false)">
    <header>
      <h2 id="ug-gap-title">{{ canFill?t('补填当前四个洞窟','Enter the four current caves', '現在の4つの洞窟を入力'):t('本次无法按种子配队','Seeded teams unavailable', 'シードで編成できません') }}</h2>
      <button type="button" class="close" :aria-label="t('关闭','Close', '閉じる')" @click="emit('finish',false)">×</button>
    </header>
    <p>{{ t(...(reasons[key]??reasons.INVALID)) }}</p>
    <div v-if="canFill" class="draws">
      <label v-for="(_,i) in shown" :key="i">{{ t('坑 ','Bay ', '枠') }}{{i+1}}
        <select v-model="shown[i]">
          <option value="">{{ t('选择洞窟','Select cave', '洞窟を選ぶ') }}</option>
          <option v-for="(name,id) in caveNames" :key="id" :value="id"
            :disabled="shown.includes(id)&&shown[i]!==id">{{ trUgTheme(name) }}</option>
        </select>
      </label>
    </div>
    <a v-else-if="!['DONE','VERSION','LOCKED','POOL'].includes(key)" :href="boxPath">{{ t('前往我的 Box','Manage My Box', 'マイボックスへ') }} →</a>
    <footer>
      <button type="button" :class="{primary:!canFill}" @click="emit('regular')">{{ ready?t('继续普通推荐','Continue with regular teams', '通常モードで続ける'):t('返回填写普通方案','Back to regular setup', '通常モードの設定に戻る') }}</button>
      <button v-if="canFill" type="button" class="primary" :disabled="shown.includes('')" @click="emit('fill',[...shown])">{{ t('按这四坑配队','Use these caves', 'この4枠で編成') }}</button>
    </footer>
  </dialog>
</template>

<style scoped>
.seed-prompt{position:fixed;inset:0;margin:auto;max-height:90dvh;width:min(480px,calc(100% - 28px));box-sizing:border-box;
  padding:20px;border:1px solid var(--ug-border);border-radius:16px;color:var(--vp-c-text-1);
  background:var(--vp-c-bg);box-shadow:0 22px 65px #102c4e30}
.seed-prompt::backdrop{background:#0a20365c}
.seed-prompt header,.seed-prompt footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
.seed-prompt h2{margin:0;padding:0;border:none;font-size:19px;line-height:1.45;letter-spacing:0}
.seed-prompt p{font-size:15px;line-height:1.7;margin:12px 0;color:var(--vp-c-text-2)}
.seed-prompt a{color:var(--ug-tone);font-weight:650}
.seed-prompt button,.draws select{min-height:44px;border-radius:9px;font-weight:600;cursor:pointer}
.seed-prompt .close{font-size:24px;min-width:40px}
.draws{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}
.draws label{display:grid;gap:3px;color:var(--vp-c-text-2);min-width:0}
.draws select,.seed-prompt footer button{color:var(--ug-tone);background:var(--ug-wash);padding:7px 12px;min-width:0;width:100%}
.draws select{appearance:auto}
.seed-prompt footer{margin-top:20px}
.seed-prompt footer .primary{background:#125883;color:white}
.seed-prompt button:disabled{opacity:.5;cursor:not-allowed}
.seed-prompt :is(button,select):focus-visible{outline:3px solid var(--ug-tone);outline-offset:2px}
@media(max-width:480px){.seed-prompt footer{flex-direction:column-reverse}.seed-prompt{padding:14px}.draws select{padding:6px}}
</style>
