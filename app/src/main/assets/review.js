'use strict';
const reviewLabels={sameDay:'新词巩固',due:'到期复习',wrong:'错词复习',self:'记得 / 不记得',full:'全书复习'};
const reviewScope=()=>state.level;
const reviewKey=type=>reviewScope()+':'+type;
function fullProgress(){
 state.bookReview||={};
 return state.bookReview[reviewScope()]||={round:1,done:[]};
}
function dailyReviewPlan(today=stamp()){
 const cached=state.dailyReviewPlans?.[reviewScope()];
 if(cached?.day===today)return cached;
 const known=pool().filter(i=>state.marks[i]!==2&&hasLearned(i));
 const yesterday=new Date(today+'T12:00:00');yesterday.setDate(yesterday.getDate()-1);
 const day=stamp(yesterday),record=plan.records?.[day];
 const learned=new Set(record?(record.learned||[]):(plan.days[day]||[]));
 const recent=known.filter(i=>learned.has(i));
 const rolling=recent.length===0;
 const learnedToday=new Set(plan.records?.[today]?.learned||[]);
 const words=rolling?known.filter(i=>!learnedToday.has(i))
  .sort((a,b)=>(schedule[a]?.lastDailyReview||'').localeCompare(schedule[b]?.lastDailyReview||'')||a-b).slice(0,30):recent;
 return {day:today,words,done:[],rolling};
}
function finishDailyReview(r,i){
 const plan=state.dailyReviewPlans?.[r.reviewScope];
 if(plan?.day===r.day&&!plan.done.includes(i))plan.done.push(i);
 schedule[i]={...schedule[i],lastDailyReview:r.day};
 saveSchedule();
}
function reviewQueue(type,today=stamp()){
 if(type==='daily'){
  const {words,done}=dailyReviewPlan(today);
  const active=new Set(pool());
  return words.filter(i=>active.has(i)&&state.marks[i]!==2&&hasLearned(i)&&!done.includes(i));
 }
 const p=pool().filter(i=>state.marks[i]!==2);
 const due=dueIds(p,today);
 if(type==='sameDay')return [...p.filter(inLearning),...due.filter(i=>isSameDay(i,today))];
 if(type==='due')return due.filter(i=>!isSameDay(i,today))
    .sort((a,b)=>(schedule[a]?.due||'').localeCompare(schedule[b]?.due||'')||a-b);
 if(type==='wrong')return p.filter(i=>state.marks[i]===-1);
 if(type==='self'){
  const todayWords=p.filter(i=>daily().includes(i)&&hasLearned(i));
  return todayWords.length?todayWords:due.length?due:p.filter(hasLearned);
 }
 if(type==='full'&&p.length&&p.every(hasLearned)){
  const progress=fullProgress();
  const remaining=p.filter(i=>!progress.done.includes(i));
  return remaining.length?remaining:p;
 }
 return [];
}
function reviewPane(){
 const explanations={
  sameDay:'新词独立答对两次后进入到期复习。',
  due:'优先复习到期较早的词。',
  wrong:'重做最近一次仍答错的词。',
  self:'先回忆，再选记得或不记得。',
  full:'完成当前词书的新词后按顺序复习。'
 };
 return row('复习模式','<div class="gridtools review-modes">'+Object.entries(reviewLabels).map(([m,title])=>{
  const count=reviewQueue(m).length,saved=savedReview(m);
  const label=saved?'继续 · '+(saved.queue.length-saved.pos)+' 词待做':
    (m==='full'&&count?'第 '+fullProgress().round+' 轮 · ':'')+count+' 词';
  return '<button data-review-mode="'+m+'" '+(saved||count?'':'disabled')+'><b>'+title+'</b><small>'+label+'<br>'+explanations[m]+'</small></button>';
 }).join('')+'</div>');
}
function savedReview(type){
 const r=state.reviewRounds?.[reviewKey(type)];
 return r&&(!r.day||r.day===stamp()||!['daily','due','sameDay','self'].includes(type))?r:null;
}
function startReview(type,selected=null){
 const k=reviewKey(type);
 state.reviewRounds||={};
 let r=selected?null:savedReview(type);
 if(r){
  const didSkip=state.marks[r.queue[r.pos]]===2;
  r.queue=r.queue.slice(0,r.pos).concat(r.queue.slice(r.pos).filter(i=>state.marks[i]!==2));
  if(didSkip)clearQuestion(r);
 }
 if(!r||r.pos>=r.queue.length){
  let queue=selected||reviewQueue(type);
  if(!queue.length)return;
  if(type==='full'){
   const progress=fullProgress();
   if(queue.every(i=>progress.done.includes(i))){progress.round++;progress.done=[]}
  }else if(type==='self'){queue=shuffled(queue)}
  if(type==='daily'){
   (state.dailyReviewPlans||={})[reviewScope()]=dailyReviewPlan();
  }else queue=queue.slice(0,Math.max(plan.goal,selected?.length||0));
  r={queue,pos:0,score:0,mode:type==='self'?'self':'text',review:true,
    reviewType:type,reviewKey:k,reviewScope:reviewScope(),day:stamp(),specialty:type==='specialty',choices:[],selected:null};
 }
 delete state.reviewRounds[k];state.round=r;
 cue('start');save();view.classList.remove('home-screen');render();window.scrollTo(0,0);
}
function stopReview(r){
 if(!r?.reviewType)return;
 state.reviewRounds||={};
 if(r.pos<r.queue.length)state.reviewRounds[r.reviewKey]=r;
 else if(r.reviewType==='full'){
  const p=fullProgress();
  p.done=[...new Set(p.done.concat(r.queue.filter(i=>state.marks[i]>=1)))];
  const remaining=pool().filter(i=>state.marks[i]!==2&&!p.done.includes(i));
  if(!remaining.length){p.round++;p.done=[]}
 }
 if(r.reviewType==='daily'){tab='单词';panel=''}else{tab='训练';panel='复习'}
}
function bindReview(){
 bind('review-center',()=>showPanel('复习'));
 view.querySelectorAll('[data-review-mode]').forEach(b=>b.onclick=()=>startReview(b.dataset.reviewMode));
}
function selfCheckCard(r,i,advance,slash){
 const x=words[i],previous=r.pos?r.queue[r.pos-1]:null;
 function backToSelf(){r.selfWiki=false;save();render();window.scrollTo(0,0)}
 if(r.selfWiki){studyWiki(i,r,backToSelf,slash);return}
 view.innerHTML='<div class="study-top"><button id="back" aria-label="返回复习">‹</button>'+
  '<span class="counts">待自检 '+(r.queue.length-r.pos-1)+'</span>'+
  (previous===null?'':'<button id="previous-word" class="last">上一词 '+esc(words[previous].w)+'</button>')+'</div>'+
  '<div class="self-check-word"><h1 lang="de">'+esc(x.w.split(' — ')[0])+'</h1>'+
  '<p lang="de">'+esc(x.ipa||'')+'</p><button id="self-audio">发音</button></div>'+
  '<div class="wiki-footer self-check-actions"><button id="forget">不记得</button><button id="remember" class="primary">记得</button></div>';
 byId('back').onclick=leave;
 bindOptionalButton('previous-word',()=>studyWiki(previous,r,render,null));
 byId('self-audio').onclick=()=>playClip(i);
 byId('forget').onclick=()=>{
  if(r.selfMissPos!==r.pos){
   r.selfMissPos=r.pos;r.misses=(r.misses||0)+1;
   state.learned[i]=true;state.marks[i]=-1;rateWord(i,false);
  }
  r.selfWiki=true;save();render();
 };
 byId('remember').onclick=()=>{r.score++;recordCompletion(i,'reviewed',false);advance()};
 if(r.spokenPos!==r.pos){r.spokenPos=r.pos;save();if(hasClip(i))playClip(i)}
}
function startMeaningReview(){
 const queue=pool().filter(i=>state.marks[i]!==2&&hasLearned(i)).slice(0,plan.goal);
 if(!queue.length){byId('notice').textContent='完成第一个新词后，可来这里复习已学词。';return}
 startReview('specialty',queue);
}
