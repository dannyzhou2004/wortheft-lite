'use strict';
for(const lemma of Object.keys(meaningReviews)){
 const item=lookupData[lemma];
 if(item)item.cn=reviewedMeanings(lemma);
}
const germanToken=/([\p{Script=Latin}]+(?:[-’'][\p{Script=Latin}]+)*)/gu;
const grammarLabels={n:'名词',v:'动词',adj:'形容词',adv:'副词',pron:'代词',prep:'介词',conj:'连词',num:'数词',int:'感叹词',part:'小品词',art:'冠词'};
const fold=s=>s.normalize('NFC').toLocaleLowerCase('de');
const dictionaryCases=new Map();
for(const term of Object.keys(lookupData)){
 const k=fold(term);
 dictionaryCases.set(k,[...(dictionaryCases.get(k)||[]),term]);
}
function markedToken(word,marked=false,linked=false){
 const text=esc(word),label=marked?'<mark>'+text+'</mark>':text;
 return linked?'<button class="lookup-token" data-lookup="'+text+'">'+label+'</button>':label;
}
function inlineLookup(text){return text.split(germanToken).map((part,i)=>i%2?markedToken(part,false,true):esc(part)).join('')}
function headword(w){return w.split(' — ')[0].replace(/^(der|die|das|sich) /i,'')}
function resolveToken(input){
 const q=input.trim().normalize('NFC'),lower=fold(q);
 const known=Object.hasOwn(lookupData,q)?[q]:dictionaryCases.get(lower)||[];
 const aliases=[...(Object.hasOwn(lookupForms,q)?lookupForms[q]:[]),...(lower!==q&&Object.hasOwn(lookupForms,lower)?lookupForms[lower]:[])];
 const lemmas=new Set([...known,...aliases]);
 const bank=ids.filter(i=>fold(headword(words[i].w))===lower||lemmas.has(headword(words[i].w)));
 if(lemmas.size||bank.length)return {bank,terms:[...lemmas],inferred:false};
 const guesses=new Set();
 const pick=(term,pos)=>{
   for(const name of dictionaryCases.get(term)||[]){
     if(!pos||lookupData[name].p===pos)guesses.add(name);
   }
 };
 for(const suffix of ['en','er','em','es','e','n','s','t','st','te','ten']){
   if(!lower.endsWith(suffix)||lower.length<=suffix.length+2)continue;
   const stem=lower.slice(0,-suffix.length);
   for(const pos of ['n','adj'])pick(stem,pos);
   pick(stem+'en','v');pick(stem+'n','v');
 }
 for(let ix=lower.indexOf('zu',1);ix>=0;ix=lower.indexOf('zu',ix+2)){
  pick(lower.slice(0,ix)+lower.slice(ix+2),'v');
 }
 const inferred=[...guesses].slice(0,5);
 return {bank:[],terms:inferred,inferred:inferred.length>0};
}
function headGrammar(i){
 const word=words[i],head=headword(word.w),d=Object.hasOwn(lookupData,head)?lookupData[head]:null;
 if(d?.p)return grammarLabels[d.p]||'';
 if(word.w.includes(' — '))return '动词';
 if(/^(der|die|das) /.test(word.w))return '名词';
 return '';
}
function tokenLookup(token,anchor,options={}){
 const dlg=document.createElement('dialog');
 dlg.className='token-sheet';dlg.setAttribute('aria-label','查词 '+token);
 const {bank,terms,inferred}=resolveToken(token);
 const candidate=terms[0],primary=candidate?lookupData[candidate]:null;
 dlg.innerHTML='<header class="lookup-card-head"><div class="spread"><h2 lang="de">'+esc(token)+'</h2>'+
  '<div class="lookup-controls">'+
  (dictionaryWordPattern.test(token)?'<button class="lookup-audio" aria-label="播放词条发音">发音</button>':'')+
  '<button class="lookup-star" aria-label="收藏这个词">☆</button><button class="lookup-close" aria-label="关闭查词">×</button></div></div>'+
  '<p class="lookup-speech">'+esc([primary?.ph,grammarLabels[primary?.p]].filter(Boolean).join(' · '))+'</p></header>'+
  '<article><div class="lookup-results" aria-live="polite"></div><div class="lookup-online"></div></article>';
 dlg.querySelector('.lookup-close').onclick=closeOverlay;
 anchor?.classList.add('lookup-selected');
 document.body.append(dlg);dlg.addEventListener('close',()=>{anchor?.classList.remove('lookup-selected');dlg.remove()});
 dlg.addEventListener('click',e=>{
  if(e.target!==dlg)return;
  const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeOverlay();
 });
 const star=dlg.querySelector('.lookup-star');
 function drawStar(){const active=Object.hasOwn(state.lookupStars||{},token);star.textContent=active?'★':'☆';star.setAttribute('aria-pressed',String(active))}
 drawStar();
 star.onclick=()=>{
  state.lookupStars||={};if(Object.hasOwn(state.lookupStars,token))delete state.lookupStars[token];else state.lookupStars[token]=true;
  save();drawStar();
 };
 const audio=dlg.querySelector('.lookup-audio');
 if(audio)audio.onclick=()=>dictionarySpeak(token,dlg.querySelector('.lookup-speech'));
 const body=dlg.querySelector('.lookup-results');
 const variants=terms.slice(0,5).map(term=>{
   const d=lookupData[term],example=d.ex?.find(v=>v.de&&v.de!=='na'),meanings=d.cn?.length?d.cn:d.de||[];
   return '<div class="lookup-result">'+(term!==token?'<h3 lang="de">'+inlineLookup([d.a,term].filter(Boolean).join(' '))+'</h3>':'')+
    '<p class="tiny">'+esc([grammarLabels[d.p]].filter(Boolean).join(' · '))+'</p>'+
    meanings.slice(0,3).map(m=>'<p lang="'+(d.cn?.length?'zh-CN':'de')+'">'+(d.cn?.length?esc(m):inlineLookup(m))+'</p>').join('')+
    (d.pl?'<p class="tiny">复数 '+inlineLookup(d.pl)+'</p>':'')+
    (d.v?.length?'<details><summary>动词变位</summary><dl>'+d.v.map(([name,value])=>'<dt>'+esc(name)+'</dt><dd lang="de">'+inlineLookup(value)+'</dd>').join('')+'</dl></details>':'')+
    (example?'<p lang="de">'+inlineLookup(example.de)+'</p>'+(example.cn?'<p>'+esc(example.cn)+'</p>':''):'')+
    '<small>'+esc(d.src==='grammar'?'内置基础语法释义':'离线德语词典')+'</small></div>';
 }).join('');
 const own=bank.slice(0,3).map(i=>'<div class="lookup-result"><button class="lookup-open" data-word="'+i+'">'+esc(words[i].w)+' ›</button><p>'+esc(words[i].m)+'</p>'+wordBadge(i)+
  (examplesFor(i).length?'<details><summary>德中例句</summary><ol class="word-examples">'+exampleList(i)+'</ol></details>':'')+'</div>').join('');
 body.innerHTML='<h3 class="lookup-section">本地词典</h3>'+((inferred?'<p class="tiny">可能的词形还原</p>':'')+variants+own||
  '<p>离线词典中没有查到“'+esc(token)+'”。</p><form class="lookup-form"><input aria-label="换个词查询"><button>查询</button></form>');
 const form=body.querySelector('form');
 body.querySelectorAll('.lookup-open').forEach(button=>button.onclick=()=>openWord(Number(button.dataset.word)));
 if(form){form.querySelector('input').value=token;form.onsubmit=e=>{
   e.preventDefault();const query=form.querySelector('input').value.trim();if(query){closeOverlay();tokenLookup(query,anchor)}
 }}
 dlg.showModal();
 attachOnlineLookup(dlg,token,{demo:options.demo===true,missing:options.supplement===true||inferred||(!terms.length&&!bank.length)});
 // Keep the starting edge of the popup anchored after content loads. Only a
 // viewport change can move it, for example when the on-screen keyboard opens.
 trackDialogViewport(dlg,(start,height)=>{
  const selected=anchor?.getBoundingClientRect(),margin=Math.min(12,height*.04),end=start+height-margin;
  const maxHeight=height*.68;
  dlg.style.maxHeight=maxHeight+'px';
  const measured=dlg.offsetHeight;
  const anchorVisible=selected&&selected.bottom>=start+margin&&selected.top<=end;
  const above=anchorVisible&&selected.top-10-measured>=start+margin;
  const below=anchorVisible&&!above&&selected.bottom+10+measured<=end;
  const top=above?selected.top-10-measured:below?selected.bottom+10:start+Math.max(margin,(height-measured)/2);
  dlg.style.top=top+'px';
  dlg.style.maxHeight=Math.min(maxHeight,(above?selected.top-10:end)-top)+'px';
  if(!above&&!below){delete dlg.dataset.anchor;return}
  const bounds=dlg.getBoundingClientRect();
  dlg.style.setProperty('--token-arrow',Math.min(bounds.width-18,Math.max(18,selected.left+selected.width/2-bounds.left))+'px');
  dlg.dataset.anchor=above?'above':'below';
 });
}
document.addEventListener('click',e=>{
 const token=e.target.closest('[data-lookup]');
 if(token)tokenLookup(token.dataset.lookup,token);
});
