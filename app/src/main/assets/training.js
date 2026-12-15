'use strict';
const trainingKey='wortheft.training.v1';
const trainingSkills={
 reading:{label:'辨义',mode:'text'},
 listening:{label:'听辨',mode:'listen'},
 recall:{label:'中文回忆',mode:'reverse'},
 spelling:{label:'拼写',mode:'spell'},
 context:{label:'语境补全',mode:'completion'}
};
const skillByExercise={
 text:'reading',picture:'reading',pictureMeaning:'reading',sentence:'context',sentencePicture:'context',
 listen:'listening',reverse:'recall',spell:'spelling',chunkSpell:'spelling',
 completion:'context',completionChoice:'spelling'
};
const allDrills=['text','pictureMeaning','sentence','sentencePicture','reverse','listen','spell',
 'completion','completionChoice','chunkSpell'];
let training={daily:{},weak:{}};
try{
 const saved=JSON.parse(localStorage.getItem(trainingKey));
 if(saved?.daily&&saved.weak)training=saved;
}catch{}
function saveTraining(){
 try{localStorage.setItem(trainingKey,JSON.stringify(training))}
 catch{byId('notice').textContent='本机存储不可用，专项记录无法保存。'}
}
function questionAssisted(r){
 return Boolean(r.failedChoices?.length||r.hintUsed||r.excluded?.length||r.fill?.wrong||
  r.fill?.revealed?.some(Boolean)||r.fill?.context);
}
function recordSkill(r,i,correct){
 const mode=r.questionMode;
 const skill=skillByExercise[mode];
 if(!skill)return;
 const today=stamp(),day=training.daily[today]||={};
 const bucket=day[mode]||={};
 const clean=correct&&!questionAssisted(r);
 // Bit 1 is an independent success, bit 2 is a miss or help used on this date.
 const update=(bucket[i]||0)|(clean?1:2);
 const weak=training.weak[skill]||={};
 const old=weak[i];
 if(clean)delete weak[i];else weak[i]=today;
 if(update===bucket[i]&&weak[i]===old)return;
 bucket[i]=update;
 const limit=new Date();
 limit.setDate(limit.getDate()-91);
 const cutoff=stamp(limit);
 for(const date of Object.keys(training.daily))if(date<cutoff)delete training.daily[date];
 saveTraining();
}
function drillEligible(i,mode){
 if(!words[i]||state.marks[i]===2)return false;
 switch(mode){
  case 'picture':case 'pictureMeaning':return pictureIds.includes(i);
  case 'sentencePicture':return pictureIds.includes(i)&&Boolean(studyExample(i));
  case 'sentence':return Boolean(studyExample(i));
  case 'listen':case 'speedListen':return hasClip(i);
  case 'completion':case 'completionChoice':return Boolean(completionCard(i));
  case 'chunkSpell':return Boolean(spellingWord(i));
  default:return true;
 }
}
function weakIds(skill,day=null,scopeIds=pool()){
 let matches;
 if(day){
  const record=training.daily[day]||{};
  matches=[...new Set(Object.entries(record).flatMap(([mode,bucket])=>
   skillByExercise[mode]===skill?Object.keys(bucket).filter(id=>bucket[id]&2).map(Number):[]))];
 }else{
  const record=training.weak[skill]||{};
  matches=Object.keys(record).sort((a,b)=>record[b].localeCompare(record[a])).map(Number);
 }
 const scope=new Set(scopeIds);
 return matches.filter(i=>scope.has(i)&&state.marks[i]!==2);
}
function weakExercise(i,skill){
 const primary=trainingSkills[skill].mode;
 if(skill==='context'&&completionCard(i,true))return 'completion';
 if(drillEligible(i,primary))return primary;
 // A contextual gap requires an unambiguous target form; a context question
 // without a gap still tests the same skill.
 return skill==='context'&&drillEligible(i,'sentence')?'sentence':null;
}
function preferredWeakExercise(i){
 for(const skill of ['listening','spelling','context','recall','reading']){
  if(training.weak[skill]?.[i]){
   const mode=weakExercise(i,skill);
   if(mode)return mode;
  }
 }
 return null;
}
function startTargetPractice(wordsToPractice,mode='text',skill=null){
 const queue=wordsToPractice.filter(i=>skill?weakExercise(i,skill):drillEligible(i,mode));
 if(!queue.length)return;
 const selected=queue.slice(0,plan.goal);
 cue('start');
 state.round={queue:selected,pos:0,score:0,mode,practice:true,practiceSkill:skill,day:stamp(),choices:[],selected:null};
 save();view.classList.remove('home-screen');render();window.scrollTo(0,0);
}
function weakTrainingCard(day=null){
 const parts=Object.entries(trainingSkills).map(([skill,{label}])=>{
  const count=weakIds(skill,day).filter(i=>weakExercise(i,skill)).length;
  return '<button data-weak-skill="'+skill+'" '+(day?'data-weak-day="'+day+'" ':'')+
   (count?'':'disabled')+'><b>'+label+'</b><small>'+count+' 词</small></button>';
 }).join('');
 return row(day?'当日失误与提示':'薄弱词回练','<div class="gridtools">'+parts+'</div>');
}
function showTrainingReport(days){
 const start=new Date();
 start.setDate(start.getDate()-days+1);
 const first=stamp(start),last=stamp(),scope=new Set(pool());
 const totals=Object.fromEntries(Object.keys(trainingSkills).map(skill=>[skill,{clean:new Set(),assisted:new Set()}]));
 const calendarDays=new Set();
 for(const [date,record] of Object.entries(training.daily)){
  if(date<first||date>last)continue;
  for(const [mode,bucket] of Object.entries(record)){
   const counts=totals[skillByExercise[mode]];
   if(!counts)continue;
   for(const [id,bits] of Object.entries(bucket)){
    const i=Number(id);
    if(!scope.has(i))continue;
    calendarDays.add(date);
    if(bits&1)counts.clean.add(i);
    if(bits&2)counts.assisted.add(i);
   }
  }
 }
 overlay('近 '+days+' 天专项记录','<p>'+first+' ～ '+last+' · '+calendarDays.size+' 天有专项记录</p>'+
  '<table class="training-report"><thead><tr><th>专项</th><th>独立答对</th><th>答错或用提示</th></tr></thead><tbody>'+
  Object.entries(totals).map(([skill,counts])=>'<tr><th>'+trainingSkills[skill].label+'</th><td>'+counts.clean.size+'</td><td>'+
  counts.assisted.size+'</td></tr>').join('')+'</tbody></table><p class="tiny">同一专项内按词去重。回练成功的词可以同时出现在两栏。</p>');
}
function drillTile(mode){
 const eligible=pool().filter(i=>specialtyEligible(i,mode));
 const today=training.daily[stamp()]?.[mode]||{};
 const done=eligible.filter(i=>today[i]&1).length;
 return '<button '+(mode==='text'?'id="text"':'data-drill="'+mode+'"')+'><b>'+modes[mode]+
  '</b><small>今日独立完成 '+done+' / '+eligible.length+'</small></button>';
}
function specialtyEligible(i,mode){
 return drillEligible(i,mode)&&(!['text','chunkSpell','completionChoice'].includes(mode)||hasLearned(i));
}
