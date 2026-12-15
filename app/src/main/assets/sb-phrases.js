'use strict';
const sbKinds={fvg:'功能动词结构',verb:'普通动宾搭配',prep:'介词及支配搭配',idiom:'习语与固定表达',other:'其他搭配与句型'};
const sbLevels=['C1','B2','B1'];
const sbProgressKey='wortheft.sbPhrases.known.v1';
const sbPhrasesById=new Map(sbPhrases.map(row=>[row[0],row]));
let sbKnown;
try{sbKnown=new Set(JSON.parse(localStorage.getItem(sbProgressKey)||'[]').filter(id=>sbPhrasesById.has(id)))}catch{sbKnown=new Set()}
function saveSbKnown(id,known){
 if(known)sbKnown.add(id);else sbKnown.delete(id);
 localStorage.setItem(sbProgressKey,JSON.stringify([...sbKnown]));
}
function sbPronounceButton(id){
 return '<button class="sb-read" data-sb-speech="'+id+'">朗读</button><span class="speech-status" role="status"></span>';
}
function sbPhraseCard(row,{showMeaning=true,showProgress=false}={}){
 const [id,de,zh,level,refs,kind,note]=row;
 return '<article class="sb-phrase-card"><div class="sb-phrase-meta"><strong>'+level+'</strong> <span>'+sbKinds[kind]+'</span></div>'+
  '<div class="sb-phrase-title"><h3 lang="de">'+inlineLookup(de)+'</h3>'+sbPronounceButton(id)+'</div>'+
  (showMeaning?'<p class="sb-translation">'+esc(zh)+'</p>'+(note?'<p class="sb-grammar-note">'+esc(note)+'</p>':''):'')+
  (showMeaning||showProgress?'<footer class="sb-phrase-footer">'+
   (showMeaning?'<small>'+(refs.length?refs.map(esc).join('、'):'Wortheft 自编搭配')+'</small>':'')+
   (showProgress?'<button class="sb-known" data-sb-known="'+id+'" aria-pressed="'+sbKnown.has(id)+'">'+(sbKnown.has(id)?'已记住':'标为已记住')+'</button>':'')+'</footer>':'')+
  '</article>';
}
function showSbPhrases(initialKind=''){
 const dlg=overlay('德语短语与搭配',
  '<div class="sb-filters"><label class="sb-search-label">搜索词组<input type="search" class="sb-query" maxlength="100" placeholder="德语或中文"></label>'+
  '<label>学习级别<select class="sb-level"><option value="">全部级别</option>'+
   sbLevels.map(level=>'<option>'+level+'</option>').join('')+'</select></label>'+
  '<label>结构<select class="sb-kind"><option value="">所有搭配</option>'+
   Object.entries(sbKinds).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('')+'</select></label>'+
  '<label>篇目<select class="sb-topic"><option value="">全部篇目</option>'+sbPhraseTopics.map(([key,title])=>
   '<option value="'+key+'">'+key+' · '+esc(title)+'</option>').join('')+'</select></label></div>'+
  '<div class="sb-toolbar"><p class="sb-count" role="status"></p><span>级别按学习难度估计</span>'+
  '<div class="actions"><button class="primary sb-start">开始默想练习</button><button class="sb-speech-settings">发音设置</button></div></div>'+
  '<div class="sb-phrase-results"></div><button class="sb-more">加载更多词组</button>');
 dlg.classList.add('sb-sheet');
 const field=id=>dlg.querySelector('.sb-'+id);
 const results=field('phrase-results'),start=field('start'),more=field('more');
 field('kind').value=initialKind;
 let limit=30,matching=[];
 function renderPhrases(){
  const level=field('level').value,kind=field('kind').value,topic=field('topic').value,query=fold(field('query').value.trim());
  matching=sbPhrases.filter(([,de,zh,lvl,refs,group,note])=>(!level||level===lvl)&&(!kind||kind===group)&&
   (!topic||refs.some(ref=>ref.startsWith(topic+'-')))&&(!query||fold([de,zh,note].join(' ')).includes(query)));
  matching.sort((a,b)=>sbLevels.indexOf(a[3])-sbLevels.indexOf(b[3]));
  field('count').textContent=matching.length+' 个词组 · 已记住 '+matching.filter(row=>sbKnown.has(row[0])).length+' 个';
  results.innerHTML=matching.slice(0,limit).map(row=>sbPhraseCard(row,{showProgress:true})).join('');
  start.disabled=matching.length===0;more.hidden=matching.length<=limit;
 }
 function change(){limit=30;stopSentence();renderPhrases()}
 for(const filter of ['level','kind','topic'])field(filter).onchange=change;
 field('query').oninput=change;
 more.onclick=()=>{limit+=30;renderPhrases()};
 dlg.querySelector('.sb-speech-settings').onclick=speechSettings;
 start.onclick=()=>{
  const remaining=matching.filter(row=>!sbKnown.has(row[0]));
  drillSbPhrases((remaining.length?remaining:matching).slice(0,15),renderPhrases);
 };
 results.onclick=event=>{
  const known=event.target.closest('[data-sb-known]');
  if(known){const id=known.dataset.sbKnown;saveSbKnown(id,!sbKnown.has(id));stopSentence();renderPhrases()}
 };
 renderPhrases();
}
function drillSbPhrases(queue,onProgress){
 const dlg=overlay('德语短语练习','<div class="sb-drill"></div>');
 dlg.classList.add('sb-sheet');
 const area=dlg.querySelector('.sb-drill');
 let at=0,passed=0,revealed=false;
 function render(){
  if(at>=queue.length){
   area.innerHTML='<p>本轮完成 '+queue.length+' 个词组，记住 '+passed+' 个。</p><button class="sb-drill-done">返回短语词库</button>';
   return;
  }
  area.innerHTML='<p class="tiny">'+(at+1)+' / '+queue.length+' · 先回想中文，再核对</p>'+
   sbPhraseCard(queue[at],{showMeaning:revealed})+
   (revealed?'<div class="actions"><button class="sb-again">还要再练</button><button class="primary sb-pass">已记住</button></div>':
    '<button class="primary sb-reveal">显示释义</button>');
 }
 area.onclick=event=>{
  if(event.target.closest('.sb-reveal')){revealed=true;render();return}
  if(event.target.closest('.sb-drill-done')){closeOverlay();return}
  const pass=event.target.closest('.sb-pass');
  if(!pass&&!event.target.closest('.sb-again'))return;
  saveSbKnown(queue[at][0],Boolean(pass));
  if(pass)passed++;
  at++;revealed=false;stopSentence();onProgress();render();
 };
 render();
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-sb-speech]');
 if(!button)return;
 const row=sbPhrasesById.get(button.dataset.sbSpeech);
 if(row)speakGermanSample(row[1],button.nextElementSibling,{forceOffline:true});
});
