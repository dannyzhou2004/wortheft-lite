'use strict';
const baseCount=words.length;
if(bookMode==='telc')wordFrequencies.forEach(([level,frequency,form,frequencySource,ipa],i)=>{
 const word=words[i];word.l=level||'未分级';word.f=frequency;word.frequencyForm=form;word.frequencySource=frequencySource;word.ipa=ipa;
});
if(activeBookRows)wordDetails.splice(0,wordDetails.length,...activeBookRows.map(r=>({
 phrase:'',example:r[6],translation:r[7],source:r[8]||'分级词库 · 详见内容与许可'
})));
const importKey='wortheft.imports.v1';
let additions=[];
function appendEntries(items){
 for(const item of items){
   ids.push(words.length);
   words.push({w:item.word,m:item.meaning,l:item.level,lemma:item.lemma,forms:item.forms,plural:item.plural,f:item.frequency??null,frequencySource:'个人导入词库',s:item.source,b:'个人导入词库'});
   wordDetails.push({phrase:item.phrase,example:item.example,translation:item.translation,source:item.source});
 }
}
// Keep indices of older imported words fixed when a level gains built-in entries.
const previewSize=({A1:316,A2:315,B1:316,B2:315})[bookMode]??baseCount;
function insertEntries(items,at=words.length){
 const end=words.length;
 appendEntries(items);
 if(at<end){
  words.splice(at,0,...words.splice(end));
  wordDetails.splice(at,0,...wordDetails.splice(end));
 }
}
try{additions=JSON.parse(localStorage.getItem(importKey)||'[]');insertEntries(additions,previewSize)}catch{}
const entry=i=>wordDetails[i];
function examplesFor(i){
 const corpus=i<baseCount&&!goetheRows?wordExamplePairs[bookMode==='cefr'?1:0][i]:null;
 if(corpus)return corpus;
 const d=entry(i),word=words[i];
 const first=d.example?[[d.example,d.translation,d.source,'original']]:[];
 return first.concat((word.examples||[]).filter(pair=>pair.de!==d.example).map(pair=>[pair.de,pair.zh,d.source,'original']));
}
function exampleList(i,{source=true}={}){
 return examplesFor(i).map(([de,zh,origin,kind],at)=>{
  let credit='';
  if(source){
   if(Array.isArray(origin)){
    const links=origin.map((id,k)=>'<a href="https://tatoeba.org/en/sentences/show/'+Number(id)+'">'+(k?'中':'德')+'语 #'+Number(id)+'</a>');
    credit='Tatoeba · '+links.join(' / ')+' · CC BY 2.0 FR'+(kind==='translation'?' · 中文机译':'');
   }else credit=esc(origin);
  }
  return '<li class="word-example '+(kind==='exercise'?'word-form-practice':'')+'"><p lang="de">'+highlightExample(i,true,de)+'</p>'+
   (zh?'<p class="translation" lang="zh-CN">'+esc(zh)+'</p>':'')+
   '<button data-play-sentence="'+i+':'+at+'">播放例句</button><span class="speech-status" aria-live="polite"></span> '+
   (credit?'<small>'+credit+'</small>':'')+'</li>';
 }).join('');
}
function extraExamplesButton(i){
 const settings=WortheftOnline.settings();
 return settings.enabled&&settings.configured&&examplesFor(i).filter(row=>row[3]!=='exercise').length<3?
  '<button class="more-context-examples" data-example-word="'+i+'">用 AI 补充语境例句</button>':'';
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-example-word]');
 if(!button)return;
 const word=words[Number(button.dataset.exampleWord)];
 if(word)tokenLookup(word.lemma||headword(word.w),button,{supplement:true});
});
const effectKey='wortheft.effects.v1';
const autoSentenceKey='wortheft.sentenceAudio.v1';
let speechGeneration=0;
function stopSentence(){
 speechGeneration++;
 WortheftOnline.stopSpeech();
 stopOfflineSpeech();
 window.WortheftPacks?.stopAudio?.();
}
function autoSentence(){return localStorage.getItem(autoSentenceKey)!=='off'}
async function playSentence(i,text,status=null,fallback=false){
 stopSentence();
 const generation=speechGeneration;
 if(status)status.textContent=' 正在准备朗读…';
 try{
  if(text===entry(i).example&&WortheftPacks.audioFor(words[i],'example')){
   await WortheftPacks.playAudio(words[i],'example');
  }else{
   const result=await readGermanSpeech(text,{forceOffline:true});
   logOperation('audio.play',result.packed?'bundle':'offline');
   if(status&&generation===speechGeneration)status.textContent=speechPlaybackLabel(result);
   return;
  }
  if(status&&generation===speechGeneration)status.textContent='';
 }catch(error){
  if(generation!==speechGeneration)return;
  logOperation('audio.error',studySpeechClip(text)?'bundle':'offline');
  if(status)status.textContent=' '+error.message;
  if(fallback&&hasClip(i))playClip(i);
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-play-sentence]');
 if(!button)return;
 const [i,at]=button.dataset.playSentence.split(':').map(Number);
 const row=examplesFor(i)[at];
 if(row)playSentence(i,row[0],button.nextElementSibling);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSentence()});
function cuesEnabled(){return localStorage.getItem(effectKey)!=='off'}
function cue(name){if(cuesEnabled())playFeedbackSound(name)}
const learningHead=i=>words[i].w.split(' — ')[0];
function playClip(i,kind='word'){
 if(!hasClip(i)&&window.WortheftOfflineSpeech&&kind==='word'){offlineSpeechLicense(()=>playClip(i));return}
 if(kind==='example'){const text=entry(i)?.example;if(text)playSentence(i,text);return}
 stopSentence();
 if(WortheftPacks.audioFor(words[i],kind)){
  WortheftPacks.playAudio(words[i],kind).catch(()=>byId('notice').textContent='未能播放导入录音。');return;
 }
 const generation=speechGeneration;
 readGermanSpeech(learningHead(i),{forceOffline:true}).then(result=>logOperation('audio.play',result.packed?'bundle':'offline'))
 .catch(error=>{
  if(generation!==speechGeneration)return;
  logOperation('audio.error',studySpeechClip(learningHead(i))?'bundle':'offline');
  const status=document.querySelector('dialog[open] .message')||byId('notice');
  if(status)status.textContent=error.message;
 });
}
function studySettings(){
 const dlg=overlay('学习设置','<label><input type="checkbox" class="effects"> 选项提示音</label><label><input type="checkbox" class="auto-sentence"> 自动朗读新词例句</label><p><button class="audio-check">试听首个单词</button></p>');
 const toggle=dlg.querySelector('.effects');toggle.checked=cuesEnabled();
 dlg.querySelector('.audio-check').onclick=()=>playClip(0);
 toggle.onchange=()=>localStorage.setItem(effectKey,toggle.checked?'on':'off');
 const sentenceToggle=dlg.querySelector('.auto-sentence');sentenceToggle.checked=autoSentence();
 sentenceToggle.onchange=()=>localStorage.setItem(autoSentenceKey,sentenceToggle.checked?'on':'off');
}
function detailContent(i){
 const w=words[i],d=entry(i);
 const [pic,label]=cardImage(i);
 return wordBadge(i)+'<p><button data-add-to-wordbook="'+i+'">加入自建词本</button></p>'+
  (pic&&!wordSenses(i).some(sense=>sense.useCardImage)?'<img class="detail-picture" src="'+pic+'" alt="'+esc(label)+'">':'')+
  senseSection(i)+
  (w.forms?.length?'<details><summary>变位</summary>'+w.forms.map(v=>'<p>'+esc(v.label)+'　'+inlineLookup(v.value)+'</p>').join('')+'</details>':'')+
  '<h3>词组搭配</h3><p lang="de">'+inlineLookup(d.phrase)+'</p>'+
  (examplesFor(i).length?'<h3>例句</h3><ol class="word-examples">'+exampleList(i)+'</ol>':'')+extraExamplesButton(i)+
  '<details><summary>查看出处</summary><small>词条：'+esc(w.s)+'<br>搭配：'+(w.packId?esc(d.source):d.phrase?'自编学习搭配':'未收录')+'<br>例句：'+esc(d.source)+(w.license?'<br>词条许可：'+esc(w.license):'')+(w.f!=null?'<br>频率：'+esc(w.frequencySource)+(w.frequencyForm?' · 原统计词形 '+esc(w.frequencyForm):''):'')+'</small></details>';
}
function closeOverlay(){
 const dlg=[...document.querySelectorAll('dialog[open]')].pop();if(!dlg)return false;
 if(dlg.querySelector('[data-play-sentence],[data-sense-speech],[data-dictionary-speech],.ai-word-audio,.lookup-audio,.listen'))stopSentence();
 dlg.close();dlg.remove();return true;
}
function trackDialogViewport(dlg,place){
 const viewport=window.visualViewport;
 function resize(){
  if(dlg.open)place(viewport?.offsetTop??0,viewport?.height??innerHeight);
 }
 window.addEventListener('resize',resize);
 viewport?.addEventListener('resize',resize);
 viewport?.addEventListener('scroll',resize);
 dlg.addEventListener('close',()=>{
  window.removeEventListener('resize',resize);
  viewport?.removeEventListener('resize',resize);
  viewport?.removeEventListener('scroll',resize);
 },{once:true});
 queueMicrotask(resize);
}
function overlay(title,markup){
 const dlg=document.createElement('dialog');dlg.className='word-sheet';
 dlg.setAttribute('aria-label',title);
 dlg.innerHTML='<header><b>'+esc(title)+'</b><button aria-label="关闭">关闭</button></header><article>'+markup+'</article><p class="message" role="status"></p>';
 document.body.append(dlg);dlg.querySelector('header button').onclick=closeOverlay;
 dlg.addEventListener('close',()=>dlg.remove());dlg.showModal();
 trackDialogViewport(dlg,(top,height)=>{
  const maxHeight=height*.85,margin=Math.min(12,height*.04);
  if(dlg.classList.contains('dictionary-sheet')){
   dlg.style.top=(top+margin)+'px';
   dlg.style.height=dlg.style.maxHeight=(height-2*margin)+'px';
   return;
  }
  dlg.style.maxHeight=maxHeight+'px';
  const offset=Math.max(margin,(height-dlg.offsetHeight)/2);
  dlg.style.top=(top+offset)+'px';
  dlg.style.maxHeight=Math.min(maxHeight,height-offset-margin)+'px';
 });
 return dlg;
}
function openWord(i){
 const w=words[i],d=entry(i);if(!w||!d)return;
 const dlg=overlay('词条详情','<h2 lang="de">'+inlineLookup(w.w)+'</h2>'+
   (hasClip(i)?'<button class="listen">播放发音</button>':'')+
   (WortheftPacks.audioFor(w,'example')?'<button class="listen-example">播放例句</button>':'')+detailContent(i));
 const b=dlg.querySelector('.listen');if(b)b.onclick=()=>playClip(i);
 const ex=dlg.querySelector('.listen-example');if(ex)ex.onclick=()=>playClip(i,'example');
 playClip(i);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-word]');if(b)openWord(Number(b.dataset.word))});
const sample={version:1,words:[{word:'die Bildunterschrift',meaning:'图片说明',level:'B2',frequency:0,phrase:'eine Bildunterschrift verfassen',example:'Unter dem Foto fehlt noch die Bildunterschrift.',translation:'这张照片下面还缺少图片说明。',source:'自编词卡'}]};
