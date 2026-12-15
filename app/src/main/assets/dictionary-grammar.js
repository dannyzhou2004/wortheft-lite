'use strict';
const dictionaryCasesLabels=['主格 · Nominativ','宾格 · Akkusativ','与格 · Dativ','属格 · Genitiv'];
const nounArticles={der:['der','den','dem','des'],die:['die','die','der','der'],das:['das','das','dem','des'],pl:['die','die','den','der']};
const dictionaryValue=(collection,key)=>Object.hasOwn(collection,key)?collection[key]:undefined;
const dictionaryPersons=['ich','du','er / sie / es','wir','ihr','sie / Sie'];
const auxiliaries={
 sein:{present:['bin','bist','ist','sind','seid','sind'],past:['war','warst','war','waren','wart','waren'],
  subj1:['sei','seiest','sei','seien','seiet','seien'],subj2:['wäre','wärest','wäre','wären','wäret','wären']},
 haben:{present:['habe','hast','hat','haben','habt','haben'],past:['hatte','hattest','hatte','hatten','hattet','hatten'],
  subj1:['habe','habest','habe','haben','habet','haben'],subj2:['hätte','hättest','hätte','hätten','hättet','hätten']},
 werden:{present:['werde','wirst','wird','werden','werdet','werden'],past:['wurde','wurdest','wurde','wurden','wurdet','wurden'],
  subj1:['werde','werdest','werde','werden','werdet','werden'],subj2:['würde','würdest','würde','würden','würdet','würden']}
};
function tableMarkup(caption,columns,rows){
 return '<div class="dictionary-table-scroll"><table class="dictionary-table"><caption>'+esc(caption)+'</caption>'+
  '<thead><tr>'+columns.map(label=>'<th scope="col">'+esc(label)+'</th>').join('')+'</tr></thead>'+
  '<tbody>'+rows.map(([label,...cells])=>'<tr><th scope="row">'+esc(label)+'</th>'+
   cells.map(cell=>'<td lang="de">'+(cell?inlineLookup(cell):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function nounGrammars(lemma,article=null){
 const paradigms=dictionaryValue(dictionaryNouns,lemma)||[];
 const selected=article?paradigms.filter(([a])=>a===article):paradigms;
 return selected.map(([gender,...forms],variant)=>{
  const rows=dictionaryCasesLabels.map((label,j)=>[
   label,
   forms[j*2]?nounArticles[gender][j]+' '+forms[j*2].split('/').join(' / '):'',
   forms[j*2+1]?nounArticles.pl[j]+' '+forms[j*2+1].split('/').join(' / '):''
  ]);
  return tableMarkup((gender==='pl'?lemma+' · 仅复数':gender+' '+lemma)+(selected.length>1?' · 形式 '+(variant+1):''),['格','单数','复数'],rows);
 }).join('');
}
function pastForms(first){
 if(!first)return Array(6).fill('');
 const endsE=first.endsWith('e');
 const suffix=endsE?['','st','','n','t','n']:
  /[dtsßszx]$/i.test(first)?['','est','','en','et','en']:['','st','','en','t','en'];
 return suffix.map(end=>first+end);
}
function verbFiniteForms(lemma,parts){
 const [ich,du,third,past,,subj2,,imperativePlural]=parts;
 const prefix=ich.includes(' ')?ich.split(' ').at(-1):'';
 const separable=Boolean(prefix&&lemma.startsWith(prefix));
 if(prefix&&!separable)return null;
 const bare=separable?lemma.slice(prefix.length):lemma;
 const bareForm=form=>separable?form.replace(new RegExp(' '+prefix+'$'),''):form;
 const stem=bare.endsWith('en')?bare.slice(0,-2):bare.slice(0,-1);
 const finite=form=>form&&separable?form+' '+prefix:form;
 const compact=dictionaryValue(auxiliaries,bare);
 const present=compact?.present.map(finite)||[ich,du,third,finite(bare),imperativePlural,finite(bare)];
 const simplePast=(compact?.past||pastForms(bareForm(past))).map(finite);
 const subjStem=bare.endsWith('eln')||bare.endsWith('ern')?['e','est','e','n','et','n']:
  ['e','est','e','en','et','en'];
 const subjI=(compact?.subj1||subjStem.map(end=>stem+end)).map(finite);
 const subjII=(compact?.subj2||pastForms(bareForm(subj2))).map(finite);
 return {prefix,separable,bare,present,simplePast,subjI,subjII};
}
function verbParadigm(lemma,parts){
 const finite=verbFiniteForms(lemma,parts);
 if(!finite)return null;
 const {prefix,separable,bare,present,simplePast,subjI,subjII}=finite;
 const [,,,,participle,,imperative,imperativePlural,aux,alternateAux,impersonal]=parts;
 const validAux=[aux,alternateAux].filter((value,i,all)=>['haben','sein'].includes(value)&&all.indexOf(value)===i);
 function pair(kind,suffix){
  return dictionaryPersons.map((_,i)=>!suffix?'':validAux.map(verb=>auxiliaries[verb][kind][i]+' '+suffix(verb)).join(' / '));
 }
 function future(kind,suffix){
  return auxiliaries.werden[kind].map((form,i)=>suffix?form+' '+suffix(i):'');
 }
 const limit=values=>impersonal==='ja'?values.map((form,i)=>i===2?form:''):values;
 function rows(...columns){
  const fields=columns.map(limit);
  return dictionaryPersons.map((label,j)=>[label,...fields.map(values=>values[j])]);
 }
 const result={
  nonfinite:tableMarkup('不定式与分词',['形式','变位'],[
   ['不定式',lemma],['带 zu 的不定式',separable?prefix+'zu'+bare:'zu '+lemma],
   ['现在分词',lemma==='sein'?'seiend':lemma==='tun'?'tuend':lemma+'d'],['过去分词',participle]]),
  indicative:tableMarkup('直陈式 · Indikativ',['人称','现在时','过去时','现在完成时'],rows(present,simplePast,pair('present',participle&&(()=>participle))))+
   tableMarkup('直陈式 · 复合时态',['人称','过去完成时','第一将来时','第二将来时'],
    rows(pair('past',participle&&(()=>participle)),future('present',()=>lemma),
     future('present',participle&&validAux.length?()=>validAux.map(group=>participle+' '+group).join(' / '):null))),
  subjunctive:tableMarkup('虚拟式 · Konjunktiv',['人称','第一虚拟式','第二虚拟式','第二虚拟式 · 过去'],
   rows(subjI,subjII,pair('subj2',participle&&(()=>participle))))+
   tableMarkup('第一虚拟式 · 复合时态',['人称','完成式','将来式'],
    rows(pair('subj1',participle&&(()=>participle)),future('subj1',()=>lemma))),
  imperative:tableMarkup('命令式 · Imperativ',['人称','变位'],[
   ['du',impersonal==='ja'?'':imperative],['ihr',impersonal==='ja'?'':imperativePlural],
   ['Sie',impersonal==='ja'?'':lemma==='sein'?'seien Sie':separable?bare+' Sie '+prefix:lemma+' Sie']])
 };
 return result;
}
function grammarFor(lemma,article=null){
 const noun=nounGrammars(lemma,article);
 const variants=(article?[]:dictionaryValue(dictionaryVerbs,lemma)||[]).map(parts=>verbParadigm(lemma,parts)).filter(Boolean);
 const verb=variants.map((variant,i)=>(variants.length>1?'<h3>变位形式 '+(i+1)+'</h3>':'')+
  variant.indicative+'<details><summary>虚拟式</summary>'+variant.subjunctive+'</details>'+
  '<details><summary>分词、不定式与命令式</summary>'+variant.nonfinite+variant.imperative+'</details>').join('');
 const current=lookupData[lemma];
 const fallback=!noun&&!verb&&current?.v?.length?tableMarkup('记录中的变位',['形式','变位'],current.v):'';
 if(!noun&&!verb&&!fallback)return '';
 return '<section class="dictionary-card">'+noun+verb+fallback+'<p class="tiny">'+
  (noun?'名词变格依据本地词形表。 ':'')+
  (verb?'动词变位由本地基本形式推导，复合时态按助动词与分词组合。 ':'')+
  '横线为资料暂缺或不适用。</p></section>';
}
function aiGrammar(data){
 if(!data?.forms?.length)return '';
 const words=['Nominativ','Akkusativ','Dativ','Genitiv'];
 const nounRows=words.map((name,i)=>[dictionaryCasesLabels[i],...['Singular','Plural'].map(number=>
  data.forms.find(f=>fold(f.label)===fold(name+' '+number))?.value||'')]);
 if(nounRows.some(row=>row[1]||row[2])){
  return tableMarkup('AI 补充 · 名词变格',['格','单数','复数'],nounRows);
 }
 return tableMarkup('AI 补充词形',['形式','变位'],data.forms.map(f=>[f.label,f.value]));
}
