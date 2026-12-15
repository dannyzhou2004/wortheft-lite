'use strict';
const listenSpeeds=[0.75,1,1.25,1.5];
const listenSettingsKey='wortheft.speedListen.v1';
async function listenWord(i,speed){
 if(WortheftPacks.audioFor(words[i]))return WortheftPacks.playAudio(words[i],'word',{waitForAudio:true,speed});
 await readGermanSpeech(learningHead(i),{waitForAudio:true,speed,forceOffline:true});
 return true;
}
function listenSettings(){
 try{
  const saved=JSON.parse(localStorage.getItem(listenSettingsKey));
  if(listenSpeeds.includes(saved?.speed))return saved;
 }catch{}
 return {speed:1,examples:false,loop:false};
}
async function playListenCard(r,i,{speed,examples}){
 const generation=speechGeneration;
 const current=()=>state.round===r&&generation===speechGeneration&&!document.hidden;
 const status=byId('listen-status');
 let failure='';
 try{
  if(!await listenWord(i,speed))throw new Error('词头录音未能播完，请重试。');
 }catch(error){
  if(!current())return;
  stopSentence();
  r.listenPaused=true;r.listenFailed=true;r.listenNotice=error.message;
  save();render();return;
 }
 if(!current())return;
 const example=entry(i).example;
 if(examples&&example){
  status.textContent='正在准备例句朗读…';
  try{
   const options={waitForAudio:true,speed};
   if(WortheftPacks.audioFor(words[i],'example'))await WortheftPacks.playAudio(words[i],'example',options);
   else await readGermanSpeech(example,{...options,forceOffline:true});
  }catch{failure='本词的例句录音不可用，继续速听。'}
 }
 if(!current())return;
 status.textContent=failure;
 await new Promise(resolve=>setTimeout(resolve,750));
 if(current())nextListenWord(r);
}
function nextListenWord(r){
 r.lastListened=r.queue[r.pos++];
 r.listenFailed=false;r.listenNotice='';
 if(r.pos===r.queue.length&&listenSettings().loop)r.pos=0;
 save();render();
}
function speedListen(r){
 if(r.pos>=r.queue.length){
  view.innerHTML='<div class="summary"><h1>单词速听完成</h1><p>本轮共 '+r.queue.length+
   ' 词。</p><button id="done" class="primary">我知道了</button></div>';
  byId('done').onclick=leave;return;
 }
 const i=r.queue[r.pos],w=words[i],opts=listenSettings(),example=opts.examples?entry(i).example:'';
 view.innerHTML='<div class="study-top"><button id="back" aria-label="返回词册">‹</button>'+
  '<span class="counts">待过 '+(r.queue.length-r.pos)+'</span>'+
  (r.lastListened!=null?'<button id="previous-word" class="last">上一词</button>':'')+'</div>'+
  '<section class="study-body speed-listen-body"><div class="speed-listen-options"><label><input id="listen-examples" type="checkbox" '+
  (opts.examples?'checked':'')+'> 朗读例句</label><label><input id="listen-loop" type="checkbox" '+
  (opts.loop?'checked':'')+'> 循环播放</label>'+
  '<select id="listen-speed" aria-label="倍速">'+listenSpeeds.map(speed=>
   '<option value="'+speed+'" '+(speed===opts.speed?'selected':'')+'>'+speed+'× 倍速</option>').join('')+
  '</select></div><div class="speed-listen-card"><h2 lang="de">'+esc(w.w.split(' — ')[0])+
  '</h2><p lang="de">'+esc([headGrammar(i),w.ipa].filter(Boolean).join(' · '))+'</p><p>'+esc(w.m)+'</p>'+
  (example?'<p lang="de">'+esc(example)+'</p>':'')+'<p id="listen-status" role="status">'+esc(r.listenNotice||'')+
  '</p></div></section><div class="study-footer"><button id="listen-toggle" class="primary">'+
  (r.listenPaused?'继续播放':'暂停')+'</button>'+
  (r.listenFailed?'<button id="listen-skip">跳过</button>':'')+'</div>';
 byId('back').onclick=leave;
 for(const [id,key] of [['listen-examples','examples'],['listen-loop','loop'],['listen-speed','speed']]){
  byId(id).onchange=e=>{
   opts[key]=key==='speed'?Number(e.target.value):e.target.checked;
   localStorage.setItem(listenSettingsKey,JSON.stringify(opts));
   if(key!=='loop')render();
  };
 }
 byId('listen-toggle').onclick=()=>{r.listenPaused=!r.listenPaused;r.listenNotice='';save();render()};
 bindOptionalButton('listen-skip',()=>{r.listenPaused=false;nextListenWord(r)});
 bindOptionalButton('previous-word',()=>{
  stopSentence();r.listenPaused=true;save();studyWiki(r.lastListened,r,render,null);
 });
 if(!r.listenPaused&&!document.hidden)playListenCard(r,i,opts);
}
document.addEventListener('visibilitychange',()=>{
 const r=state.round;
 if(document.hidden&&r?.mode==='speedListen'){
  r.listenPaused=true;save();
 }else if(!document.hidden&&r?.mode==='speedListen'&&!closeStudyWiki)render();
});
