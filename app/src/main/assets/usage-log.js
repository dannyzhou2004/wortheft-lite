'use strict';
const operationLogKey='wortheft.usageLog.v1';
const operationLogEnabledKey='wortheft.usageLog.enabled.v1';
const operationLogLimit=500;
const operationCodes={
 'app.open':['open'],'nav.tab':['words','training','materials','mine'],
 'study.open':['daily','review','drill','sb','fvg'], 'study.answer':['correct','wrong'],
 'study.action':['hint','skip','slash','next'], 'dictionary.open':['search','lookup'],
 'audio.play':['bundle','offline','ai'], 'audio.error':['bundle','offline','ai'],
 'settings.open':['general','voice','effects','log'], 'settings.voice':['offline','ai'],
 'effects.import':['success','failed'],'log.export':['saved','failed','cancelled']
};
const operationLogOn=()=>localStorage.getItem(operationLogEnabledKey)!=='off';
const validOperation=(type,value)=>Object.hasOwn(operationCodes,type)&&operationCodes[type].includes(value);
function readUsageLog(){
 try{
  const rows=JSON.parse(localStorage.getItem(operationLogKey)||'[]');
  return rows.filter(v=>v&&validOperation(v.event,v.value)&&typeof v.at==='string'&&
   /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v.at)).slice(-operationLogLimit)
   .map(({at,event,value})=>({at,event,value}));
 }catch{return []}
}
function logOperation(event,value){
 if(!operationLogOn()||!validOperation(event,value))return;
 try{
  const rows=readUsageLog();rows.push({at:new Date().toISOString(),event,value});
  localStorage.setItem(operationLogKey,JSON.stringify(rows.slice(-operationLogLimit)));
 }catch{}
}
logOperation('app.open','open');
const loggedButtons={learn:['study.open','daily'],'review-center':['study.open','review'],
 'sb-phrases':['study.open','sb'],'sb-fvg':['study.open','fvg'],search:['dictionary.open','search'],
 hint:['study.action','hint'],kill:['study.action','slash'],'wiki-slash':['study.action','slash'],next:['study.action','next']};
document.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button||button.disabled)return;
 const name=button.id;
 if(Object.hasOwn(loggedButtons,name))logOperation(...loggedButtons[name]);
 else if(button.hasAttribute('data-drill'))logOperation('study.open','drill');
 else if(button.hasAttribute('data-lookup'))logOperation('dictionary.open','lookup');
},true);
function operationLogSettings(){
 const dlg=overlay('操作日志','<label><input class="op-log-toggle" type="checkbox"> 在本机记录操作</label>'+
  '<p class="tiny">保留最近 500 条。导出仅含时间、操作类别和结果。</p><p class="op-log-size"></p>'+
  '<div class="actions"><button class="primary op-log-export">导出 JSON</button><button class="op-log-clear">清空日志</button></div>');
 const status=dlg.querySelector('.message'),toggle=dlg.querySelector('.op-log-toggle');
 const display=()=>{dlg.querySelector('.op-log-size').textContent='本机记录 '+readUsageLog().length+' 条'};
 logOperation('settings.open','log');toggle.checked=operationLogOn();display();
 toggle.onchange=()=>{localStorage.setItem(operationLogEnabledKey,toggle.checked?'on':'off');display()};
 dlg.querySelector('.op-log-clear').onclick=()=>{
  if(window.confirm('清空本机操作日志？')){localStorage.removeItem(operationLogKey);display();status.textContent='日志已清空。'}
 };
 dlg.querySelector('.op-log-export').onclick=()=>{
  const data={schema_version:1,app_version:wortheftVersion,exported_at:new Date().toISOString(),records:readUsageLog()};
  if(!window.WortheftLogs?.save){status.textContent='请在 Android 应用内导出。';return}
  status.textContent='请选择保存位置。';
  window.WortheftLogs.save(JSON.stringify(data,null,2));
 };
}
window.wortheftLogExport=result=>{
 const messages={saved:'日志已保存。',failed:'日志导出失败，请重试。',cancelled:'已取消导出。'};
 if(!Object.hasOwn(messages,result))return;
 logOperation('log.export',result);
 const status=document.querySelector('dialog[open]:has(.op-log-export) .message');
 if(status)status.textContent=messages[result];
};
