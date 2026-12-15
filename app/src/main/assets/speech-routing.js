'use strict';
const speechModeKey='wortheft.generatedSpeech.v2';
const offlineTermsKey='wortheft.supertonic3.openrail.v1';
function selectedVoice(){return 'default'}
let offlineSpeechRequest=null,offlineSpeechSequence=0;
const normalizeSpeech=text=>text.trim().normalize('NFC').replace(/\s+/gu,' ');
const studySpeechIndex=new Map(studySpeechClips.map(([text,...info])=>[normalizeSpeech(text),info]));
const studySpeechClip=text=>studySpeechIndex.get(normalizeSpeech(text));
function generatedSpeechMode(){
 return localStorage.getItem(speechModeKey)==='ai'?'ai':'offline';
}
const offlineSpeechAllowed=()=>localStorage.getItem(offlineTermsKey)==='accepted';

window.wortheftOfflineReply=(id,ok,value)=>{
 const pending=offlineSpeechRequest;
 if(!pending||pending.id!==id)return;
 offlineSpeechRequest=null;
 clearTimeout(pending.timer);
 if(ok)pending.resolve(value);else pending.reject(new Error(String(value)));
};
function stopOfflineSpeech(){
 window.WortheftOfflineSpeech?.cancel();
 if(offlineSpeechRequest)window.wortheftOfflineReply(offlineSpeechRequest.id,false,'播放已取消。');
}
function offlineReadGerman(text,options){
 if(!offlineSpeechAllowed())return Promise.reject(new Error('首次使用请在「发音设置」中查看许可并启用离线朗读。'));
 if(!window.WortheftOfflineSpeech)return Promise.reject(new Error('内置朗读可在 Android 应用内使用。'));
 return requestOfflinePlayback(options,(id,wait,speed)=>window.WortheftOfflineSpeech.speak(id,text,wait,speed));
}
function requestOfflinePlayback(options,start){
 if(offlineSpeechRequest)stopOfflineSpeech();
 return new Promise((resolve,reject)=>{
  const id=String(++offlineSpeechSequence);
  const timer=setTimeout(()=>{
   window.wortheftOfflineReply(id,false,'离线合成超时，请重试。');
   window.WortheftOfflineSpeech.cancel();
  },options.waitForAudio?180000:65000);
  offlineSpeechRequest={id,timer,resolve,reject};
  try {start(id,options.waitForAudio===true,options.speed??1)}
  catch {window.wortheftOfflineReply(id,false,'无法启动内置离线朗读。')}
 });
}
function readGermanGenerated(raw,options={}){
 const text=normalizeSpeech(raw);
 if(!text||text.length>650||!/[\p{Script=Latin}]/u.test(text))return Promise.reject(new Error('请输入最多 650 字的德语文本。'));
 if(options.forceOffline||generatedSpeechMode()==='offline')return offlineReadGerman(text,options);
 const settings=WortheftOnline.settings();
 const enabled=Boolean(settings.ttsEnabled&&settings.ttsModel);
 return WortheftOnline.speak(text,{...options,cacheOnly:!enabled}).catch(error=>{
  throw enabled?error:new Error('没有 AI 语音缓存。请配置 AI 语音服务，或切换到内置离线朗读。');
 });
}
function readGermanSpeech(text,options={}){
 const clip=studySpeechClip(text);
 if(clip&&!options.live&&window.WortheftOfflineSpeech?.recorded){
  return requestOfflinePlayback(options,(id,wait,speed)=>window.WortheftOfflineSpeech.recorded(id,clip[0],clip[1],wait,speed));
 }
 return readGermanGenerated(text,options);
}
function speechPlaybackLabel(result){return result.offline?'正在播放离线朗读':result.cached?'正在播放已缓存的 AI 语音':'正在播放 AI 语音'}
function speechSections(text){
 const words=normalizeSpeech(text).split(' '),sections=[];let current='';
 for(const word of words){
  if(current&&current.length+word.length>599){sections.push(current);current=''}
  current+=(current?' ':'')+word;
 }
 if(current)sections.push(current);
 return sections;
}
async function speakGermanSample(text,status,options={}){
 if(text.trim()&&(!studySpeechClip(text)||options.live)&&
    (options.forceOffline||generatedSpeechMode()==='offline')&&!offlineSpeechAllowed()){
  offlineSpeechLicense(()=>speakGermanSample(text,status,options));
  return;
 }
 stopSentence();
 const generation=speechGeneration;
 status.textContent='正在准备朗读…';
 try{
  const sections=options.allowLong?speechSections(text):[text];
  for(const section of sections){
   if(generation!==speechGeneration)return;
   const args=sections.length>1?{...options,waitForAudio:true}:options;
   const result=await (options.live?readGermanGenerated(section,args):readGermanSpeech(section,args));
   logOperation('audio.play',result.packed?'bundle':result.offline?'offline':'ai');
   if(generation===speechGeneration)status.textContent=sections.length>1?'朗读中…':speechPlaybackLabel(result);
  }
  if(sections.length>1&&generation===speechGeneration)status.textContent='朗读完成。';
 }catch(error){
  if(generation!==speechGeneration)return;
  const source=!options.live&&studySpeechClip(text)?'bundle':options.forceOffline?'offline':generatedSpeechMode();
  logOperation('audio.error',source);
  status.textContent=error.message;
 }
}
function speechSettings(){
 logOperation('settings.open','voice');
 const bridge=window.WortheftOfflineSpeech;
 const dlg=overlay('发音设置','<section class="speech-option-card"><label>朗读来源<select class="speech-mode">'+
  '<option value="offline">本机离线朗读</option><option value="ai">联网 AI 语音</option></select></label>'+
  '<p class="speech-mode-hint"></p><p class="tiny">离线朗读使用 Supertonic 3。词书自带录音优先。</p>'+
  '<div class="actions"><button class="speech-license">Supertonic 模型许可</button><button class="speech-provider">配置 AI 语音</button></div></section>'+
  '<section class="speech-option-card">'+
  '<label>朗读任意德语短语或句子<textarea class="speech-sample" maxlength="650" rows="3" lang="de">'+
  'Heute nehme ich mir Zeit, um schwierige Redewendungen zu üben.</textarea></label>'+
  '<button class="primary speech-test">朗读上面的文本</button><p class="speech-test-status" role="status"></p></section>'+
  '');
 const mode=dlg.querySelector('.speech-mode'),license=dlg.querySelector('.speech-license'),status=dlg.querySelector('.speech-test-status');
 if(!bridge){
  mode.options[0].text='仅使用词包录音';
  license.hidden=true;
  dlg.querySelector('.tiny').textContent='本构建未附离线合成模型。';
 }
 const showLicense=()=>{license.textContent=offlineSpeechAllowed()?'查看Supertonic 模型许可':'查看许可并启用离线朗读'};
 const describe=()=>{dlg.querySelector('.speech-mode-hint').textContent=mode.value==='offline'?
  '在本机合成德语短语和整句，断网可用。':'使用你配置的语音服务，已缓存的音频可断网播放。'};
 mode.value=generatedSpeechMode();showLicense();describe();
 mode.onchange=()=>{localStorage.setItem(speechModeKey,mode.value);logOperation('settings.voice',mode.value);stopSentence();describe();status.textContent='朗读来源已保存。'};
 license.onclick=()=>offlineSpeechLicense(showLicense);
 dlg.querySelector('.speech-provider').onclick=()=>providerMenu();
 dlg.querySelector('.speech-test').onclick=()=>speakGermanSample(dlg.querySelector('.speech-sample').value,status,{live:true});
}
function offlineSpeechLicense(onAccept){
 const dlg=overlay('内置离线语音模型许可','<p>德语语音由 Supertone Supertonic 3 在本机合成。启用即同意其 OpenRAIL-M 许可及第 5 条和附件 A 的使用限制。</p>'+
  '<details><summary>查看完整许可</summary><pre class="speech-license-text">正在读取…</pre></details>'+
  '<p><button class="accept-speech-license" disabled>同意许可并启用</button></p>');
 const accept=dlg.querySelector('.accept-speech-license'),license=dlg.querySelector('.speech-license-text');
 const text=typeof supertonicLicenseText==='string'?supertonicLicenseText:'';
 license.textContent=text||'暂时无法读取本机许可。';
 accept.disabled=!text;
 accept.onclick=()=>{
  localStorage.setItem(offlineTermsKey,'accepted');
  closeOverlay();onAccept?.();
 };
}
