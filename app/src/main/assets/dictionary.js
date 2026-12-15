'use strict';
const dictionaryWordPattern=/^[\p{Script=Latin}][\p{Script=Latin}\p{M} ’'.-]{0,99}$/u;
const dictionarySentencePattern=/\p{Script=Latin}/u;
const articleTerm=/^(der|die|das)\s+([^\s]+)$/i;
const dictionaryFallbacks={
 sein:{p:'v',cn:['是','在、位于','存在','部分动词的助动词']},
 haben:{p:'v',cn:['有，拥有','部分动词的助动词']},
 gehen:{p:'v',cn:['走，步行','离开，去','运行，起作用']},
 machen:{p:'v',cn:['做','制作','使成为']},
 Band:{p:'n',cn:['书籍的卷、册（der Band）','乐队（die Band）','带子、纽带（das Band）']}
};
const dictionaryStudyRelations={
 Haus:[['Wohnhaus'],['Wohnung','Zuhause','Grundstück'],['Gebäude'],['Einfamilienhaus','Mehrfamilienhaus'],['Hausbau','Haustür'],[]],
 sein:[[],['haben','werden'],[],[],[],[]]
};
let dictionaryAliasMap;
function getDictionaryAliases(){
 if(dictionaryAliasMap)return dictionaryAliasMap;
 const map=new Map();
 function put(form,lemma){
  if(!form||form===lemma)return;
  const key=fold(form),found=map.get(key)||[];
  if(!found.includes(lemma)){found.push(lemma);map.set(key,found)}
 }
 for(const [lemma,paradigms] of Object.entries(dictionaryNouns))
  for(const [, ...forms] of paradigms)
   for(const form of forms)for(const item of form.split('/'))put(item,lemma);
 for(const [lemma,paradigms] of Object.entries(dictionaryVerbs)){
  for(const parts of paradigms){
   for(const item of parts.slice(0,8))put(item,lemma);
   const finite=verbFiniteForms(lemma,parts);
   if(finite)for(const row of [finite.present,finite.simplePast,finite.subjI,finite.subjII])
    for(const form of row)put(form,lemma);
  }
 }
 dictionaryAliasMap=map;
 return map;
}
function dictionaryQueryInfo(text){
 const split=articleTerm.exec(text);
 const direct=split?.[2]||text;
 const article=split?fold(split[1]):null;
 const key=fold(direct);
 const {bank,terms,inferred}=resolveToken(direct);
 const exact=[...new Set([direct,...dictionaryCases.get(key)||[]])].filter(lemma=>
  Object.hasOwn(dictionaryFallbacks,lemma)||Object.hasOwn(dictionaryNouns,lemma)||
  Object.hasOwn(dictionaryVerbs,lemma)||Object.hasOwn(lookupData,lemma));
 const aliases=getDictionaryAliases().get(key)||[];
 const combined=[...new Set([...exact,...aliases,...terms,...bank.map(i=>headword(words[i].w))])];
 const lemmas=article?combined.filter(lemma=>dictionaryValue(dictionaryNouns,lemma)?.some(([a])=>a===article)||
  lookupData[lemma]?.a===article||bank.some(i=>words[i].w.startsWith(article+' ')&&headword(words[i].w)===lemma)):combined;
 return {direct,article,bank,lemmas,inferred:inferred&&!exact.length&&!aliases.length};
}
function dictionaryIsSentence(query){
 return dictionarySentencePattern.test(query)&&(!dictionaryWordPattern.test(query)||query.split(/\s+/).length>=3||
  /^(?:ich|du|er|sie|es|wir|ihr)\s+/iu.test(query)&&!articleTerm.test(query));
}
function speechMarkup(text,label,i=null){
 return '<button class="dictionary-speak" data-dictionary-speech="'+esc(text)+'"'+
  (i===null?'':' data-dictionary-example-word="'+i+'"')+'>'+label+'</button>'+
  '<span class="speech-status" aria-live="polite"></span>';
}
let dictionarySpeechStatus=null;
async function dictionarySpeak(text,status,exampleWord=null){
 const imported=exampleWord!==null&&entry(exampleWord)?.example===text&&WortheftPacks.audioFor(words[exampleWord],'example');
 if(!imported&&selectedVoice()==='default'&&!studySpeechClip(text)&&window.WortheftOfflineSpeech&&!offlineSpeechAllowed()){
  offlineSpeechLicense(()=>dictionarySpeak(text,status,exampleWord));
  return;
 }
 if(dictionarySpeechStatus&&dictionarySpeechStatus!==status)dictionarySpeechStatus.textContent='';
 dictionarySpeechStatus=status;
 stopSentence();
 const generation=speechGeneration;
 status.textContent=' 正在准备朗读…';
 try{
  if(imported){
   await WortheftPacks.playAudio(words[exampleWord],'example');
   if(generation===speechGeneration)status.textContent=' 播放本地例句';
   return;
  }
  const result=await readGermanSpeech(text,{forceOffline:true});
  logOperation('audio.play',result.packed?'bundle':'offline');
  if(generation===speechGeneration)status.textContent=' '+speechPlaybackLabel(result);
 }catch(error){
  if(generation===speechGeneration){logOperation('audio.error',studySpeechClip(text)?'bundle':'offline');status.textContent=' '+error.message}
 }
}
function dictionaryBookMatches(query){
 const lower=fold(query);
 return prioritySort(ids.filter(i=>fold(words[i].w).includes(lower)||words[i].m.includes(query)));
}
function dictionaryOptions(query){
 const text=query.trim().normalize('NFC');
 if(!text)return '';
 const wordsInBook=dictionaryBookMatches(text).slice(0,30);
 const sentence=dictionaryIsSentence(text);
 const info=!sentence&&dictionaryWordPattern.test(text)?dictionaryQueryInfo(text):null;
 const terms=info?.lemmas.slice(0,6)||chineseDictionaryTerms(text);
 const start=fold(info?.direct||text);
 if(!sentence&&dictionaryWordPattern.test(text)&&!/\s/.test(text)&&terms.length<6){
  for(const lemma of dictionaryCases.keys()){
   if(lemma.startsWith(start)&&lemma!==start){
    for(const entry of dictionaryCases.get(lemma)){
     if(!terms.includes(entry))terms.push(entry);
     if(terms.length>=6)break;
    }
   }
   if(terms.length>=6)break;
  }
 }
 const links=terms.map(lemma=>{
  const d=lookupData[lemma]||dictionaryFallbacks[lemma];
  return '<button class="dictionary-suggestion" data-dictionary-query="'+esc(lemma)+'"><b lang="de">'+esc(lemma)+'</b>'+
   (d?.cn?.[0]?'<small>'+esc(d.cn[0])+'</small>':'')+'</button>';
 }).join('');
 const matchingBook=wordsInBook.map(i=>'<p><button data-word="'+i+'" lang="de">'+esc(words[i].w)+'</button>'+
  wordBadge(i)+'<br>'+esc(words[i].m)+'</p>').join('');
 return '<div class="dictionary-search-preview">'+
  '<button class="primary" data-dictionary-query="'+esc(text)+'">'+(sentence?'在例句库搜索':'查看词典详情')+'</button>'+
  (sentence?' '+speechMarkup(text,'朗读原句'):'')+'</div>'+
  (links?'<div class="dictionary-suggestions" aria-label="词典建议">'+links+'</div>':'')+
  (matchingBook?'<h3>学习词书</h3>'+matchingBook:'');
}
function chineseDictionaryTerms(query){
 if(!/^\p{Script=Han}{1,24}$/u.test(query))return [];
 const exact=[],partial=[];
 for(const [lemma,entry] of Object.entries(lookupData)){
  if(entry.cn?.some(meaning=>meaning===query))exact.push(lemma);
  else if(partial.length<6&&entry.cn?.some(meaning=>meaning.includes(query)))partial.push(lemma);
 }
 return exact.concat(partial).slice(0,6);
}
function dictionaryDefinition(lemma,info){
 const d=dictionaryValue(lookupData,lemma),supplement=dictionaryValue(dictionaryFallbacks,lemma);
 const hasDefinition=d?.cn?.length||d?.de?.length||supplement?.cn;
 const bookEntries=info.bank.filter(i=>fold(headword(words[i].w))===fold(lemma));
 if(!hasDefinition&&!bookEntries.length)return '<p>离线释义暂缺。若已启用联网补词，可补充内容。</p>';
 const meaning=lemma==='Band'?supplement.cn.filter(line=>!info.article||line.includes(info.article+' Band')):
  d?.cn?.length?d.cn:d?.de?.length?d.de:supplement?.cn||[];
 const nouns=dictionaryValue(dictionaryNouns,lemma);
 const gender=info.article||d?.a||(!nouns?.[1]?nouns?.[0]?.[0]:null);
 const metadata=[grammarLabels[d?.p||supplement?.p],gender==='pl'?'仅复数':gender,d?.ph].filter(Boolean).join(' · ');
 return (hasDefinition?'<section class="dictionary-card"><h3>本地词典</h3>'+
  (metadata?'<p class="dictionary-term-meta">'+esc(metadata)+'</p>':'')+
  '<ol class="dictionary-definitions">'+meaning.map(line=>'<li>'+(d?.de?.includes(line)?inlineLookup(line):esc(line))+'</li>').join('')+
  '</ol>'+(d?.pl?'<p>复数 <span lang="de">'+inlineLookup(d.pl)+'</span></p>':'')+
  '<p class="tiny">'+(d?.src==='graded'?'本地分级词库 · 详见内容与许可':'Wortheft 自编释义')+'</p></section>':'')+
  bookEntries.slice(0,6).map(i=>'<section class="dictionary-card"><h3>学习词书</h3><button data-word="'+i+'">'+esc(words[i].w)+'</button> '+
   '<button data-add-to-wordbook="'+i+'">加入自建词本</button>'+
   '<p>'+esc(words[i].m)+'</p>'+wordBadge(i)+(entry(i).phrase?'<p lang="de">'+inlineLookup(entry(i).phrase)+'</p>':'')+'</section>').join('');
}
function dictionaryRelated(lemma){
 const labels=['近义词','联想词','上位词','下位词','派生与复合词','反义词'];
 const recorded=dictionaryValue(dictionaryRelations,lemma),groups=recorded||dictionaryValue(dictionaryStudyRelations,lemma)||[];
 const rendered=groups.map((terms,i)=>terms.length?'<section class="dictionary-card"><h3>'+labels[i]+
  '</h3><div class="dictionary-related">'+terms.map(term=>
   '<button data-dictionary-jump="'+esc(term)+'" lang="de">'+esc(term)+'</button>').join('')+'</div></section>':'').join('');
 return rendered?rendered+'<p class="tiny">'+(recorded?'本地词汇关系。不同义项的词不可直接互换。':'学习词汇关联，按语境理解。')+'</p>':
  '<p>离线词典暂未收录该词的词汇关系。</p>';
}
const dictionaryMatchKey=text=>fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');
function findDictionaryExamples(query,lemmas,bank){
 const collected=new Map(),needle=dictionaryMatchKey(query),nounOrWord=/^\p{Script=Latin}+$/u.test(query),matches=new Set([needle,...lemmas.map(fold)]);
 const containsChinese=/\p{Script=Han}/u.test(query);
 for(const lemma of lemmas){
  for(const [, ...forms] of dictionaryValue(dictionaryNouns,lemma)||[])for(const form of forms)for(const option of form.split('/'))if(option)matches.add(fold(option));
  for(const parts of dictionaryValue(dictionaryVerbs,lemma)||[])for(const form of parts.slice(0,6))if(form&&!form.includes(' '))matches.add(fold(form));
 }
 function add(de,zh,origin,i=null){
  if(!de||!zh)return;
  const key=dictionaryMatchKey(de);
  if(!collected.has(key))collected.set(key,{de,zh,origin,i});
 }
 for(const i of bank){
  for(const [de,zh,source,kind] of examplesFor(i))if(kind!=='exercise')add(de,zh,source,i);
 }
 for(const lemma of lemmas){
  for(const item of lookupData[lemma]?.ex||[])add(item.de,item.cn,'维基词典');
 }
 if(!needle||needle.length<2)return [...collected.values()].slice(0,24);
 for(const [de,zh,deId,zhId] of dictionaryCorpus){
  const line=fold(de);
  if(containsChinese?zh.includes(query):nounOrWord?
   [...line.matchAll(germanToken)].some(([word])=>matches.has(word)):
   (' '+dictionaryMatchKey(line)+' ').includes(' '+needle+' '))add(de,zh,[deId,zhId]);
  if(collected.size>=24)break;
 }
 return [...collected.values()].slice(0,24);
}
function dictionaryExampleMarkup(rows){
 if(!rows.length)return '<p>例句库中未找到匹配的德中句对。</p>';
 return '<ol class="dictionary-examples">'+rows.map(({de,zh,origin,i})=>{
  const credit=Array.isArray(origin)?'<a href="https://tatoeba.org/en/sentences/show/'+Number(origin[0])+'">德语原句</a> · '+
   (origin.length>1?'<a href="https://tatoeba.org/en/sentences/show/'+Number(origin[1])+'">中文原句</a> · ':'')+'Tatoeba':
   esc(origin||'本地学习例句');
  return '<li><p lang="de">'+inlineLookup(de)+'</p><p lang="zh-CN">'+esc(zh)+'</p>'+
   speechMarkup(de,'朗读例句',i)+'<small>'+credit+'</small></li>';
 }).join('')+'</ol>';
}
function openDictionary(raw){
 const query=raw.trim().normalize('NFC');
 if(!query||query.length>650)return;
 const sentence=dictionaryIsSentence(query);
 const info=sentence?{direct:query,article:null,lemmas:[],bank:[],inferred:false}:dictionaryQueryInfo(query);
 const available=info.lemmas.length?info.lemmas.slice(0,12):chineseDictionaryTerms(query);
 let lemma=available[0]||info.direct;
 const tabs=sentence?[['examples','例句库']]:
  [['definition','释义'],['grammar','变位变格'],['related','相关词'],['examples','例句库']];
 const hasSpeech=dictionarySentencePattern.test(query);
 const dlg=overlay('德语词典','<div class="dictionary-headword"><h2 lang="de">'+esc(query)+'</h2>'+
  (hasSpeech?speechMarkup(query,sentence?'朗读原句':'朗读输入'):'')+'</div>'+
  (available.length>1?'<label>匹配的词头<select class="dictionary-lemma">'+available.map(word=>
    '<option value="'+esc(word)+'">'+esc(word)+'</option>').join('')+'</select></label>':'')+
  '<div class="dictionary-normalized"></div><div class="dictionary-tabs filters" aria-label="词典内容">'+
   tabs.map(([key,label])=>'<button data-dictionary-tab="'+key+'" aria-pressed="false">'+label+'</button>').join('')+
  '</div><div class="dictionary-pane"></div><div class="lookup-online"></div>');
 dlg.classList.add('dictionary-sheet');
 const tabBar=dlg.querySelector('.dictionary-tabs');
 dlg.querySelector('header').after(tabBar);
 const pane=dlg.querySelector('.dictionary-pane'), online=dlg.querySelector('.lookup-online');
 const normalized=dlg.querySelector('.dictionary-normalized');
 let currentTab=sentence||(!hasSpeech&&!available.length)?'examples':'definition';
 let onlineForms=null;
 function renderTab(){
  normalized.innerHTML=!sentence&&lemma!==query?'<p>词头 <b lang="de">'+esc(lemma)+'</b> '+speechMarkup(lemma,'朗读词头')+'</p>':'';
  const enabled=currentTab==='definition'&&!sentence&&dictionaryWordPattern.test(lemma);
  online.hidden=!enabled;
  for(const b of dlg.querySelectorAll('[data-dictionary-tab]'))b.setAttribute('aria-pressed',String(b.dataset.dictionaryTab===currentTab));
  if(currentTab==='grammar'){
   const local=grammarFor(lemma,info.article);
   const extra=buildImportedGrammar(info.bank,lemma)||'';
   const ai=aiGrammar(onlineForms);
   pane.innerHTML=local+extra+ai||'<p>该词暂无可展示的变位或变格记录。</p>';
  }else if(currentTab==='related'){
   const rows=(label,list)=>list?.length?'<section class="dictionary-card"><h3>'+label+'</h3>'+
    list.map(related=>'<button data-dictionary-jump="'+esc(related.de)+'">'+esc(related.de)+'</button> '+esc(related.zh||'')).join('')+'</section>':'';
   pane.innerHTML=dictionaryRelated(lemma)+rows('AI 补充近义词',onlineForms?.synonyms)+rows('AI 补充联想词',onlineForms?.related);
  }else if(currentTab==='examples'){
   const book=sentence||!hasSpeech?[]:info.bank.filter(i=>fold(headword(words[i].w))===fold(lemma));
   const entries=findDictionaryExamples(sentence||!hasSpeech?query:lemma,[lemma],book);
   for(const example of onlineForms?.examples||[])if(!entries.some(row=>row.de===example.de))
    entries.push({de:example.de,zh:example.zh,origin:'AI 补充 · '+onlineForms.source,i:null});
   pane.innerHTML='<section class="dictionary-card"><h3>德中例句库</h3>'+dictionaryExampleMarkup(entries)+'</section>';
  }else pane.innerHTML=sentence?'<p>这段文本可在「例句库」查询，或直接朗读。</p>':
   dictionaryDefinition(lemma,info)+(info.inferred?'<p class="tiny">词形还原为候选，请结合上下文核对。</p>':'');
 }
 function lookupEnrichment(){
  onlineForms=null;online.innerHTML='';
  if(!sentence&&hasSpeech&&dictionaryWordPattern.test(lemma)){
   const d=lookupData[lemma];
   const requested=lemma;
   attachOnlineLookup(dlg,requested,{missing:!d&&!dictionaryFallbacks[lemma]||
    (!d?.cn?.length&&!info.bank.length),onResult:value=>{
     if(requested!==lemma)return;
     onlineForms=value;
     if(currentTab!=='definition')renderTab();
    }});
  }
 }
 const selector=dlg.querySelector('.dictionary-lemma');
 if(selector)selector.onchange=()=>{lemma=selector.value;stopSentence();lookupEnrichment();renderTab()};
 tabBar.onclick=event=>{
  const button=event.target.closest('[data-dictionary-tab]');
  if(button){currentTab=button.dataset.dictionaryTab;renderTab()}
 };
 lookupEnrichment();renderTab();
 return dlg;
}
function buildImportedGrammar(bank,lemma){
 return bank.filter(i=>headword(words[i].w)===lemma&&words[i].forms?.length).map(i=>
  tableMarkup('导入词形',['形式','变位'],words[i].forms.map(f=>[f.label,f.value]))).join('');
}
document.addEventListener('click',event=>{
 const speech=event.target.closest('[data-dictionary-speech]');
 if(speech)dictionarySpeak(speech.dataset.dictionarySpeech,speech.nextElementSibling,
  speech.dataset.dictionaryExampleWord===undefined?null:Number(speech.dataset.dictionaryExampleWord));
 const item=event.target.closest('[data-dictionary-query],[data-dictionary-jump]');
 if(item)openDictionary(item.dataset.dictionaryQuery||item.dataset.dictionaryJump);
});
