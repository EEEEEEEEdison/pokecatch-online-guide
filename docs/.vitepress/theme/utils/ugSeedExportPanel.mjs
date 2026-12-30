import {expandBoxSave,seedForBox,parisDay,dayMaterial,seedRules} from './ugSeedExport.mjs';

// This body runs in the game tab. The dialog is created before reading the
// save. Closing it discards the selection, including after an error.
function downloadBox(select,version,unpack,project,dateKey,material,rules){
  if(location.origin!=='https://pokecatch-online.app')return alert('请在游戏页使用 / Open the game first');
  function download(seed){
    const raw=localStorage.getItem('gachamon-save-v1');
    if(!raw)throw new RangeError('MISSING');
    const save=unpack(JSON.parse(raw));
    const box=select(save);
    box.bookmarkVersion=version;
    if(seed){
      const scripts=Array.from(document.scripts).filter(s=>s.src.startsWith(location.origin+'/bundle/app.'));
      if(window.BUILD!==rules.build||scripts.length!==1||new URL(scripts[0].src).pathname!==rules.script)
        throw new RangeError('VERSION');
      const visible=()=>{
        const board=document.querySelector('#screen-underground.active .ug[data-tab="exp"] [data-ug-bays]');
        if(!board)return null;
        return [0,1,2,3].map(i=>{
          const cell=board.querySelector('.ug-bay.idle[data-bay="'+i+'"]');
          return rules.themes.find(key=>cell?.querySelector('.ug-scene.t-'+key));
        });
      };
      box.undergroundSeed=project(save,box,dateKey(Date.now()),visible,rules,material);
    }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(box)],{type:'application/json'}));
    a.download=seed?'pokecatch-box-underground.json':'pokecatch-box.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  // Without modal support keep the one-click ordinary export.
  if(typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal){
    try{download(false);}catch{alert('无法读取本机存档 / Cannot read the local save');}
    return;
  }
  if(window.top!==window||document.getElementById('pc-box-export'))return;
  let en=!navigator.language.toLowerCase().startsWith('zh');
  const t=(zh,english)=>en?english:zh;
  const dialog=document.createElement('dialog');
  dialog.id='pc-box-export';
  const root=document.createElement('div').attachShadow({mode:'closed'});
  dialog.append(root.host);
  dialog.style.cssText='position:fixed;inset:0;margin:auto;width:min(360px,100vw - 28px);box-sizing:border-box;max-height:92dvh;overflow:auto;padding:0;color-scheme:light dark;background:Canvas;color:CanvasText;border:0;border-radius:16px;box-shadow:0 8px 42px #0005';
  function add(tag,parent=root){
    const el=document.createElement(tag);parent.append(el);return el;
  }
  add('style').textContent=':host{display:block;text-align:left;font:15px/1.5 system-ui;padding:18px;overflow-wrap:anywhere}header,label,footer{display:flex;align-items:center;gap:10px}strong{font-size:19px;flex:1}button,input{font:inherit;cursor:pointer;accent-color:#067c72}button{border:1px solid #849d9c;border-radius:9px;background:transparent;color:inherit;padding:7px 12px}label{margin:18px 0 0;font-weight:600;cursor:pointer}input{width:21px;height:21px;margin:0}p{margin:6px 0 16px}footer button:last-child{background:#067369;color:white;border-color:#067369;flex:1}output{display:block;background:#fff1dc;color:#833a08;border-radius:8px;padding:9px;margin-bottom:12px}output:empty{display:none}';
  const header=add('header'),title=add('strong',header),language=add('button',header);
  const label=add('label'),opt=add('input',label),name=add('span',label);
  opt.type='checkbox';
  opt.checked=false;
  const info=add('p'),error=add('output'),bar=add('footer'),close=add('button',bar),ok=add('button',bar);
  error.setAttribute('role','alert');
  function render(){
    dialog.lang=t('zh-CN','en');
    dialog.setAttribute('aria-label',title.textContent=t('导出我的 Box','Export My Box'));
    language.textContent=t('English','中文');
    name.textContent=t('地下通道','Underground');
    info.textContent=opt.checked?t('在游戏的地下派遣页导出。需四坑空闲，附带今日剩余趟数的随机输入，文件请勿分享。','Open Underground dispatch with all four caves idle. Includes inputs for today’s remaining trips. Keep this file private.'):
      t('只更新普通 Box。地下有队伍在外也可导出。','Update your regular Box, even while teams are away.');
    ok.textContent=opt.checked?t('导出含地下的 Box','Export with Underground'):t('导出普通 Box','Export Box');
    close.textContent=t('取消','Cancel');
    error.textContent='';
  }
  language.onclick=()=>{en=!en;render();};
  opt.onchange=render;
  close.onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  ok.onclick=()=>{
    try{download(opt.checked);dialog.close();}
    catch(e){
      const messages={
        VERSION:t('仅支持游戏 0.6.354 指定版本。','Requires the supported 0.6.354 build.'),
        SCREEN:t('请打开地下派遣页，核对四个可见洞口。','Open Underground dispatch and check the four visible caves.'),
        BUSY:t('有在外或待领取的队伍。','A trip is active or awaiting collection.'),
        DATE:t('游戏日期与巴黎日不符，请重新打开派遣页。','The Paris date changed. Reopen dispatch.'),
        LOCKED:t('需解锁四个坑位。','Unlock all four caves first.'),
        POOL:t('仅支持六区已合流、联盟通关且石板及化石已解锁的存档。','Requires all six regions merged, Leagues cleared and plates and fossils unlocked.'),
        COUNTER:t('无法确认当日派遣进度。','Could not verify today’s trip history.'),
        DONE:t('今日已派满。','No trips left today.')
      };
      error.textContent=Object.hasOwn(messages,e.message)?messages[e.message]+t(' 可取消勾选，导出普通 Box。',' Uncheck Underground to export a regular Box.'):
        t('无法读取存档，请检查本机存储及下载权限。','Check your local save, storage and download permissions.');
    }
  };
  render();
  document.body.append(dialog);
  dialog.showModal();
}

export function createBookmark(pickBox,version){
  const args=[pickBox,version,expandBoxSave,seedForBox,parisDay,dayMaterial,seedRules]
    .map(x=>typeof x==='function'?x.toString():JSON.stringify(x));
  const script='void ('+downloadBox.toString()+')('+args.join(',')+')';
  return 'javascript:'+encodeURIComponent(script.split(/\r?\n/).map(line=>line.trim()).filter(line=>!line.startsWith('//')).join('\n'));
}
