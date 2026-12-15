'use strict';
function hasClip(i){return Boolean(words[i]&&(WortheftPacks.audioFor(words[i])||studySpeechClip(learningHead(i))||(window.WortheftOfflineSpeech&&offlineSpeechAllowed())))}
function cardImage(i){
 const word=words[i],local=WortheftPacks.imageFor(word);
 if(local)return [local.src,local.alt];
 return illustrations[word.w]||[];
}
function refreshPictures(){
 pictureIds.length=0;
 for(const i of ids)if(cardImage(i)[0])pictureIds.push(i);
}
async function stableId(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
}
async function saveAiWord(result){
 const meaning=result.senses.map(v=>v.meaning).join('；');
 const example=result.examples[0],phrase=result.collocations[0];
 if(!example?.de||!phrase?.de)throw Error('收录需要一条搭配和一条例句。请先补齐。');
 if(words.some(x=>x.w===[result.article,result.lemma].filter(Boolean).join(' ')&&x.m===meaning))
  throw Error('词库已经有这一词条。');
 const id='ai.'+await stableId(result.lemma+'\n'+meaning);
 return importRichText(JSON.stringify({format:'wortheft-pack',version:1,packId:id,title:'AI 补充词条',
  source:'AI 生成 · '+result.source,license:'用户确认收录，供个人学习',resources:[],words:[{
   externalId:id,word:[result.article,result.lemma].filter(Boolean).join(' '),lemma:result.lemma,meaning,
   level:'未分级',article:result.article||null,plural:result.plural||null,partOfSpeech:result.part_of_speech||null,
   forms:result.forms,phrase:phrase.de,example:example.de,translation:example.zh,examples:result.examples,
   source:'AI 生成 · '+result.source,license:'用户确认收录，供个人学习'
  }]}));
}
async function importRichText(text){
 if(text.length>12*1024*1024)throw Error('词包超过 12 MiB。');
 let payload=JSON.parse(text.replace(/^\uFEFF/,''));
 if(payload.version===1&&payload.format===undefined&&Array.isArray(payload.words)){
  const fresh=[];
  for(const w of payload.words){
   if(words.some(x=>x.w===w.word&&x.m===w.meaning)||fresh.some(x=>x.word===w.word&&x.meaning===w.meaning))continue;
   fresh.push({...w,translation:w.translation||null,externalId:'legacy.'+await stableId(JSON.stringify([w.word,w.meaning])),
      license:'用户导入，仅供个人学习'});
  }
  if(!fresh.length)return {added:0};
  payload={format:'wortheft-pack',version:1,packId:'legacy.'+await stableId(JSON.stringify(fresh)),
    title:'旧版文本词库',source:'用户导入',license:'用户导入，仅供个人学习',words:fresh,resources:[]};
 }
 const result=await WortheftPacks.importText(JSON.stringify(payload));refreshPictures();return result;
}
function vocabPackMenu(){
 const dlg=overlay('导入词库','<p>请只导入有权使用的文字、图片及录音。词包声明由提供者填写，格式校验无法验证权属。支持 v1 词包及旧版文本 JSON。</p>'+
  '<div class="actions"><button id="pick-pack">选择词包文件</button><button id="demo-pack">导入自编样例</button></div>'+
  '<textarea id="pack-text" rows="5" aria-label="词包 JSON" placeholder="粘贴词包 JSON"></textarea><button id="paste-pack">校验并导入</button>');
 const status=dlg.querySelector('.message');
 const run=async fn=>{
  for(const b of dlg.querySelectorAll('article button'))b.disabled=true;status.textContent='正在校验…';
  try{
   const result=await fn();if(result){refreshPictures();home()}
   status.textContent=result?'已导入 '+result.added+' 条词条。':'已取消';
  }catch(error){status.textContent='导入失败：'+error.message}
  finally{for(const b of dlg.querySelectorAll('article button'))b.disabled=false}
 };
 dlg.querySelector('#pick-pack').onclick=()=>run(()=>WortheftPacks.openPicker());
 dlg.querySelector('#demo-pack').onclick=()=>run(async()=>importRichText(await WortheftPacks.sampleText()));
 dlg.querySelector('#paste-pack').onclick=()=>run(()=>importRichText(dlg.querySelector('#pack-text').value));
}
async function startApp(){
 try{await WortheftPacks.init(words,insertEntries,words.length-baseCount+previewSize)}
 catch{byId('notice').textContent='扩充词包未能加载，内置词库仍可使用。'}
 refreshPictures();render();
}
