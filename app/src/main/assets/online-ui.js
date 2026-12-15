'use strict';
const lookupProviders={
 openai:{label:'OpenAI',base:'https://api.openai.com/v1',models:['gpt-4o-mini'],json:true},
 deepseek:{label:'DeepSeek',base:'https://api.deepseek.com',models:['deepseek-flash','deepseek-v4-pro'],json:true},
 mistral:{label:'Mistral AI',base:'https://api.mistral.ai/openai/v1',models:['mistral-small-latest','mistral-large-latest'],json:true},
 gemini:{label:'Google Gemini',base:'https://generativelanguage.googleapis.com/v1beta/openai',models:['gemini-4-hydrogen'],json:false},
 kimi:{label:'Kimi（月之暗面）',base:'https://api.moonshot.cn/v1',models:['kimi-k2.6','kimi-k3.1-pro'],json:true},
 openrouter:{label:'OpenRouter',base:'https://openrouter.ai/api/v1',models:['openai/gpt-4o-mini'],json:true},
 custom:{label:'自定义兼容接口',base:'',models:[],json:true}
};
const speechProviders={
 aliyun:{label:'阿里云百炼 · 北京',base:'https://dashscope.aliyuncs.com/api/v1',model:'qwen3-tts-flash',voice:'Cherry'},
 aliyunInternational:{label:'阿里云百炼 · 新加坡',base:'https://dashscope-intl.aliyuncs.com/api/v1',model:'qwen3-tts-flash',voice:'Cherry'},
 doubao:{label:'火山引擎豆包 · Stella',base:'https://openspeech.bytedance.com',model:'seed-tts-2.0',voice:'de_female_bv081_uranus_bigtts'},
 custom:{label:'自定义兼容接口'}
};
function providerMenu(){
 const api=window.WortheftOnline,settings=api.settings();
 const options=Object.entries(lookupProviders).map(([id,p])=>'<option value="'+id+'">'+p.label+'</option>').join('');
 const dlg=overlay('联网补词设置','<p>离线词典优先。启用后，查不到的词会自动发送给所选服务补全。</p><button type="button" class="privacy-info">联网与隐私</button>'+
  '<label><input id="ai-enabled" type="checkbox"> 允许联网补词</label>'+
  '<label>服务提供商<select id="ai-provider">'+options+'</select></label>'+
  '<label>API 基址<input id="ai-base" type="url" autocomplete="off"></label>'+
  '<label>词典模型<input id="ai-model" type="text" list="ai-models" autocomplete="off"><datalist id="ai-models"></datalist></label>'+
  '<label>接口返回参数<select id="ai-json"><option value="object">JSON 模式</option><option value="prompt">用提示词要求 JSON</option></select></label>'+
  '<p class="tiny">两种方式均校验词条格式 v1，包含词头、语法、释义、搭配、德中例句和不确定性。</p>'+
  '<input id="ai-key" type="password" maxlength="4096" autocomplete="off" aria-label="新的 API 密钥" placeholder="API 密钥">'+
  '<div class="spread"><p id="ai-key-status"></p><button id="ai-clear">清除词典密钥</button></div>'+
  '<details id="ai-voice-settings"><summary>语音服务（选填）</summary>'+
  '<label><input id="ai-tts-enabled" type="checkbox"> 允许在线朗读</label>'+
  '<label>语音预设<select id="ai-tts-preset">'+Object.entries(speechProviders).map(([id,p])=>'<option value="'+id+'">'+p.label+'</option>').join('')+'</select></label>'+
  '<label>语音 API 基址<input id="ai-tts-base" type="url" autocomplete="off"></label>'+
  '<label>语音模型<input id="ai-tts" type="text" autocomplete="off" placeholder="留空时不请求语音服务"></label>'+
  '<label>语音音色<input id="ai-voice" type="text" autocomplete="off"></label>'+
  '<input id="ai-tts-key" type="password" maxlength="4096" autocomplete="off" aria-label="语音 API 密钥" placeholder="语音 API 密钥">'+
  '<div class="spread"><p id="ai-tts-status"></p><button id="ai-tts-clear">清除语音密钥</button></div><button id="ai-tts-test">试听已保存的语音</button></details>'+
  '<div class="actions"><button id="ai-save">保存</button><button id="ai-demo">运行离线演示</button></div>');
 dlg.classList.add('provider-sheet');
 dlg.querySelector('.privacy-info').onclick=showNetworkPrivacy;
 const field=id=>dlg.querySelector('#'+id),status=dlg.querySelector('.message');
 const provider=field('ai-provider'),base=field('ai-base'),voiceBase=field('ai-tts-base');
 const known=Object.keys(lookupProviders).find(id=>lookupProviders[id].base===settings.base);
 function update(){
  const textSaved=api.hasKey(base.value),voiceSaved=api.hasKey(voiceBase.value,true);
  field('ai-key-status').textContent=textSaved?'该地址的密钥已加密保存':'尚未保存该地址的密钥';
  field('ai-tts-status').textContent=voiceSaved?'语音密钥已加密保存':
   textSaved&&base.value===voiceBase.value?'可使用同一地址的词典密钥':'尚未保存语音密钥';
 }
 const drafts=new Map();
 let activeProvider=known||'custom';
 function models(){
  field('ai-models').innerHTML=lookupProviders[provider.value].models.map(m=>'<option value="'+m+'"></option>').join('');
 }
 provider.value=activeProvider;
 field('ai-enabled').checked=settings.enabled;
 field('ai-tts-enabled').checked=settings.ttsEnabled;
 let enabledChanged=false;
 field('ai-enabled').onchange=()=>{enabledChanged=true};
 field('ai-key').oninput=()=>{if(!enabledChanged&&field('ai-key').value.trim())field('ai-enabled').checked=true};
 for(const [id,k] of [['ai-base','base'],['ai-model','model'],['ai-tts-base','ttsBase'],['ai-tts','ttsModel'],['ai-voice','voice']])field(id).value=settings[k];
 const voicePreset=field('ai-tts-preset');
 voicePreset.value=Object.keys(speechProviders).find(id=>speechProviders[id].base===settings.ttsBase)||'custom';
 voicePreset.onchange=()=>{
  const preset=speechProviders[voicePreset.value];
  if(preset.base){
   voiceBase.value=preset.base;field('ai-tts').value=preset.model;field('ai-voice').value=preset.voice;
   field('ai-tts-key').value='';update();
  }
 };
 field('ai-json').value=settings.jsonMode?'object':'prompt';models();
 provider.onchange=()=>{
  drafts.set(activeProvider,{base:base.value,model:field('ai-model').value,json:field('ai-json').value==='object'});
  activeProvider=provider.value;
  const preset=lookupProviders[activeProvider],draft=drafts.get(activeProvider)||{...preset,model:preset.models[0]||''};
  base.value=draft.base;field('ai-model').value=draft.model;field('ai-json').value=draft.json?'object':'prompt';
  field('ai-key').value='';models();update();
 };
 base.oninput=()=>{field('ai-key').value='';update()};
 voiceBase.oninput=()=>{field('ai-tts-key').value='';update()};
 field('ai-save').onclick=()=>{
  const ok=api.configure({enabled:field('ai-enabled').checked,base:base.value.trim(),model:field('ai-model').value.trim(),
   jsonMode:field('ai-json').value==='object',ttsEnabled:field('ai-tts-enabled').checked,ttsBase:voiceBase.value.trim(),ttsModel:field('ai-tts').value.trim(),
   voice:field('ai-voice').value.trim()},field('ai-key').value,field('ai-tts-key').value);
  if(ok){field('ai-key').value='';field('ai-tts-key').value=''}
  status.textContent=ok?'设置已保存':'保存失败。请检查 HTTPS 基址、模型与密钥。';update();
 };
 function clear(audio){
  if(!confirm(audio?'清除当前语音服务的本机密钥？下次联网朗读可能需要重新填写。':'清除当前词典服务的本机密钥？下次联网查词需要重新填写。'))return;
  const ok=api.clearKey((audio?voiceBase:base).value,audio);
  field(audio?'ai-tts-key':'ai-key').value='';
  if(ok&&!audio&&base.value===api.settings().base)field('ai-enabled').checked=false;
  status.textContent=ok?'密钥已清除':'清除失败';update();
 }
 field('ai-clear').onclick=()=>clear(false);
 field('ai-tts-clear').onclick=()=>clear(true);
 field('ai-tts-test').onclick=async()=>{
  const btn=field('ai-tts-test');btn.disabled=true;status.textContent='正在准备试听…';
  try{await api.speak('Heute stehen wir früh auf und fahren zur Universität.');status.textContent='已启动整句播放'}
  catch(error){status.textContent=error.message}
  finally{btn.disabled=false}
 };
 field('ai-demo').onclick=()=>tokenLookup('Lernfenster',null,{demo:true});update();
}
function attachOnlineLookup(dlg,token,{demo=false,missing=false,onResult=null}={}){
 const api=window.WortheftOnline,region=dlg.querySelector('.lookup-online'),settings=api.settings();
 let result,sequence=0;
 const allowRequest=(settings.enabled&&settings.configured)||demo;
 region.innerHTML='<div class="online-entries"></div><p class="tiny online-lookup-status" role="status"></p>'+
   (allowRequest?'<button class="online-request">'+(demo?'载入模拟补充':'联网补词')+'</button>':'');
 const resultArea=region.querySelector('.online-entries'),status=region.querySelector('.online-lookup-status'),button=region.querySelector('.online-request');
 function show(value){
  result=value;
  const pairs=(rows)=>rows.map(v=>'<p lang="de">'+inlineLookup(v.de)+'</p><p>'+esc(v.zh)+'</p>').join('');
  const examples=demo?pairs(value.examples):value.examples.map(v=>
   '<div class="ai-example"><p lang="de">'+inlineLookup(v.de)+'</p><p>'+esc(v.zh)+'</p>'+speechMarkup(v.de,'朗读例句')+'</div>').join('');
  resultArea.innerHTML='<section class="ai-result"><h3>'+(value.demo?'AI 补充 · 本机演示':'AI 补充')+'</h3>'+
   '<div class="ai-headline"><p><b lang="de">'+inlineLookup([value.article,value.lemma].filter(Boolean).join(' '))+'</b> '+esc(value.part_of_speech||'')+'</p>'+
    '<button class="ai-word-audio">生成或播放词头</button></div>'+
   (value.plural?'<p class="tiny">复数 '+inlineLookup(value.plural)+'</p>':'')+
   value.senses.map(v=>'<p>'+esc(v.meaning)+(v.usage?' · '+esc(v.usage):'')+'</p>').join('')+
   (value.forms.length?'<details><summary>变位</summary>'+value.forms.map(v=>'<p>'+esc(v.label)+'　'+inlineLookup(v.value)+'</p>').join('')+'</details>':'')+
   (value.collocations.length?'<details><summary>搭配</summary>'+pairs(value.collocations)+'</details>':'')+
   (value.examples.length?'<details'+(demo?'':' open')+'><summary>例句</summary>'+examples+'</details>':'')+
   '<p class="tiny">'+esc(value.source)+(value.cached?' · 已缓存':'')+(value.uncertainty?' · '+esc(value.uncertainty):'')+'</p>'+
   '<div class="actions">'+(demo&&value.examples.length?'<button class="ai-example-audio">播放演示例句</button>':'')+
   (demo?'':'<button class="ai-import">确认收录</button>')+'</div></section>';
  resultArea.querySelector('.ai-headline').after(status);
  function bindSound(selector,text){
   const b=resultArea.querySelector(selector);if(!b)return;
   b.onclick=async()=>{
    if(!studySpeechClip(text)&&window.WortheftOfflineSpeech&&selectedVoice()==='default'&&!offlineSpeechAllowed()){
     offlineSpeechLicense(()=>b.click());return;
    }
    stopSentence();const generation=speechGeneration;b.disabled=true;status.textContent='正在读取或生成录音…';
    try{
     const info=await readGermanSpeech(text,{forceOffline:true});
     if(generation!==speechGeneration)return;
     logOperation('audio.play',info.packed?'bundle':'offline');
     b.textContent=selector.includes('example')?'播放第一条例句':'播放词头';
     status.textContent=speechPlaybackLabel(info);
    }
    catch(error){
     if(generation!==speechGeneration)return;
     logOperation('audio.error',studySpeechClip(text)?'bundle':'offline');
     status.textContent=error.message;
    }
    finally{b.disabled=false}
   };
  }
  bindSound('.ai-word-audio',value.lemma);
  bindSound('.ai-example-audio',value.examples[0]?.de);
  const imp=resultArea.querySelector('.ai-import');
  if(imp)imp.onclick=async()=>{
   if(!window.confirm('收录此 AI 词条？建议先核对释义与例句。'))return;
   imp.disabled=true;
   try{
    await saveAiWord(result);
    if(dlg.open){
     status.textContent='已收录到本机词库';
     imp.textContent='已收录';
    }
    const q=byId('q');
    if(q&&byId('matches'))byId('matches').innerHTML=results(q.value);
   }
   catch(error){status.textContent=error.message;imp.disabled=false}
  };
  onResult?.(value);
 }
 async function request(cacheOnly){
  const n=++sequence;
  if(!cacheOnly){button.disabled=true;status.textContent='正在补充词条…'}
  try{
   const value=await api.lookup(token,{demo,cacheOnly});
   if(!dlg.open||!resultArea.isConnected||n!==sequence)return false;
   show(value);status.textContent='';if(button)button.textContent=demo?'重载演示':'重新查询';
   return true;
  }catch(error){
   if(!cacheOnly&&dlg.open&&n===sequence){status.textContent=error.message;button.textContent='重试'}
   return false;
  }finally{if(!cacheOnly)button.disabled=false}
 }
 if(button)button.onclick=()=>request(false);
 request(true).then(found=>{
  if(!found&&allowRequest&&missing&&!demo&&dlg.open&&resultArea.isConnected&&sequence===1)request(false);
 });
}
