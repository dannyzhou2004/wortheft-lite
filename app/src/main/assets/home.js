'use strict';
// The study session stores answers in its own record. The plan counts unique cards per local day.
const planKey='wortheft.plan.v1';
let plan={goal:10,days:{},punches:{}};
try{const p=JSON.parse(localStorage.getItem(planKey));if(p&&p.days&&p.punches&&[5,10,20,30,50].includes(p.goal))plan=p}catch{}
function savePlan(){try{localStorage.setItem(planKey,JSON.stringify(plan))}catch{byId('notice').textContent='本机存储不可用，学习日历可能无法保存。'}}
function stamp(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function daily(){return plan.days[stamp()]||[]}
// Earlier versions logged attempts. Recount only the migration day's still-unfinished words.
if(plan.completionRules!==1){
 const today=stamp();
 if(plan.days[today])plan.days[today]=plan.days[today].filter(i=>state.marks[i]>=1||hasLearned(i));
 plan.completionRules=1;savePlan();
}
const completionLabels={learned:'新学',reviewed:'复习',slashed:'跳过词条'};
function recordCompletion(i,type,countsForPlan=true,slashedNew=false){
  const today=stamp(),seen=plan.days[today]||[];
  const record=((plan.records||={})[today]||={});
  const wordsDone=(record[type]||=[]);
  if(wordsDone.includes(i)&&(!countsForPlan||seen.includes(i)))return;
  if(!wordsDone.includes(i))wordsDone.push(i);
  if(slashedNew)(record.slashedNew||=[]).push(i);
  if(countsForPlan&&!seen.includes(i))plan.days[today]=seen.concat(i);
  savePlan();
};
function consecutiveDays(completed){
 const d=new Date();let n=0;
 if(!completed(stamp(d)))d.setDate(d.getDate()-1);
 while(completed(stamp(d))){n++;d.setDate(d.getDate()-1)}
 return n;
}
function streak(){return consecutiveDays(day=>plan.punches[day])}
function studyStreak(){return consecutiveDays(day=>plan.completedDays?.[day]||plan.punches[day])}
let tab='单词',panel='';
const tabs=['单词','训练','资料','我的'];
function ic(name,symbol){return esc(symbol)}
function row(title,inner){return '<section class="card"><h2>'+title+'</h2>'+inner+'</section>'}
function showPanel(name){panel=name;home();window.scrollTo(0,0)}
function goTab(name){window.scrollTo(0,0);logOperation('nav.tab',({单词:'words',训练:'training',资料:'materials',我的:'mine'})[name]);tab=name;panel='';home()}
function bind(id,fn){const el=byId(id);if(el)el.onclick=fn}
function startFromHome(review,picture,count=10){cue('start');panel='';start(review,picture,count);if(state.round)view.classList.remove('home-screen');else byId('notice').textContent='这个范围的词已全部跳过，可在“我的”中恢复。';window.scrollTo(0,0)}
function toolsCard(){
  const p=pool(),wrong=p.filter(i=>state.marks[i]===-1).length,pics=p.filter(i=>state.marks[i]!==2&&pictureIds.includes(i)).length;
  return row('单词训练','<div class="gridtools"><button id="picture" '+(pics?'':'disabled')+'><b>单词选图</b><small>'+pics+' 个可配图词条</small></button><button id="review" '+(wrong?'':'disabled')+'><b>错词复习</b><small>'+wrong+' 个待复习</small></button></div>')
}
function canPunch(){return daily().length>0&&!todayPlan().fresh.length&&!pool().some(inLearning)&&!reviewQueue('daily').length}
function recordPunch(){
 const today=stamp();
 if(!plan.punches[today]&&canPunch()){plan.punches[today]=true;savePlan()}
}
function showPlanSettlement(todayKnown){
 const today=stamp(),completed=plan.completedDays||={};
 if(!completed[today]){completed[today]=true;savePlan()}
 const punched=Boolean(plan.punches[today]);
 view.innerHTML='<section class="summary plan-settlement"><h1>今日计划已完成</h1><p>今日练习 '+new Set(daily()).size+' 词</p>'+
  '<p>已连续学习 '+studyStreak()+' 天</p>'+(punched?'<p role="status">今日已打卡</p>':'')+
  '<div class="actions"><button class="primary" id="round-calendar">'+(punched?'查看学习日历':'打卡')+'</button>'+
  '<button id="done">返回词册</button>'+(todayKnown.length?'<button id="round-self-check">自检今日单词</button>':'')+'</div></section>';
 byId('round-calendar').onclick=()=>{
  if(plan.punches[today]){leave();openDailyLog();return}
  recordPunch();render();
 };
 bindOptionalButton('round-self-check',()=>{leave();startReview('self',todayKnown)});
 byId('done').onclick=leave;
}
let logMonth=null,logDay=null;
function openDailyLog(){
 logDay=stamp();logMonth=null;showPanel('每日学习记录');
}
function drawCalendar(){
 const d=logMonth||new Date(),y=d.getFullYear(),m=d.getMonth(),off=(new Date(y,m,1).getDay()+6)%7,total=new Date(y,m+1,0).getDate();
 const today=stamp(),selected=logDay||today;
 const following=stamp(new Date(y,m+1,1))>today;
 let grid='一二三四五六日'.split('').map(v=>'<small>'+v+'</small>').join('')+'<span></span>'.repeat(off);
 for(let j=1;j<=total;j++){
  const date=stamp(new Date(y,m,j)),hit=plan.punches[date],hasRecord=plan.days[date]?.length||plan.records?.[date]||training.daily[date];
  grid+='<button data-record-day="'+date+'" aria-label="'+date+(hit?' 已打卡':hasRecord?' 有学习记录':'')+
    '" aria-pressed="'+(date===selected)+'" class="'+(hit?'hit':hasRecord?'logged':'')+'" '+(date>today?'disabled':'')+'>'+j+'</button>';
 }
 const punched=!!plan.punches[today],met=canPunch();
 return row('学习日历','<div class="spread calendar-month"><button data-record-month="-1" aria-label="上个月">‹</button><b>'+y+' 年 '+(m+1)+
  ' 月</b><button data-record-month="1" aria-label="下个月" '+(following?'disabled':'')+'>›</button></div><div class="calendar">'+grid+
  '</div><p class="instruction">连续打卡 '+streak()+' 天</p><button id="punch" class="learncta" '+(punched||!met?'disabled':'')+'>'+
  (punched?'今日已打卡':met?'去打卡':'完成计划后打卡')+'</button>')+dailyDetail(selected);
}
function dailyDetail(day){
 const log=plan.records?.[day]||{},categorized=new Set(Object.values(log).flat());
 const earlier=(plan.days[day]||[]).filter(i=>!categorized.has(i));
 const groups=Object.entries({...completionLabels,earlier:'历史记录'}).map(([type,title])=>{
  const group=(type==='earlier'?earlier:log[type]||[]).filter(i=>words[i]);
  return group.length?'<details><summary>'+title+' '+group.length+' 词</summary><ul>'+group.map(i=>
    '<li><button data-record-word="'+i+'" lang="de">'+esc(words[i].w.split(' — ')[0])+'</button> '+esc(words[i].m)+'</li>').join('')+'</ul></details>':'';
 }).join('');
 return row(day+(day===stamp()?' · 今天':''),'<p>'+(plan.punches[day]?'已打卡':'未打卡')+'</p>'+
  (groups||'<p class="tiny">'+(training.daily[day]?'当天暂无每日计划完成记录。':'当天暂无学习记录。')+'</p>'))+
  (training.daily[day]?weakTrainingCard(day):'');
}
const developerCredit='Wortheft Lite · 德语学习工作台';
function results(q){
 return dictionaryOptions(q);
}
function scopeCard(){
 return row('当前在学','<div class="filters">'+studyLevels.filter(v=>v==='全部'||v===state.level||ids.some(i=>levelsOf(i).includes(v))).map(v=>'<button data-level="'+v+'" aria-pressed="'+(v===state.level)+'">'+v+'</button>').join('')+'</div><p class="tiny">'+(goetheRows?'分级只供选题参考。各书独立记录进度。':bookMode==='cefr'?'分级仅用于选择练习范围。':'内置词卡为自编练习。导入内容以词包标注为准。')+'</p>')
}
function firstPlan(newCount,reviewCount){
 panel='今日计划预览';view.classList.remove('home-screen');view.classList.add('plan-preview');
 const estimate=Math.max(1,Math.ceil((newCount+reviewCount)*.4));
 view.innerHTML='<h1>今日计划</h1><div class="plan-preview-box"><p>新学</p><p><strong>'+newCount+'</strong> 词</p>'+
  (reviewCount?'<p>复习 '+reviewCount+' 词</p>':'')+'</div><p class="plan-minutes">◷ 预计用时 '+estimate+' 分钟</p>'+
  '<button class="primary" id="confirm-plan">开始背单词！</button>';
 byId('confirm-plan').onclick=()=>{
  plan.introSeen=true;savePlan();panel='';view.classList.remove('plan-preview');startMode('plan');
 };
 window.scrollTo(0,0);
}
function home(){
 view.classList.remove('plan-preview');view.classList.add('home-screen');
 const p=pool(),known=p.filter(hasLearned).length,done=daily().length;
 const available=p.filter(i=>state.marks[i]!==2);
 const {fresh}=todayPlan(available);
 const reviewDue=reviewQueue('daily').length,newDue=fresh.length,pending=available.filter(inLearning).length;
 const resume=pausedPlan();
 const met=!newDue&&!reviewDue&&!pending;
 const top=panel?'<button class="iconbtn" id="closepanel" aria-label="返回">‹</button><h2>'+panel+'</h2>':'<button class="streak" id="calendar">Lite  /  连续 '+streak()+' 天</button><button class="iconbtn" id="search" aria-label="搜索词库">查词</button><button class="iconbtn" id="log" aria-label="学习记录">记录</button>';
 let body='';
 if(panel==='搜索词库')body=row('德语词典','<form id="search-dictionary"><input type="search" class="searchbox" id="q" maxlength="650" placeholder="单词、词形、中文或德语句子" aria-label="输入德语或中文"><button type="submit">查词</button></form><div class="results" id="matches"></div>');
 else if(panel==='每日学习记录')body=drawCalendar();
 else if(panel==='已跳过词条'){const cut=ids.filter(i=>state.marks[i]===2);body=row('已跳过 '+cut.length+' 词',cut.length?cut.map(i=>'<div class="spread restore"><span lang="de">'+esc(words[i].w)+'</span><button data-restore="'+i+'">恢复学习</button></div>').join(''):'<p class="tiny">练习中点“跳过”跳过已经熟悉的词。这里可以恢复。</p>')}
 else if(panel==='词书模式')body=row('切换词书模式','<div class="gridtools book-switch">'+Object.entries(bookNames).map(([id,title])=>
  '<button data-book="'+id+'" aria-pressed="'+(bookMode===id)+'">'+title+'</button>').join('')+'</div><p>当前 '+bookTitle+'。各词书分别记录学习与复习进度。</p>');
 else if(panel==='复习')body=reviewPane();
 else if(panel==='学习计划'){
 const remaining=p.filter(needsNew).length,days=Math.ceil(remaining/plan.goal),date=new Date();
 date.setDate(date.getDate()+Math.max(0,days-1));
  body=scopeCard()+row('选择学习模式','<div class="gridtools plan-styles">'+Object.entries(planStyles).map(([id,style])=>
    '<button data-plan-style="'+id+'" aria-pressed="'+(planStyle()===id)+'"><b>'+style.label+'</b><small>'+style.summary+'</small></button>').join('')+
    '</div>'+(resume?'<p class="tiny">本轮续答保留原模式，新的选择从下轮开始。</p>':''))+
   row('每天背单词','<div class="filters">'+[5,10,20,30,50].map(n=>'<button data-goal="'+n+'" aria-pressed="'+(plan.goal===n)+'">'+n+' 词</button>').join('')+'</div><p class="tiny">'+(days?'余 '+remaining+' 个新词，按当前词数预计 '+days+' 个学习日，'+stamp(date)+' 完成。复习可能延长用时。':'当前词书的新词已学完。')+'</p>');
 }
 else if(tab==='训练')body=toolsCard()+row('复习','<button id="review-center">进入复习模式 ›</button>')+row('快速训练','<div class="gridtools"><button id="quick-self">单词自检</button><button data-drill="speedListen">单词速听</button></div>')+
  row('专项训练','<div class="gridtools">'+drillButtons()+'</div>')+weakTrainingCard()+
  row('训练记录','<div class="actions"><button data-training-report="7">近 7 天</button><button data-training-report="30">近 30 天</button></div>')+
  row('德语短语与搭配','<div class="sb-entry-grid"><button id="sb-fvg" class="sb-featured"><b>功能动词专项</b><small>固定名词＋动词结构</small></button><button id="sb-phrases"><b>德语短语词库</b><small>按级别与篇目学习</small></button></div>');
 else if(tab==='资料')body=resourcesPane();
 else if(tab==='我的')body=row('当前词书','<p>'+bookTitle+'</p><button id="switch-book">切换词书模式 ›</button>')+scopeCard()+row('词书管理','<button id="browse">全部词条</button><button id="favorites">收藏词条</button><button id="imports">导入词库</button><button id="model">联网补词 / API</button><button id="settings">设置 ›</button><button id="cutlist">已跳过词条 ›</button>')+drawCalendar()+'<p class="version-footer">Wortheft Lite · '+esc(wortheftVersion)+'</p>';
 else body='<section class="card plan-card"><div class="bookline"><span class="cover personal-book" aria-hidden="true">DE</span><div class="bookinfo"><div class="spread"><b>'+bookTitle+(goetheRows?'':' '+(state.level==='全部'?'':state.level))+'</b><button id="plan" class="subaction">调整计划</button></div><progress value="'+known+'" max="'+p.length+'"></progress><small>已掌握 '+known+' / '+p.length+' 词</small></div></div><hr><h2>'+(met?'今日计划已完成':'今日计划')+'</h2>'+
 (pending?'<p class="instruction">组内待巩固 '+pending+' 词</p>':'')+
 '<p class="instruction">今天练过 '+done+' 词 · 每天 '+plan.goal+' 词 · '+planStyles[resume?(resume.planStyle||'standard'):planStyle()].label+'</p>'+
 '<div class="plan-actions agenda"><button class="primary" id="learn" '+((resume||newDue||pending||available.some(needsNew))?'':'disabled')+'><span>'+(resume||pending?'继续学习':newDue?'开始学习':'加学新词')+'</span><b>'+newDue+' 个新词</b></button><button id="daily-review" '+(reviewDue||savedReview('daily')?'':'disabled')+'><span>'+(savedReview('daily')?'继续复习':'每日复习')+'</span><b>'+reviewDue+' 个待复习</b></button></div>'+(met?'<p class="instruction"><button class="subaction" id="todaypunch">去打卡 ›</button></p>':'')+
 '<div class="actions"><button id="daily-record">每日学习记录 ›</button><button id="wordbook-home">单词本 ›</button></div></section>'+reviewPane()+toolsCard()+
 '<p class="developer-credit">'+esc(developerCredit)+'</p>';
 view.innerHTML='<div class="head">'+top+'</div>'+body+'<nav aria-label="主导航">'+tabs.map((t,i)=>'<button data-tab="'+t+'" '+(tab===t?'aria-current="page"':'')+'><span class="navsymbol">'+ic(({单词:'words',训练:'training',资料:'materials',我的:'mine'})[t]+(tab===t?'Active':''),({单词:'▤',训练:'◈',资料:'▦',我的:'◎'})[t])+'</span>'+t+'</button>').join('')+'</nav>';
 view.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>goTab(b.dataset.tab));
 view.querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>{plan.goal=Number(b.dataset.goal);savePlan();home()});
 view.querySelectorAll('[data-plan-style]').forEach(b=>b.onclick=()=>{plan.style=b.dataset.planStyle;savePlan();home()});
 view.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{state.level=b.dataset.level;save();home()});
 bind('learn',()=>{
  if(pausedPlan())startMode('plan');
  else if(!newDue&&!pending)startMode('plan',25);
  else if(!plan.introSeen&&!Object.keys(plan.days).length)firstPlan(newDue,0);
  else startMode('plan');
 });
 bind('daily-review',()=>startReview('daily'));
 bindReview();
 bind('switch-book',()=>showPanel('词书模式'));
 view.querySelectorAll('[data-book]').forEach(b=>b.onclick=()=>{
  window.localStorage.setItem('wortheft-book',b.dataset.book);location.reload();
 });
 view.querySelectorAll('[data-drill]').forEach(b=>b.onclick=()=>startMode(b.dataset.drill));
 view.querySelectorAll('[data-weak-skill]').forEach(b=>b.onclick=()=>{
  const {weakSkill,weakDay}=b.dataset;
  startTargetPractice(weakIds(weakSkill,weakDay),trainingSkills[weakSkill].mode,weakSkill);
 });
 view.querySelectorAll('[data-training-report]').forEach(b=>b.onclick=()=>showTrainingReport(Number(b.dataset.trainingReport)));
 bind('sb-phrases',()=>showSbPhrases());
 bind('sb-fvg',()=>showSbPhrases('fvg'));
 bind('quick-self',()=>startReview('self'));
 bind('browse',()=>browseWords());bind('favorites',()=>browseWords(true));bind('imports',vocabPackMenu);bind('model',providerMenu);bind('settings',settingsMenu);
 bind('wordbook-home',()=>browseWords());
 bind('cutlist',()=>showPanel('已跳过词条'));
 view.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.restore);delete state.marks[i];delete state.learned[i];resetSchedule(i);save();home()});
 bind('text',()=>startMeaningReview());bind('picture',()=>startFromHome(false,true));bind('review',()=>{tab='训练';showPanel('复习')});
 bind('calendar',openDailyLog);bind('todaypunch',openDailyLog);bind('plan',()=>showPanel('学习计划'));
 bind('search',()=>{showPanel('搜索词库');byId('q').focus()});bind('log',openDailyLog);bind('daily-record',openDailyLog);bind('closepanel',()=>showPanel(''));
 view.querySelectorAll('[data-record-day]').forEach(b=>b.onclick=()=>{logDay=b.dataset.recordDay;home()});
 view.querySelectorAll('[data-record-month]').forEach(b=>b.onclick=()=>{
  const d=logMonth||new Date();logMonth=new Date(d.getFullYear(),d.getMonth()+Number(b.dataset.recordMonth),1);
  logDay=stamp().startsWith(stamp(logMonth).slice(0,7))?stamp():stamp(logMonth);home();
 });
 view.querySelectorAll('[data-record-word]').forEach(b=>b.onclick=()=>openWord(Number(b.dataset.recordWord)));
 bind('punch',()=>{recordPunch();home()});
 bindResources();
 if(byId('q')){
  byId('q').oninput=e=>byId('matches').innerHTML=results(e.target.value);
  byId('search-dictionary').onsubmit=e=>{
   e.preventDefault();
   const term=byId('q').value.trim();
   if(term)openDictionary(term);
  };
 }
}
const studyBack=window.wortheftBack;
window.wortheftBack=()=>{if(closeOverlay())return true;if(state.round)return studyBack();if(panel||tab!=='单词'){if(panel)showPanel('');else goTab('单词');return true}return false};
const creditSeenKey='wortheft.developerCredit.v1',bookSetupKey='wortheft.bookSetup.v1';
const releaseSeenKey='wortheft.releaseNotice.v1';
function showReleaseNotes(automatic=false){
 const storage=window.localStorage;
 const native=window.WortheftReleaseNotice;
 if(automatic&&(native?.seenVersion?.()||storage.getItem(releaseSeenKey))===wortheftVersion)return;
 if(typeof wortheftReleaseNotes!=='string')return;
 const sections=wortheftReleaseNotes.split(/^## /m).slice(1).map(section=>{
  const [title,...lines]=section.trim().split(/\r?\n/);
  const notes=lines.filter(line=>line.startsWith('- ')).map(line=>esc(line.slice(2).replace(/\s*\[[^\]]+\]\([^)]*\)/g,'').replace(/ ·\s*$/,'')));
  return {title,body:'<ul>'+notes.map(note=>'<li>'+note+'</li>').join('')+'</ul>'};
 });
 const current=sections.find(section=>section.title.split(' ')[0]===wortheftVersion);
 if(!current)return;
 const older=sections.filter(section=>section!==current);
 const dlg=overlay('更新日志','<h2>Lite '+esc(wortheftVersion)+'</h2>'+current.body+(older.length?
  '<details><summary>查看历史版本</summary>'+older.map(section=>'<h3>'+esc(section.title)+'</h3>'+section.body).join('')+'</details>':'')+
  '<p><button class="primary release-read">知道了</button></p>');
 dlg.classList.add('release-notes');
 dlg.querySelector('.release-read').onclick=closeOverlay;
 if(automatic&&!native?.markShown?.(wortheftVersion))storage.setItem(releaseSeenKey,wortheftVersion);
}
const hasPreviousBook=Boolean(localStorage.getItem(key)||window.localStorage.getItem('wortheft-book'));
function firstBookPicker(){
 const storage=window.localStorage;
 if(storage.getItem(bookSetupKey)){showReleaseNotes(true);return}
 const defaultBook=hasPreviousBook?bookMode+'-'+(goetheRows?bookMode:state.level):(goetheBooks.A1?.length?'A1-A1':'telc-全部');
 const choices=Object.entries(bookNames).map(([id,title])=>[id+'-'+(goetheBooks[id]?id:'全部'),title]);
 if(hasPreviousBook&&!choices.some(([id])=>id===defaultBook))choices.unshift([defaultBook,bookTitle]);
 const dlg=overlay('选择词书','<p>四级词书、词头和例句发音已内置。等级按词频和主题估算，非官方考试词表。</p><fieldset class="initial-books"><legend>开始学习的词书</legend>'+
  choices.map(([value,label])=>'<label><input type="radio" name="initial-book" value="'+value+'" '+(value===defaultBook?'checked':'')+'> '+
    esc(label)+'</label>').join('')+'</fieldset><button class="primary" id="start-selected-book">开始学习</button>');
 let chosen=defaultBook;
 dlg.querySelector('#start-selected-book').onclick=()=>{chosen=dlg.querySelector('input:checked').value;closeOverlay()};
 dlg.addEventListener('close',()=>{
  const [book,level]=chosen.split('-');
  if(book===bookMode){
   if(state.level!==level){state.level=level;save()}
  }else{
   const stateKey=bookStoragePrefix(book)+key;
   let target=null;try{target=JSON.parse(storage.getItem(stateKey))}catch{}
   storage.setItem(stateKey,JSON.stringify({...fresh(),...target,level}));
  }
  storage.setItem('wortheft-book',book);
  storage.setItem(bookSetupKey,'1');
  if(book!==bookMode)location.reload();else{if(!state.round)home();showReleaseNotes(true)}
 });
}
startApp().then(()=>{
 const storage=window.localStorage;
 if(storage.getItem(creditSeenKey)){firstBookPicker();return}
 const intro=overlay('Wortheft Lite','<p>每天学一点德语</p><p>词卡、查词和学习记录都在本机。启用离线朗读后，可以听单词和例句，练习听音选义。</p>'+
  (window.WortheftOfflineSpeech?'<button class="primary enable-voice">查看许可并启用离线朗读</button>':'')+
  '<button class="accept-credit">继续</button>');
 const voice=intro.querySelector('.enable-voice');
 if(voice)voice.onclick=()=>offlineSpeechLicense(()=>{voice.textContent='已启用离线朗读';voice.disabled=true});
 intro.querySelector('.accept-credit').onclick=closeOverlay;
 intro.addEventListener('close',()=>{storage.setItem(creditSeenKey,'1');firstBookPicker()});
});
let displayedDay=stamp();
function refreshDailyPlan(){
 if(document.visibilityState!=='visible'||state.round||document.querySelector('dialog[open]'))return;
 if(panel&&!['复习','每日学习记录','今日计划预览'].includes(panel))return;
 const today=stamp();
 if(today===displayedDay)return;
 displayedDay=today;
 if(panel==='今日计划预览')panel='';
 if(panel==='每日学习记录'&&logDay&&!logMonth)logDay=today;
 home();
}
document.addEventListener('visibilitychange',refreshDailyPlan);
window.addEventListener('focus',refreshDailyPlan);
setInterval(refreshDailyPlan,1000);
