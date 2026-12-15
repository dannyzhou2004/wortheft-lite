'use strict';
const knownLevels=['C1','B2','C2','B1','A2','A1','自选','未分级'];
const priorityKey='wortheft.priority.v1';
let priority={order:knownLevels.slice(),include:knownLevels.slice(),first:'c1',frequency:'desc',minimum:0};
try{
 const saved=JSON.parse(localStorage.getItem(priorityKey)||'null');
 if(saved&&knownLevels.every(level=>saved.order?.includes(level))&&Array.isArray(saved.include))
  priority={...priority,...saved};
}catch{}
const levelsOf=i=>words[i].l.split(' / ').map(l=>knownLevels.includes(l)?l:'未分级');
const timesOf=i=>words[i].f??null;
function wordBadge(i){
 const level=levelsOf(i).join(' / '),count=timesOf(i);
 if(count===null&&level==='未分级')return '';
 return '<small class="word-meta">'+esc(level)+' · '+(count===null?'次数未核实':'题库 '+count+' 次')+'</small>';
}
function levelRank(i,p=priority){
 return Math.min(...levelsOf(i).filter(level=>p.include.includes(level)).map(level=>p.order.indexOf(level)),p.order.length);
}
function prioritySort(ids,p=priority){
 const rank=i=>p.first==='c1'?Number(!p.include.includes('C1')||!levelsOf(i).includes('C1')):levelRank(i,p);
 const compareLevel=(a,b)=>rank(a)-rank(b);
 function compareFrequency(a,b){
  const n=timesOf(a),m=timesOf(b);
  if(n===null||m===null)return Number(n===null)-Number(m===null);
  return p.frequency==='asc'?n-m:m-n;
 }
 return ids.slice().sort((a,b)=>(p.first==='frequency'?compareFrequency(a,b)||compareLevel(a,b):compareLevel(a,b)||compareFrequency(a,b))||a-b);
}
function prioritizedNew(ids){
 return prioritySort(ids.filter(i=>levelsOf(i).some(l=>priority.include.includes(l))&&
   (priority.minimum===0||(timesOf(i)??-1)>=priority.minimum)));
}
function settingsMenu(){
 logOperation('settings.open','general');
 const dlg=overlay('设置','<div class="wordlist"><button class="word-settings">词库设置 ›</button><button class="study-settings">学习设置 ›</button><button class="speech-settings">发音设置 ›</button><button class="effect-pack-settings">反馈音效包 ›</button><button class="op-log-settings">操作日志 ›</button><button class="privacy-notes">联网与隐私 ›</button><button class="content-notes">内容与许可 ›</button><button class="release-settings">版本更新日志 ›</button></div><p class="tiny">Wortheft Lite · '+esc(wortheftVersion)+'</p>');
 dlg.classList.add('settings-root');
 dlg.querySelector('.speech-settings').onclick=speechSettings;
 dlg.querySelector('.effect-pack-settings').onclick=effectPackSettings;
 dlg.querySelector('.op-log-settings').onclick=operationLogSettings;
 dlg.querySelector('.word-settings').onclick=wordSettings;
 dlg.querySelector('.study-settings').onclick=studySettings;
 dlg.querySelector('.privacy-notes').onclick=showNetworkPrivacy;
 dlg.querySelector('.content-notes').onclick=()=>{
  const notes=overlay('内容与许可','<p>Wortheft Lite 是独立的德语练习工具，与考试机构、词典出版商或其他学习应用无隶属关系。</p>'+
   '<p>日常德语和训练资料为自编练习。分级只供选题参考。AI 补充应自行核对，个人导入的许可由提供者声明。</p>'+
   '<p>语音模型为 Supertone Supertonic 3，使用和分发须遵守 OpenRAIL-M 第 5 条及附件 A。</p>'+
   '<p style="overflow-wrap:anywhere">本程序源代码以 GNU AGPL-3.0 发布，Copyright 2026 DannyZhou2004。源代码：https://github.com/dannyzhou2004/wortheft-lite</p>'+
   '<details><summary>本程序许可全文</summary><pre class="agpl-license-text" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:.8rem"></pre></details>'+
   '<details><summary>模型许可全文</summary><pre class="speech-license-text"></pre></details>'+
   '<p>Sherpa-ONNX 和 Kotlin 使用 Apache-2.0，ONNX Runtime 使用 MIT 许可。完整声明随 APK 收录在 assets/local-tts 目录。</p>');
  if(typeof gradedAttribution==='string'){
   const source=document.createElement('details');
   source.innerHTML='<summary>分级词库来源与许可</summary><pre></pre>';
   source.querySelector('pre').textContent=gradedAttribution;
   notes.querySelector('article').prepend(source);
  }
  notes.querySelector('.agpl-license-text').textContent=typeof agplLicenseText==='string'&&agplLicenseText||'完整许可见 https://www.gnu.org/licenses/agpl-3.0.txt';
  notes.querySelector('.speech-license-text').textContent=typeof supertonicLicenseText==='string'&&supertonicLicenseText||'完整许可随 Android 应用提供。';
 };
 dlg.querySelector('.release-settings').onclick=()=>showReleaseNotes();
}
function wordSettings(){
 const draft={...priority,order:priority.order.slice(),include:priority.include.slice()};
 const dlg=overlay('词库设置',
  '<p>只影响新词的挑选与顺序。未完成的错词会优先返回学习，已到期的复习仍会显示。</p>'+
  '<label>主要排序<select class="first"><option value="c1">C1 优先，其余按频率</option><option value="level">按自定义级别，再按频率</option><option value="frequency">先按频率，再按级别</option></select></label>'+
  '<label>频率顺序<select class="direction"><option value="desc">高频在前</option><option value="asc">低频在前</option></select></label>'+
  '<label>最低题库次数<input class="minimum" type="number" min="0" max="99999" step="1" inputmode="numeric"></label>'+
  '<h3>新学范围与级别优先级</h3><div class="priority-levels"></div>'+
  '<p class="tiny">勾选可加入新学。上下箭头可以调换级别顺序。最低次数设为 0 时也包含次数待核实的词。</p>'+
  '<div class="actions"><button class="save-priority primary">保存</button><button class="default-priority">恢复默认</button></div>');
 const levels=dlg.querySelector('.priority-levels'),first=dlg.querySelector('.first'),direction=dlg.querySelector('.direction'),minimum=dlg.querySelector('.minimum'),status=dlg.querySelector('.message');
 function draw(){
  first.value=draft.first;direction.value=draft.frequency;minimum.value=draft.minimum;
  levels.innerHTML=draft.order.map((level,i)=>'<div class="priority-row"><label><input type="checkbox" data-index="'+i+'" '+(draft.include.includes(level)?'checked':'')+'> '+esc(level)+'</label>'+
   '<button data-shift="-1" data-index="'+i+'" aria-label="上移 '+esc(level)+'" '+(i===0?'disabled':'')+'>↑</button>'+
   '<button data-shift="1" data-index="'+i+'" aria-label="下移 '+esc(level)+'" '+(i===draft.order.length-1?'disabled':'')+'>↓</button></div>').join('');
  levels.querySelectorAll('input').forEach(input=>input.onchange=()=>{
   const level=draft.order[Number(input.dataset.index)];
   draft.include=input.checked?[...draft.include,level]:draft.include.filter(l=>l!==level);
  });
  levels.querySelectorAll('button').forEach(b=>b.onclick=()=>{
   const i=Number(b.dataset.index),j=i+Number(b.dataset.shift);
   [draft.order[i],draft.order[j]]=[draft.order[j],draft.order[i]];draw();
   levels.querySelector('[data-index="'+j+'"][data-shift="'+b.dataset.shift+'"]')?.focus();
  });
 }
 first.onchange=()=>draft.first=first.value;
 direction.onchange=()=>draft.frequency=direction.value;
 minimum.oninput=()=>draft.minimum=minimum.valueAsNumber;
 dlg.querySelector('.default-priority').onclick=()=>{Object.assign(draft,{order:knownLevels.slice(),include:knownLevels.slice(),first:'c1',frequency:'desc',minimum:0});draw()};
 dlg.querySelector('.save-priority').onclick=()=>{
  if(!draft.include.length){status.textContent='请至少选一个级别。';return}
  if(!Number.isInteger(draft.minimum)||draft.minimum<0||draft.minimum>99999){status.textContent='最低次数请输入 0 至 99999 的整数。';return}
  try{localStorage.setItem(priorityKey,JSON.stringify(draft));priority=draft;status.textContent='词库设置已保存。';home()}
  catch{status.textContent='保存失败。'}
 };
 draw();
}

function showNetworkPrivacy(){
 const dlg=overlay('联网与隐私',
  '<section style="overflow-wrap:anywhere;line-height:1.55">'+
  '<h3>离线也能学习</h3><p>联网补词和 AI 语音默认关闭。无需填写密钥即可使用内置词书和录音。只有你配置 API 密钥并启用相应功能后，才会向所选服务发出请求。</p>'+
  '<h3>会发送什么</h3><p>联网补词会发送待查询的词或你输入的文本。启用后，本地未收录的词可能自动发送。AI 语音会发送需要朗读的单词、例句或输入文本。请求还包含模型、语音参数等必要信息。不会发送学习记录、打卡数据或整个词本。</p>'+
  '<h3>发给谁</h3><p>以下是可选地址。实际请求只发往你为相应功能选择的服务。自定义接口使用你填写的 HTTPS 地址，保存前请核对域名。代理服务可能转交上游模型处理。百炼语音还会从阿里云 OSS 的临时地址下载录音，不向下载地址发送 API 密钥。</p>'+
  '<ul><li>OpenAI · api.openai.com</li><li>DeepSeek · api.deepseek.com</li><li>Mistral · api.mistral.ai</li>'+
  '<li>月之暗面 · api.moonshot.cn</li><li>阿里云百炼（北京）· dashscope.aliyuncs.com</li>'+
  '<li>阿里云百炼（新加坡）· dashscope-intl.aliyuncs.com</li><li>Google Gemini · generativelanguage.googleapis.com</li>'+
  '<li>OpenRouter · openrouter.ai</li><li>火山引擎 · openspeech.bytedance.com</li></ul>'+
  '<h3>密钥和缓存</h3><p>API 密钥仅保存在本机。调用时会通过 HTTPS 发给所选服务用于身份验证。本项目没有中转服务器，不接收你的密钥。服务商可获得 IP 地址，其保存期限和处理地点取决于该服务的政策。请勿提交敏感信息。</p>'+
  '<h3>如何关闭</h3><p>在联网补词设置里关闭相应功能并保存，也可分别清除词典和语音密钥。关闭后已缓存的释义和录音仍留在本机。清除应用存储会同时删除缓存、学习进度和本机导入内容。</p></section>');
 dlg.classList.add('network-privacy');
}
