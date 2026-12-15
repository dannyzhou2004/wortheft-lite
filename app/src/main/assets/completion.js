'use strict';
const completionCards=new Map();
const contextualCompletionCards=new Map();
function completionCard(i,preferSense=false){
 const cache=preferSense?contextualCompletionCards:completionCards;
 if(cache.has(i))return cache.get(i);
 const w=words[i], forms=w.w.split(' — '), lemma=headword(forms[0]);
 const dict=Object.hasOwn(lookupData,lemma)?lookupData[lemma]:null;
 const exact=new Set([lemma,w.plural||dict?.pl].filter(Boolean).map(fold));
 const separated=[];
 for(const form of forms.slice(1)){
  const parts=form.replace(/^(hat|ist) /,'').split(' ');
  if(parts.length===1)exact.add(fold(parts[0]));
  if(parts.length===2&&!['sich','hat','ist'].includes(parts[0]))separated.push(parts.map(fold));
 }
 let result=null;
 const examples=preferSense?(studySense(i)?.examples||[]).map(example=>[example.de,example.zh]).concat(examplesFor(i)):examplesFor(i);
 for(const [sentence,translation,,type] of examples){
  if(!translation||type==='exercise')continue;
  const tokens=[...sentence.matchAll(germanToken)];
  for(const [verb,prefix] of separated){
   const a=tokens.filter(t=>fold(t[0])===verb),b=tokens.filter(t=>fold(t[0])===prefix);
   if(a.length===1&&b.length===1&&a[0].index<b[0].index){result={sentence,translation,blanks:[a[0],b[0]]};break}
  }
  if(!result){
   const matches=tokens.filter(t=>exact.has(fold(t[0])));
   if(matches.length===1)result={sentence,translation,blanks:matches};
  }
  if(result)break;
 }
 cache.set(i,result);
 return result;
}
function completionStudy(r,i,advance,slash){
 const card=completionCard(i,r.planStyle==='context'||r.practiceSkill==='context');
 if(!card){advance();return}
 if(r.selected===i){studyWiki(i,r,advance,slash);return}
 const attempt=r.fill||={values:[],revealed:[],wrong:false};
 let cursor=0;
 const blanks=card.blanks.map((m,k)=>{
  const before=esc(card.sentence.slice(cursor,m.index));cursor=m.index+m[0].length;
  return before+'<label class="cloze-blank"><span>'+String(k+1)+'</span><input lang="de" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="第 '+(k+1)+' 空"></label>';
 }).join('')+esc(card.sentence.slice(cursor));
 view.innerHTML='<div class="study-top"><button id="back" aria-label="返回词册">‹</button>'+studyCounts(r)+
  (r.pos?'<button id="previous-word" class="last">上一词</button>':'')+'</div>'+
  '<section class="study-body"><h2>句子补全</h2><form id="cloze"><p class="cloze-sentence" lang="de">'+blanks+'</p>'+
  '<p class="translation">'+esc(card.translation)+'</p><p id="feedback" aria-live="polite"></p>'+
  '<div class="actions"><button type="button" id="hint">提示</button><button type="submit" class="primary">提交</button></div></form></section>'+
  '<div class="study-footer"><button id="kill">跳过词条</button></div>';
 const fields=[...view.querySelectorAll('.cloze-blank input')];
 const status=byId('feedback');
 byId('back').onclick=leave;
 bindOptionalButton('previous-word',()=>studyWiki(r.queue[r.pos-1],r,render,null));
 byId('kill').onclick=slash;
 function hintAvailable(k){return (attempt.revealed[k]||0)<Math.max(0,Array.from(card.blanks[k][0]).length-1)}
 fields.forEach((f,k)=>{
  f.value=attempt.values[k]||'';
  f.oninput=()=>{attempt.values[k]=f.value;f.removeAttribute('aria-invalid');save()};
 });
 if(attempt.wrong)status.textContent='答错了，请检查句中的词形。';
 const hint=byId('hint');
 hint.disabled=!fields.some((_,k)=>hintAvailable(k));
 hint.onclick=()=>{
  const focused=fields.indexOf(document.activeElement);
  const k=focused>=0&&hintAvailable(focused)?focused:fields.findIndex((_,index)=>hintAvailable(index));
  if(k<0)return;
  const n=attempt.revealed[k]=(attempt.revealed[k]||0)+1;
  const letters=Array.from(card.blanks[k][0]).slice(0,n).join('');
  fields[k].placeholder=letters+'…';
  status.textContent='第 '+(k+1)+' 空：'+letters+'…';cue('hint');save();
  hint.disabled=!fields.some((_,index)=>hintAvailable(index));
 };
 fields.forEach((f,k)=>{
  if(attempt.revealed[k])f.placeholder=Array.from(card.blanks[k][0]).slice(0,attempt.revealed[k]).join('')+'…';
 });
 byId('cloze').onsubmit=e=>{
  e.preventDefault();
  const values=fields.map(f=>f.value.trim().normalize('NFC'));
  if(values.some(v=>!v)){status.textContent='请填完所有空格。';return}
  const correct=values.map((v,k)=>v===card.blanks[k][0].normalize('NFC'));
  if(correct.every(Boolean)){
   rateAttempt(r,i,true);markAttempt(r,i,true);
   r.selected=i;r.score++;completeStudyWord(r,i);save();cue('right');studyWiki(i,r,advance,slash);
  }else{
   rateAttempt(r,i,false);markAttempt(r,i,false);r.misses=(r.misses||0)+1;attempt.wrong=true;
   fields.forEach((f,k)=>f.setAttribute('aria-invalid',String(!correct[k])));
   status.textContent='答错了，请检查句中的词形。';save();cue('wrong');
  }
 };
}
function completionChoiceStudy(r,i,advance,slash){
 const card=completionCard(i), match=card?.blanks[0];
 if(!match){advance();return}
 const letters=Array.from(match[0]);
 if(letters.length<2){completionStudy(r,i,advance,slash);return}
 const length=letters.length>=5?2:1, offset=Math.floor((letters.length-length)/2);
 const part=letters.slice(offset,offset+length).join('');
 const prefix=letters.slice(0,offset).join(''),suffix=letters.slice(offset+length).join('');
 const fill=r.fill||={};
 fill.options||=shuffled([...new Set([part,...(length===1?['a','e','i','o','u','s','r','ä','ö','ü','ß']:['ei','ie','au','ch','st','in','nn','ss','er','en','ig'])])].slice(0,9));
 if(fill.showWrong){
  studyWiki(i,r,()=>{fill.showWrong=false;save();render()},slash);return;
 }
 if(r.selected===i){advance();return}
 view.innerHTML='<div class="study-top"><button id="back" aria-label="返回词册">‹</button>'+studyCounts(r)+
  (r.pos?'<button id="previous-word" class="last">上一词</button>':'')+'</div>'+
  '<section class="study-body"><h2>填空拼写</h2><p class="cloze-sentence" lang="de">'+esc(prefix+'＿'.repeat(length)+suffix)+'</p>'+
  '<p id="completion-context"></p><div class="gridtools completion-parts">'+fill.options.map((x,k)=>
   '<button data-completion-part="'+k+'" lang="de">'+esc(x)+'</button>').join('')+'</div></section>'+
  '<div class="study-footer"><button id="kill">跳过词条</button><button id="hint">提示</button></div>';
 byId('back').onclick=leave;
 bindOptionalButton('previous-word',()=>studyWiki(r.queue[r.pos-1],r,render,null));
 byId('kill').onclick=slash;
 function drawClue(){
  byId('completion-context').textContent=fill.context?
    card.sentence.slice(0,match.index)+'＿'+card.sentence.slice(match.index+match[0].length):words[i].m;
  byId('hint').disabled=Boolean(fill.context);
 }
 drawClue();
 byId('hint').onclick=()=>{fill.context=true;save();cue('hint');drawClue()};
 for(const button of view.querySelectorAll('[data-completion-part]'))button.onclick=()=>{
  if(!button.isConnected||fill.showWrong||r.selected===i)return;
  const picked=fill.options[Number(button.dataset.completionPart)];
  if(picked!==part){
   r.failedChoices=[-1];fill.showWrong=true;r.misses=(r.misses||0)+1;
   rateAttempt(r,i,false);markAttempt(r,i,false);save();cue('wrong');render();return;
  }
  rateAttempt(r,i,true);markAttempt(r,i,true);
  r.selected=i;r.score++;completeStudyWord(r,i);save();cue('right');advance();
 };
}
function spellingWord(i){
 const word=headword(words[i].w).normalize('NFC');
 return /^[\p{Script=Latin}]{3,}(?:-[\p{Script=Latin}]+)*$/u.test(word)?word:'';
}
function spellingTiles(word){
 const letters=Array.from(word), size=Math.min(5,Math.max(2,Math.ceil(letters.length/4)));
 const parts=Array.from({length:size},(_,i)=>
  letters.slice(Math.floor(i*letters.length/size),Math.floor((i+1)*letters.length/size)).join(''));
 const distractors=[];
 for(const part of parts){
  const first=Array.from(part)[0];
  const replacement=({a:'ä',A:'Ä',o:'ö',O:'Ö',u:'ü',U:'Ü',ä:'a',ö:'o',ü:'u',e:'i',i:'e',s:'ß',ß:'s'})[first]||(first==='b'?'p':'b');
  const tile=replacement+part.slice(first.length);
  if(!parts.includes(tile)&&!distractors.includes(tile))distractors.push(tile);
  if(distractors.length===2)break;
 }
 return {size,options:shuffled(parts.concat(distractors)),picks:[]};
}
function chunkSpelling(r,i,advance,slash){
 const target=spellingWord(i);
 if(!target){advance();return}
 const fill=r.fill||=spellingTiles(target);
 if(fill.showWrong){
  studyWiki(i,r,()=>{fill.showWrong=false;fill.picks=[];save();render()},slash);
  return;
 }
 const example=completionCard(i);
 const masked=example?.blanks.reduceRight((sentence,match)=>
  sentence.slice(0,match.index)+'＿＿＿'+sentence.slice(match.index+match[0].length),example.sentence);
 const clue=masked||'词首 '+Array.from(target)[0]+'，共 '+Array.from(target.replaceAll('-','')).length+' 个字母';
 view.innerHTML='<div class="study-top"><button id="back" aria-label="返回词册">‹</button>'+studyCounts(r)+
  (r.pos?'<button id="previous-word" class="last">上一词</button>':'')+'</div>'+
  '<section class="study-body"><h2>组合拼写</h2><p id="chunk-clue">'+esc(fill.context?clue:words[i].m)+'</p>'+
  '<div class="chunk-slots" lang="de">'+Array.from({length:fill.size},(_,k)=>{
   const tile=fill.options[fill.picks[k]];
   return '<button data-chunk-slot="'+k+'" '+(tile&&!fill.result?'aria-label="撤回 '+esc(tile)+'"':'disabled')+'>'+(tile?esc(tile):'＿')+'</button>';
  }).join('')+'</div><p id="chunk-feedback" role="status" data-result="'+(fill.result||'')+'">'+
  (fill.result==='right'?'拼写正确':fill.result==='wrong'?'拼写错误':'')+'</p>'+
  '<div class="gridtools completion-parts">'+fill.options.map((x,k)=>
   '<button data-chunk-part="'+k+'" lang="de" '+(fill.picks.includes(k)||fill.result?'disabled':'')+'>'+esc(x)+'</button>').join('')+
  '</div></section><div class="study-footer"><button id="kill">跳过词条</button><button id="hint" '+(fill.context?'disabled':'')+
  '>提示</button>'+(hasClip(i)?'<button id="chunk-audio">发音</button>':'')+'</div>';
 byId('back').onclick=leave;
 byId('kill').onclick=slash;
 bindOptionalButton('previous-word',()=>studyWiki(r.queue[r.pos-1],r,render,null));
 bindOptionalButton('chunk-audio',()=>playClip(i));
 byId('hint').onclick=()=>{
  fill.context=true;save();cue('hint');
  byId('chunk-clue').textContent=clue;byId('hint').disabled=true;
 };
 if(fill.result==='right'){answerTimer=setTimeout(advance,420);return}
 if(fill.result==='wrong'){
  answerTimer=setTimeout(()=>{fill.showWrong=true;delete fill.result;save();render()},480);
  return;
 }
 for(const b of view.querySelectorAll('[data-chunk-slot]'))b.onclick=()=>{
  fill.picks.splice(Number(b.dataset.chunkSlot),1);save();render();
 };
 for(const b of view.querySelectorAll('[data-chunk-part]'))b.onclick=()=>{
  fill.picks.push(Number(b.dataset.chunkPart));
  if(fill.picks.length<fill.size){save();render();return}
  const correct=fill.picks.map(k=>fill.options[k]).join('')===target;
  fill.result=correct?'right':'wrong';
  rateAttempt(r,i,correct);
  markAttempt(r,i,correct);
  if(correct){
   r.selected=i;r.score++;
   completeStudyWord(r,i);
   save();render();cue('right');
  }else{
   fill.wrong=true;r.misses=(r.misses||0)+1;
   save();render();cue('wrong');
  }
 };
}
