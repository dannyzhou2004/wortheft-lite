'use strict';
let resourceTab='口语主题';
let resourceQuery='';
let resourceLimit=15;
const resourceTabs=['口语主题','通用论点','Zitat','Präsentation','作文论点'];
function resourceAudio(text){
 if(!text?.trim())return '';
 return '<button data-resource-speech="'+esc(text)+'">朗读</button><span class="speech-status" role="status"></span>';
}
function resourceBilingual(de,zh){
 return '<p lang="de">'+inlineLookup(de)+'</p>'+(zh?'<p class="tiny">'+esc(zh)+'</p>':'')+resourceAudio(de);
}
function resourceCard(title,body){
 return '<details class="resource-card"><summary>'+esc(title)+'</summary>'+body+'</details>';
}
function studyResourceItems(){
 switch(resourceTab){
  case '口语主题':return speakingMaterials.themes.map(v=>[v.join(' '),
   resourceCard(v[1]+' · '+v[2],'<p>'+esc(v[3])+'</p>'+
    '<h3>论点</h3>'+resourceBilingual(v[4],v[5])+'<h3>例证</h3>'+resourceBilingual(v[6],v[7])+
    '<h3>互动追问</h3>'+resourceBilingual(v[8],v[9])+'<p class="tiny">相关论点 '+esc(v[10])+' · '+esc(v[11])+'</p>')]);
  case '通用论点':return speakingMaterials.modules.map(v=>[v.join(' '),
   resourceCard(v[0]+' '+v[1],resourceBilingual(v[2],v[3])+resourceBilingual(v[4],v[5])+
    resourceBilingual(v[6],v[7])+resourceBilingual(v[8],v[9])+'<p class="tiny">'+esc(v[10])+'</p>')]);
  case 'Zitat':return speakingMaterials.quotes.map(v=>[[v.raw,v.zh,v.interpretation,v.id,v.theme].join(' '),
   resourceCard(v.id+' '+v.raw,resourceBilingual(v.raw,v.zh)+resourceBilingual(v.interpretation,v.boundary)+
    '<p class="tiny">论点 '+esc(v.modules.join('、'))+' · '+esc(v.source)+(v.page?' 第 '+esc(v.page)+' 页':'')+
    (v.source_issue?' · 原文待核对':'')+'</p>')]);
  case 'Präsentation':return speakingMaterials.present.map(v=>[[v.raw,v.zh,v.id,v.theme].join(' '),
   resourceCard(v.id+' '+v.zh,resourceBilingual(v.raw,v.zh)+
    '<p class="tiny">主题 '+esc(v.theme)+' · '+esc(v.source)+(v.page?' 第 '+esc(v.page)+' 页':'')+'</p>')]);
  default:return topics.map(v=>[JSON.stringify(v),
   resourceCard(v.name+' · '+v.title,resourceBilingual(v.question,'')+
    '<h3>立场与限制</h3><p>'+esc(v.angles)+'</p><h3>论证示例</h3>'+resourceBilingual(v.sample,'')+
    '<h3>搭配与句型</h3>'+v.words.map(([zh,de,example,grammar])=>
      '<p><b>'+inlineLookup(de)+'</b> · '+esc(zh)+'</p>'+resourceAudio(de)+resourceBilingual(example,grammar)).join(''))]);
 }
}
function resourcesPane(){
 return row('口语与写作练习',
  '<div class="resource-tabs">'+resourceTabs.map(t=>'<button data-resource-tab="'+esc(t)+'" aria-pressed="'+(resourceTab===t)+'">'+esc(t)+'</button>').join('')+'</div>'+
  '<input id="resource-query" class="searchbox" type="search" aria-label="搜索资料" placeholder="输入中文、德语或编号" value="'+esc(resourceQuery)+'">'+
  '<div id="resource-results"></div><button id="resource-more">显示更多</button>'+
  '<p class="tiny">Wortheft Lite 自编练习。</p>');
}
function bindResources(){
 if(!byId('resource-query'))return;
 const rows=studyResourceItems(),input=byId('resource-query'),results=byId('resource-results'),more=byId('resource-more');
 function list(){
  const q=fold(resourceQuery.trim()),matches=rows.filter(([t])=>!q||fold(t).includes(q));
  results.innerHTML=matches.slice(0,resourceLimit).map(([,html])=>html).join('')||'<p class="tiny">未找到匹配资料。</p>';
  more.hidden=matches.length<=resourceLimit;
 }
 input.oninput=()=>{resourceQuery=input.value;resourceLimit=15;list()};
 results.onclick=event=>{
  const button=event.target.closest('[data-resource-speech]');
  if(button)speakGermanSample(button.dataset.resourceSpeech,button.nextElementSibling,{live:true,forceOffline:true,allowLong:true});
 };
 more.onclick=()=>{resourceLimit+=15;list()};
 view.querySelectorAll('[data-resource-tab]').forEach(b=>b.onclick=()=>{
  resourceTab=b.dataset.resourceTab;resourceQuery='';resourceLimit=15;home();
 });list();
}
