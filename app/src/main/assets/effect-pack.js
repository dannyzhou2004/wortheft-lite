'use strict';
const effectPackKey='wortheft.feedbackSoundPack.v1';
const effectLabels=Object.freeze({right:'答对',wrong:'答错',hint:'提示',slash:'跳过词条',start:'开始'});
const effectMimes=['audio/wav','audio/mpeg','audio/ogg'];
let customEffectPlayer=null;
function currentEffectPack(){
 try{return JSON.parse(localStorage.getItem(effectPackKey)||'null')}catch{return null}
}
function playFeedbackSound(id){
 const custom=currentEffectPack()?.effects?.[id];
 if(!custom||!effectMimes.includes(custom.mime)){window.WortheftSound?.cue(id);return}
 customEffectPlayer?.pause();
 const player=new Audio('data:'+custom.mime+';base64,'+custom.base64);
 customEffectPlayer=player;
 player.volume=.75;
 player.play().catch(()=>{if(player===customEffectPlayer)window.WortheftSound?.cue(id)});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)customEffectPlayer?.pause()});

async function validateEffectPack(raw){
 const short=value=>typeof value==='string'&&value.trim().length>0&&value.length<=160;
 if(raw?.format!=='wortheft-effects'||raw.schema_version!==1||!short(raw.source)||!short(raw.license)||
    !raw.effects||Array.isArray(raw.effects)||typeof raw.effects!=='object')throw new Error('音效包版本、来源或许可有误。');
 const rows=Object.entries(raw.effects);
 if(!rows.length||rows.length>5)throw new Error('音效包至少应包含一个已支持的音效。');
 const checked={};
 const decoder=new AudioContext();
 try{
  for(const [id,item] of rows){
   if(!Object.hasOwn(effectLabels,id)||!effectMimes.includes(item?.mime)||typeof item?.base64!=='string'||
      !/^[0-9a-f]{64}$/.test(item?.sha256||'')||item.base64.length>262144)throw new Error('音效名称、格式或大小有误。');
   const bytes=Uint8Array.from(atob(item.base64),c=>c.charCodeAt(0));
   if(!bytes.length||bytes.length>196608)throw new Error('单段录音超出大小上限。');
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(hash!==item.sha256)throw new Error(effectLabels[id]+'音效校验值不符。');
   const data=await decoder.decodeAudioData(bytes.buffer);
   if(data.duration<.03||data.duration>3||data.numberOfChannels>2)throw new Error(effectLabels[id]+'音效时长或声道有误。');
   checked[id]={mime:item.mime,base64:item.base64,sha256:hash};
  }
 }finally{await decoder.close().catch(()=>{})}
 return {format:'wortheft-effects',schema_version:1,source:raw.source.trim(),license:raw.license.trim(),effects:checked};
}
function effectPackSettings(){
 logOperation('settings.open','effects');
 const dlg=overlay('反馈音效包','<p class="tiny">可为答对、答错、提示、跳过词条和开始导入自有音效。</p>'+
  '<p class="effect-pack-summary"></p><label>选择音效包 JSON<input class="effect-pack-input" type="file" accept="application/json,.json"></label>'+
  '<div class="actions"><button class="primary effect-pack-save">校验并导入</button><button class="effect-pack-reset">恢复内置音效</button></div>'+
  '<div class="actions effect-pack-previews"></div>');
 const field=id=>dlg.querySelector('.effect-pack-'+id),status=dlg.querySelector('.message');
 function draw(){
  const active=currentEffectPack();
  field('summary').textContent=active?'当前来源 '+active.source+' · '+active.license:'当前使用内置音效。';
  field('reset').disabled=!active;
  field('previews').innerHTML=Object.entries(effectLabels).map(([id,title])=>'<button data-effect-preview="'+id+'">试听'+title+'</button>').join('');
 }
 field('previews').onclick=event=>{const target=event.target.closest('[data-effect-preview]');if(target)playFeedbackSound(target.dataset.effectPreview)};
 field('reset').onclick=()=>{localStorage.removeItem(effectPackKey);customEffectPlayer?.pause();draw();status.textContent='已恢复内置音效。'};
 field('save').onclick=async()=>{
  const file=field('input').files[0];
  if(!file||file.size>1400000){status.textContent='请选择小于 1.4 MB 的 JSON 音效包。';return}
  field('save').disabled=true;status.textContent='正在校验音效…';
  try{
   const safe=await validateEffectPack(JSON.parse(await file.text()));
   if(!dlg.open)return;
   localStorage.setItem(effectPackKey,JSON.stringify(safe));
   logOperation('effects.import','success');draw();status.textContent='音效包已启用。';field('input').value='';
  }catch(error){
   logOperation('effects.import','failed');status.textContent=error instanceof SyntaxError?'JSON 格式无效。':error.message;
  }finally{field('save').disabled=false}
 };
 draw();
}
