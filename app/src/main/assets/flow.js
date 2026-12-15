'use strict';
const intervalDays=[0,1,3,7,14,30,60];
const progressKey='wortheft.schedule.v1';
let schedule={};
try{schedule=JSON.parse(localStorage.getItem(progressKey)||'{}')||{}}catch{}
const consolidationPasses=2;
const studyBatchSize=30;
function inLearning(i){return state.marks[i]!==2&&Boolean(schedule[i]?.learning)}
function hasLearned(i){return !inLearning(i)&&(state.marks[i]===1||state.learned[i]===true)}
function needsNew(i){return state.marks[i]!==2&&!inLearning(i)&&!hasLearned(i)}
function prepareRoundProgress(r){
 r.reviewFinished ||= [];
 if(r.newIds&&r.reviewIds&&r.finished)return;
 const ids=[...new Set(r.queue.slice(r.pos))];
 r.newIds=r.practice?[]:ids.filter(needsNew);
 r.reviewIds=ids.filter(i=>r.practice||!needsNew(i));
 r.finished=r.selected===r.queue[r.pos]&&r.selected!==null?[r.selected]:[];
}
function completeStudyWord(r,i,slashed=false){
 if(r.practice&&!slashed){
  if(!r.reviewFinished.includes(i))r.reviewFinished.push(i);
  return;
 }
 const firstNew=r.newIds.includes(i)&&!r.finished.includes(i);
 const cutDuringLearning=slashed&&Boolean(schedule[i]?.learning);
 if(!slashed&&r.batch&&firstNew&&!inLearning(i))return;
 if(slashed&&schedule[i]?.learning){resetSchedule(i)}
 if(!slashed&&(inLearning(i)||(firstNew&&r.mode==='plan'))){
  completeAcquisition(r,i,firstNew);
  return;
 }
 if(firstNew){
  r.finished.push(i);
 }else if(!slashed&&(r.failedChoices?.length||(r.reviewType==='daily'&&questionAssisted(r))||
  (r.mode==='plan'&&r.planStyle!=='standard'&&r.planStyle&&questionAssisted(r)))&&
  (r.mode==='plan'||r.mode==='completionChoice'||r.reviewType)){
  if(r.queue.indexOf(i,r.pos+1)===-1)r.queue.push(i);
  if(schedule[i]){schedule[i].stage=0;schedule[i].due=stamp();saveSchedule()}
 }else if(!r.reviewFinished.includes(i)){
  r.reviewFinished.push(i);
  if(r.reviewType!=='self'&&schedule[i]?.sameDay){delete schedule[i].sameDay;saveSchedule()}
  if(r.reviewType==='daily')finishDailyReview(r,i);
 }
 if(slashed&&schedule[i]?.sameDay){delete schedule[i].sameDay;saveSchedule()}
 recordCompletion(i,slashed?'slashed':firstNew?'learned':'reviewed',true,slashed&&(firstNew||cutDuringLearning));
}
function completeAcquisition(r,i,firstNew){
 const initial=!inLearning(i);
 if(!initial&&r.mode!=='plan'&&r.reviewType!=='sameDay'){
  if(!r.reviewFinished.includes(i))r.reviewFinished.push(i);
  return;
 }
 if(initial){
  schedule[i]={learning:{passes:0,grouped:!!r.batch,recovery:!!r.batch&&questionAssisted(r)}};
  if(firstNew)r.finished.push(i);
  if(!r.batch)recordCompletion(i,'learned');
 }else{
  const task=schedule[i].learning;
  if(questionAssisted(r))task.passes=0;
  else if(task.recovery)delete task.recovery;
  else task.passes++;
  if(task.passes>=consolidationPasses){
   schedule[i]={};
   state.learned[i]=true;
   rateWord(i,true);
   if(!r.reviewFinished.includes(i))r.reviewFinished.push(i);
   recordCompletion(i,'learned');
   return;
  }
 }
 if(!r.reviewIds.includes(i))r.reviewIds.push(i);
 if(r.queue.indexOf(i,r.pos+1)===-1)r.queue.push(i);
 saveSchedule();
}
function rateAttempt(r,i,correct){
 logOperation('study.answer',correct?'correct':'wrong');
 recordSkill(r,i,correct);
 if(r.practice)return;
 if(inLearning(i)){
  if(!correct)resetConsolidation(r,i);
  return;
 }
 if(r.mode==='plan'&&r.newIds.includes(i)&&!r.finished.includes(i))return;
 if(correct||hasLearned(i))state.learned[i]=true;
 if(r.reviewType!=='self'||!correct)rateWord(i,correct);
}
function markAttempt(r,i,correct){
 if(r.practice||correct&&r.batch&&needsNew(i))return;
 state.marks[i]=correct?1:-1;
}
function finishFirstEncounter(r,i){
 if(!r.batch||r.selected!==i||!needsNew(i))return;
 state.marks[i]=1;
 completeAcquisition(r,i,true);
}
function resetConsolidation(r,i){
 if(inLearning(i)&&(r.mode==='plan'||r.reviewType==='sameDay')){
  schedule[i].learning.passes=0;
  saveSchedule();
 }
}
function roundProgress(r){
 const active=i=>state.marks[i]!==2;
 return {
  newCount:r.newIds.filter(i=>active(i)&&!r.finished.includes(i)&&(!r.batch||needsNew(i))).length,
  reviewCount:r.reviewIds.filter(i=>active(i)&&!r.reviewFinished.includes(i)&&(!r.batch||inLearning(i))).length
 };
}
function studyCountText(r){
 const c=roundProgress(r);
 if(r.practice)return '待练　'+c.reviewCount;
 return r.batch?'初识剩余 '+c.newCount+' · 巩固剩余 '+c.reviewCount:'本轮还需复习 '+c.reviewCount+' 词';
}
function studyCounts(r){return '<span class="counts">'+studyCountText(r)+'</span>'}
function pendingNewIds(p){
 const pending=prioritizedNew(p.filter(needsNew));
 return pending.filter(i=>state.marks[i]===-1).concat(pending.filter(i=>state.marks[i]!==-1));
}
function dueIds(p=pool(),today=stamp()){
 return p.filter(i=>state.marks[i]!==2&&hasLearned(i)&&(state.marks[i]===-1||
  !schedule[i]||schedule[i].sameDay||schedule[i].due<=today));
}
function isSameDay(i,today=stamp()){
 const item=schedule[i];
 return item?.sameDay===today||(item?.sameDay===true&&item.due>today);
}
function todayPlan(p=pool()){
 const today=stamp(),done=new Set(daily());
 const record=plan.records?.[today];
 const reviews=new Set(record?.reviewed||[]);
 const slashed=new Set(record?.slashed||[]);
 const newCompletions=daily().filter(i=>(!reviews.has(i)&&!slashed.has(i))||record?.learned?.includes(i)||record?.slashedNew?.includes(i)).length;
 const due=dueIds(p,today);
 const sameDay=[...p.filter(inLearning),...due.filter(i=>isSameDay(i,today))];
 const ordinary=due.filter(i=>!isSameDay(i,today)&&!done.has(i))
   .sort((a,b)=>(schedule[a]?.due||'').localeCompare(schedule[b]?.due||'')||a-b)
   .slice(0,plan.goal);
 const occupied=p.filter(i=>inLearning(i)&&!record?.learned?.includes(i)).length;
 const fresh=pendingNewIds(p).filter(i=>!done.has(i)).slice(0,Math.max(0,plan.goal-newCompletions-occupied));
 return {sameDay,ordinary,fresh};
}
function saveSchedule(){try{localStorage.setItem(progressKey,JSON.stringify(schedule))}catch{}}
function resetSchedule(i){delete schedule[i];saveSchedule()}

function rateWord(i,correct){
 if(correct&&schedule[i]?.due>stamp())return;
 const stage=correct?Math.min((schedule[i]?.stage||0)+1,intervalDays.length-1):0;
 const next=new Date();next.setDate(next.getDate()+intervalDays[stage]);
 schedule[i]={...schedule[i],stage,due:stamp(next)};saveSchedule();
}
const modes={
 text:'德语选义',picture:'看词选图',pictureMeaning:'看图选义',sentence:'例句选义',
 sentencePicture:'例句选图',reverse:'中文选词',listen:'听音选义',spell:'拼写',completion:'句子填写',completionChoice:'填空拼写',chunkSpell:'组合拼写',self:'记得 / 不记得'
};
const planStyles={
 standard:{label:'标准模式',summary:'按词条素材混合出题'},
 deep:{label:'深度模式',summary:'先辨义，巩固时增加听辨和拼写'},
 context:{label:'语境模式',summary:'先理解例句，随后练句子补全和回忆'}
};
function planStyle(){return Object.hasOwn(planStyles,plan.style)?plan.style:'standard'}
const resumableDrills=['completion','completionChoice','chunkSpell'];
function kind(r,i){
 if(r.practiceSkill)return weakExercise(i,r.practiceSkill)||r.mode;
 if(r.batch||schedule[i]?.learning?.grouped&&r.reviewType==='sameDay'){
  if(!inLearning(i)){
   if(r.planStyle==='deep')return 'text';
   if(pictureIds.includes(i)&&r.planStyle==='standard')return studyExample(i)?'sentencePicture':'picture';
   return studyExample(i)?'sentence':'text';
  }
  if(schedule[i].learning.passes===0)return hasClip(i)?'listen':pictureIds.includes(i)?'picture':'text';
  if(r.planStyle==='deep'&&spellingWord(i))return 'chunkSpell';
  return r.planStyle==='context'&&completionCard(i,true)?'completion':'reverse';
 }
 if(r.mode==='plan'&&r.planStyle==='deep'){
  if(inLearning(i))return schedule[i].learning.passes===0?(hasClip(i)?'listen':'text'):(spellingWord(i)?'chunkSpell':'reverse');
  if((r.newIds||[]).includes(i)&&r.queue.indexOf(i)===r.pos)return 'text';
  return preferredWeakExercise(i)||((schedule[i]?.stage||0)<2&&hasClip(i)?'listen':spellingWord(i)?'chunkSpell':'reverse');
 }
 if(r.mode==='plan'&&r.planStyle==='context'){
  if(inLearning(i))return schedule[i].learning.passes===0&&completionCard(i,true)?'completion':'reverse';
  if((r.newIds||[]).includes(i)&&r.queue.indexOf(i)===r.pos)return studyExample(i)?'sentence':'text';
  return completionCard(i,true)?'completion':studyExample(i)?'sentence':'text';
 }
 if(inLearning(i)&&(r.mode==='plan'||r.reviewType==='sameDay')){
  if(schedule[i].learning.passes===1)return 'reverse';
  return pictureIds.includes(i)?'picture':'text';
 }
 if(r.mode==='plan'){
  const illustrated=pictureIds.includes(i);
  if(r.queue.indexOf(i)<r.pos||!(r.newIds||[]).includes(i)){
   const familiar=(schedule[i]?.stage||0)>=2;
   return illustrated?(familiar?'pictureMeaning':'picture'):(familiar?'reverse':'text');
  }
  return studyExample(i)?(illustrated?'sentencePicture':'sentence'):'text';
 }
 if(r.reviewType&&r.reviewType!=='self'&&r.reviewType!=='specialty')return pictureIds.includes(i)?'picture':'text';
 return r.mode||(r.pictures?'picture':'text');
}
function exampleWordMatches(word,sentence,tokens){
 const terms=new Set(),phrases=[],separated=[];
 const head=headword(word.w).trim(),lemma=word.lemma||head;
 const dict=Object.hasOwn(lookupData,lemma)?lookupData[lemma]:null;
 const verb=Object.hasOwn(dictionaryVerbs,lemma)?dictionaryVerbs[lemma][0]:null;
 const wordsIn=text=>[...text.matchAll(germanToken)].map(match=>fold(match[0]));
 function add(text){
  if(!text)return;
  const parts=wordsIn(text);
  if(parts.length===1)terms.add(parts[0]);
  if(parts.length>1)phrases.push(parts);
 }
 add(head);
 add(lemma);
 if(/\([^()]+\)/u.test(head)){
  add(head.replace(/\([^()]+\)/gu,''));
  add(head.replace(/[()]/gu,''));
 }
 add(word.frequencyForm);
 for(const plural of (word.plural||dict?.pl||'').split(/[\/,;]/u))add(plural);
 if(Object.hasOwn(dictionaryNouns,lemma)){
  for(const [, ...forms] of dictionaryNouns[lemma])for(const form of forms){
   for(const option of form.split('/'))add(option);
  }
 }
 const forms=word.w.split(' — ').slice(1).concat((word.forms||[]).map(form=>form.value), (dict?.v||[]).map(([,value])=>value));
 if(verb){
  const finite=verbFiniteForms(lemma,verb);
  if(finite)forms.push(...finite.present,...finite.simplePast,verb[4],verb[6],verb[7]);
 }
 for(const form of forms.filter(Boolean)){
  for(const variant of form.split(/\s*[/;]\s*/u)){
   const clean=variant.replace(/^(?:hat|ist|hatte|war)\s+(?=\S)/iu,'').replace(/\s+sich$/iu,'');
   const parts=wordsIn(clean),prefix=parts.at(-1),root=fold(lemma);
   if(parts.length===2&&root.startsWith(prefix)&&root.length>prefix.length+2){
    separated.push(parts);
    add(prefix+parts[0]);
    add(prefix+'zu'+root.slice(prefix.length));
   }else add(clean);
  }
 }
 const lower=tokens.map(token=>fold(token[0]));
 const result=new Set();
 if(!verb&&(dict?.p==='v'||/^(?:v|verb|动词)$/iu.test(word.partOfSpeech||''))&&/^\p{L}{3,}en$/u.test(lemma)){
  const stem=fold(lemma).slice(0,-2);
  const extended=/[dt]$/u.test(stem);
  for(const ending of (extended?['e','est','et','ete','etest','eten','etet']:['e','st','t','te','test','ten','tet']))terms.add(stem+ending);
 }
 for(let i=0;i<lower.length;i++){
  if(terms.has(lower[i])||lower[i].includes('-')&&lower[i].split('-').includes(fold(lemma)))result.add(i);
  for(const phrase of phrases){
   if(phrase.every((part,k)=>lower[i+k]===part))phrase.forEach((_,k)=>result.add(i+k));
  }
  for(const [stem,prefix] of separated){
   if(stem!==lower[i])continue;
   const end=tokens.findIndex((token,j)=>j>i&&/[.!?;,:]/u.test(sentence.slice(tokens[j-1].index+tokens[j-1][0].length,token.index)));
   const j=lower.lastIndexOf(prefix,end===-1?lower.length-1:end-1);
   if(j>i){result.add(i);result.add(j)}
  }
 }
 if(!result.size&&/^[\p{L}]{3,}$/u.test(head)&&!verb){
  const base=fold(head);
  lower.forEach((value,i)=>{
   if(['s','es','e','en','n','er','em'].some(end=>value===base+end))result.add(i);
  });
 }
 return result;
}
function highlightExample(i,linked=false,example=entry(i).example){
 const tokens=[...example.matchAll(germanToken)],matches=exampleWordMatches(words[i],example,tokens);
 let cursor=0;
 return tokens.map(([part],k)=>{
  const start=tokens[k].index,before=esc(example.slice(cursor,start));
  cursor=start+part.length;
  return before+markedToken(part,matches.has(k),linked);
 }).join('')+esc(example.slice(cursor));
}
function appendStudyGroup(r,limit=studyBatchSize){
 r.batchRest=r.batchRest.filter(i=>needsNew(i)||inLearning(i));
 const group=r.batchRest.splice(0,limit);
 r.queue.push(...group);
 for(const i of group)if(inLearning(i)&&!r.reviewIds.includes(i))r.reviewIds.push(i);
}
function startMode(mode,count=null){
 const p=pool().filter(i=>state.marks[i]!==2);
 let queue;
 if(mode==='plan'){
  const saved=pausedPlan();
  if(saved){
   delete state.planRounds[state.level];
   const current=saved.queue[saved.pos];
   const eligible=new Set([...p.filter(needsNew),...p.filter(inLearning)]);
   const pending=saved.queue.slice(saved.pos).filter((i,offset)=>eligible.has(i)||
     (offset===0&&saved.selected===i&&state.marks[i]!==2));
   if(pending.length||saved.batchRest.length){
    saved.queue=saved.queue.slice(0,saved.pos).concat(pending);
    if(pending[0]!==current){clearQuestion(saved);saved.pausedScroll=0}
    saved.newIds=saved.newIds.filter(i=>needsNew(i)||inLearning(i)||saved.finished.includes(i));
    for(const i of pending)if(inLearning(i)&&!saved.reviewIds.includes(i))saved.reviewIds.push(i);
    const scroll=saved.pausedScroll||0;
    delete saved.pausedScroll;
    state.round=saved;save();render();
    requestAnimationFrame(()=>{if(state.round===saved)window.scrollTo(0,scroll)});
    return;
   }
  }
  const pending=p.filter(inLearning);
  const fresh=count===null?todayPlan(p).fresh:pendingNewIds(p).slice(0,count);
  const r={queue:[],pos:0,score:0,mode,day:stamp(),batch:true,batchRest:pending.concat(fresh),
    planStyle:planStyle(),newIds:pending.concat(fresh),reviewIds:[],finished:[],reviewFinished:[],choices:[],selected:null};
  appendStudyGroup(r,12);queue=r.queue;
  if(queue.length){cue('start');state.round=r;save();view.classList.remove('home-screen');render();window.scrollTo(0,0);return}
 }
 else if(mode==='due')queue=dueIds(p).slice(0,count??10);
 else if(mode==='self')queue=shuffled(p.filter(i=>state.marks[i])).slice(0,count??10);
 else if(resumableDrills.includes(mode)){
  const saved=state.completionRounds?.[state.level+':'+mode];
  if(saved&&saved.pos<saved.queue.length){state.round=saved;save();render();return}
  queue=shuffled(p).filter(i=>specialtyEligible(i,mode)).slice(0,count??10);
 }
 else if(mode==='speedListen')queue=p.filter(i=>hasLearned(i)&&hasClip(i));
 else queue=shuffled(p.filter(i=>drillEligible(i,mode))).slice(0,count??10);
 if(!queue.length){byId('notice').textContent=['chunkSpell','speedListen'].includes(mode)?'先完成词条的学习和巩固，就可以在这里练习。':'这个范围目前没有符合条件的词条。';return}
 if(mode!=='speedListen')cue('start');
 state.round={queue,pos:0,score:0,mode,day:stamp(),review:mode==='due'||mode==='self',pictures:false,choices:[],selected:null,repeated:[]};
 if(mode==='plan')state.round.planStyle=planStyle();
 if(mode==='due')state.round.mode='text';
 save();view.classList.remove('home-screen');render();window.scrollTo(0,0);
}
function pausedPlan(){
 const r=state.planRounds?.[state.level];
 return r?.batch&&(r.pos<r.queue.length||r.batchRest.length)?r:null;
}
function bindOptionalButton(id,action){
 const el=byId(id);if(el)el.onclick=action;
}
function studyWiki(i,r,advance,slash){
 const w=words[i],d=entry(i),pic=cardImage(i),forms=w.w.split(' — ');
 const lemma=w.lemma||headword(w.w),dictionary=Object.hasOwn(lookupData,lemma)?lookupData[lemma]:null;
 const plural=w.plural||dictionary?.pl;
 const history=slash===null;closeStudyWiki=advance;
 document.body.classList.add('study-wiki');
 view.innerHTML='<article class="wiki-study"><div class="wiki-head">'+
  (!history&&r.mode==='plan'?'<button id="pause-plan" class="subaction">返回首页</button>':'')+
  '<div class="spread"><h1 lang="de">'+inlineLookup(forms[0])+'</h1><button id="favorite-word" aria-label="收藏词条"></button></div>'+
  '<div class="wiki-pronunciation" lang="de">'+esc([headGrammar(i),w.ipa].filter(Boolean).join(' · '))+(hasClip(i)?'<button id="answer-audio" aria-label="播放德语发音">听单词</button>':'')+'</div>'+
  wordBadge(i)+
  '<div class="counts wiki-counts">'+studyCountText(r)+'</div>'+
  '<p class="tiny">'+(inLearning(i)?'待巩固 · 已独立答对 '+schedule[i].learning.passes+' / '+consolidationPasses:!history&&r.batch&&needsNew(i)?'继续后进入本组复习':isSameDay(i)?'今日待巩固':schedule[i]?.sameDay?'待复习':schedule[i]?.due?'下次复习 '+esc(schedule[i].due):'尚未安排复习')+'</p>'+
  '<button data-add-to-wordbook="'+i+'">加入自建词本</button></div>'+
  senseSection(i)+'<section>'+(plural?'<p>复数 <span lang="de">'+inlineLookup(plural)+'</span></p>':'')+
  (forms.length>1?'<p lang="de">'+inlineLookup(forms.slice(1).join(' · '))+'</p>':'')+
  (w.forms?.length?'<details><summary>变位</summary>'+w.forms.map(v=>'<p>'+esc(v.label)+'　'+inlineLookup(v.value)+'</p>').join('')+'</details>':'')+'</section>'+
  (d.phrase?'<section><h2>词组搭配</h2><p lang="de">'+inlineLookup(d.phrase)+'</p></section>':'')+
  (examplesFor(i).length?'<section><h2>例句</h2>'+
  (WortheftPacks.audioFor(w,'example')?'<button id="example-audio">播放第一条例句</button>':'')+
  '<ol class="word-examples">'+exampleList(i)+'</ol>'+extraExamplesButton(i)+'</section>':'')+
  '<section>'+(pic[0]&&!wordSenses(i).some(sense=>sense.useCardImage)?'<img class="detail-picture '+(Object.hasOwn(wordScenes,w.w)?'scene-detail':'')+'" src="'+pic[0]+'" alt="'+esc(pic[1])+'">':'')+
  '<details><summary>内容来源</summary><small>词条：'+esc(w.s)+'<br>例句：'+esc(d.source)+(w.license?'<br>词包声明：'+esc(w.license):'')+
  (w.frequencyForm&&w.f!=null?'<br>频率词形：'+esc(w.frequencyForm):'')+'</small></details></section></article>'+
  '<div class="wiki-footer">'+(history?'':'<button id="wiki-slash">跳过</button>')+
  '<button id="next">'+((history||r.selfWiki||r.showMissWiki||r.fill?.showWrong||r.batch&&needsNew(i))?'下一题':r.pos+1===r.queue.length&&!r.batchRest?.length?'查看结果':'下一题')+'</button></div>';
 const favorite=byId('favorite-word');
 function draw(){
  const starred=!!state.stars?.[i];favorite.textContent=starred?'★':'☆';favorite.setAttribute('aria-pressed',String(starred));
 }
 favorite.onclick=()=>{state.stars||={};if(state.stars[i])delete state.stars[i];else state.stars[i]=true;save();draw()};
 draw();
 bindOptionalButton('example-audio',()=>playClip(i,'example'));bindOptionalButton('answer-audio',()=>playClip(i));bindOptionalButton('wiki-slash',slash);byId('next').onclick=advance;
 bindOptionalButton('pause-plan',leave);
 if(!hasClip(i)){window.scrollTo(0,0);return}
 if(history)playClip(i);
 else if(r.wikiSpokenPos!==r.pos){
  r.wikiSpokenPos=r.pos;save();
  playClip(i);
 }
 window.scrollTo(0,0);
}
function confirmSlash(i,action){
 const dlg=overlay('确定跳过该单词？','<p lang="de">'+esc(words[i].w)+'</p><p>跳过词条后将从学习与复习中移除，可在「我的 → 已跳过词条」恢复。</p><div class="actions"><button class="keep-word">取消</button><button class="slash-word">跳过</button></div>');
 dlg.querySelector('.keep-word').onclick=closeOverlay;dlg.querySelector('.slash-word').onclick=()=>{closeOverlay();action()};
}
function drillButtons(){
 return allDrills.map(drillTile).join('');
}
