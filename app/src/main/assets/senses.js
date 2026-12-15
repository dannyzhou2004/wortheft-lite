'use strict';
const localExamCorpus='本地词条语境';
const curatedSenses={};
function wordSenses(i){
 const w=words[i];
 if(w.senses?.length)return w.senses;
 if(i>=baseCount)return [];
 const lemma=w.lemma||headword(w.w);
 if(!Object.hasOwn(curatedSenses,lemma))return [];
 return curatedSenses[lemma].map(sense=>({...sense,authored:true,
  exam:bookMode==='telc'&&sense.examRef?{source:localExamCorpus,reference:sense.examRef}:null}));
}
function studySense(i){
 const senses=wordSenses(i);
 return senses.find(sense=>sense.exam)||senses[0];
}
const checkedStudyExamples=new Map();
function studyExample(i){
 if(checkedStudyExamples.has(i))return checkedStudyExamples.get(i);
 const candidates=(studySense(i)?.examples||[]).map(example=>example.de).concat(entry(i).example);
 const usable=candidates.find(text=>text&&exampleWordMatches(words[i],text,[...text.matchAll(germanToken)]).size)||'';
 checkedStudyExamples.set(i,usable);
 return usable;
}
function senseSection(i){
 const word=words[i],senses=wordSenses(i);
 if(!senses.length&&timesOf(i)===null)return '<section><h2>释义</h2><p>'+esc(word.m)+'</p></section>';
 return '<section class="sense-section" data-sense-word="'+i+'"><div class="filters" aria-label="释义范围">'+
  '<button data-sense-tab="all" aria-pressed="true">全部释义</button><button data-sense-tab="exam" aria-pressed="false">考义</button>'+
  '</div><div class="sense-results">'+senseContent(i,false)+'</div></section>';
}
function senseContent(i,examOnly){
 const senses=wordSenses(i);
 const selected=senses.filter(sense=>!examOnly||sense.exam);
 if(examOnly&&!selected.length)return '<p>当前词书暂无核实到具体义项的题库语境。</p>';
 const general=examOnly?'':'<p class="definition">'+esc(words[i].m)+'</p>';
 return general+selected.map(sense=>{
  const index=senses.indexOf(sense),word=words[i];
  const local=sense.imageId?WortheftPacks.imageFor({...word,imageId:sense.imageId,imageAlt:sense.imageAlt}):null;
  const [picture,alt]=local?[local.src,local.alt]:sense.useCardImage?cardImage(i):[];
  return '<div class="sense-card"><h3>'+esc(sense.meaning)+'</h3>'+
   (sense.exam?'<p class="tiny">考义证据 · '+esc(sense.exam.source)+' · '+esc(sense.exam.reference)+'</p>':'')+
   (picture?'<img class="detail-picture" loading="eager" decoding="sync" src="'+picture+'" alt="'+esc(alt)+'">':'')+
   (sense.hint?'<p class="sense-hint">'+esc(sense.hint)+'</p>':'')+
   (sense.collocation?'<p lang="de">'+inlineLookup(sense.collocation)+'</p>':'')+
   (sense.examples||[]).map(({de,zh},at)=>'<div class="sense-example"><p lang="de">'+highlightExample(i,true,de)+
    '</p><p lang="zh-CN">'+esc(zh)+'</p><button data-sense-speech="'+i+':'+index+':'+at+'">播放例句</button>'+
    '<span class="speech-status" aria-live="polite"></span></div>').join('')+
   (sense.authored&&sense.examples?.length?'<small>学习例句为自编。</small>':'')+'</div>';
 }).join('');
}
document.addEventListener('click',event=>{
 const tab=event.target.closest('[data-sense-tab]');
 if(tab){
  const panel=tab.closest('[data-sense-word]');
  stopSentence();
  panel.querySelectorAll('[data-sense-tab]').forEach(button=>button.setAttribute('aria-pressed',String(button===tab)));
  panel.querySelector('.sense-results').innerHTML=senseContent(Number(panel.dataset.senseWord),tab.dataset.senseTab==='exam');
 }
 const playback=event.target.closest('[data-sense-speech]');
 if(playback){
  const [i,index,at]=playback.dataset.senseSpeech.split(':').map(Number);
  const example=wordSenses(i)[index]?.examples?.[at];
  if(example)playSentence(i,example.de,playback.nextElementSibling);
 }
});
