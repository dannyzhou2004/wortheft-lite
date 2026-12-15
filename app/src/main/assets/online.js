'use strict';
window.WortheftOnline = (() => {
  const pending = new Map(), defaults = {base:'https://api.openai.com/v1',model:'gpt-4o-mini',jsonMode:true,
    ttsBase:'https://api.openai.com/v1',ttsModel:'',ttsEnabled:false,voice:'alloy',enabled:false,configured:false};
  let seq=0, demoPlayer, speechId;
  function stopSpeech(){
    window.WortheftProvider?.cancelSpeech?.();
    if(demoPlayer)demoPlayer.pause();
    if(speechId)receive(speechId,false,'播放已取消。');
    speechId=null;
  }
  function settings(){
    try {return {...defaults,...JSON.parse(window.ModelSettings.options())};} catch {return {...defaults};}
  }
  function configure(config,key='',voiceKey=''){
    try {return window.ModelSettings.configure(JSON.stringify(config),key,voiceKey) === true;} catch {return false;}
  }
  function hasKey(base,audio=false){try{return window.ModelSettings.hasKey(base,audio)===true;}catch{return false;}}
  function clearKey(base,audio=false){try{return window.ModelSettings.clearFor(base,audio)===true;}catch{return false;}}
  function receive(id,ok,value){
    const req=pending.get(id); if(!req)return;
    pending.delete(id); clearTimeout(req.timer);
    if(ok)req.resolve(value);else req.reject(new Error(String(value)));
  }
  function fixture(query){
    return {schema_version:1,query,lemma:'Lernfenster',part_of_speech:'名词',article:'das',plural:'Lernfenster',
      forms:[],senses:[{meaning:'安排用来学习的一段时间',usage:'演示词条'}],
      collocations:[{de:'ein Lernfenster einplanen',zh:'安排一段学习时间'}],
      examples:[{de:'Am Abend habe ich ein kurzes Lernfenster.',zh:'晚上我有一小段学习时间。'}],
      uncertainty:'本机固定样例，仅演示字段和缓存流程。',word:'Lernfenster',pos:'名词',meaning:'安排用来学习的一段时间',
      source:'本机固定演示 · Lernfenster',demo:true};
  }
  async function browserDemo(type,query,cacheOnly){
    const key='wortheft.demo.v1.'+JSON.stringify([type,query]);
    let cached=false;
    try{cached=localStorage.getItem(key)==='1';}catch{}
    if(cacheOnly&&!cached)throw new Error('本机尚未缓存这个词。');
    if(type==='audio'){
      const sample=query.toLocaleLowerCase('de')==='lernfenster'?'online-demo.wav':
        query==='Am Abend habe ich ein kurzes Lernfenster.'?'online-demo-sentence.wav':null;
      if(!sample)throw new Error('本机语音演示只提供词头和固定例句。');
      if(demoPlayer)demoPlayer.pause();
      demoPlayer=new Audio(sample); await demoPlayer.play();
    }
    try{localStorage.setItem(key,'1');}catch{}
    return type==='word'?{...fixture(query),cached}:{demo:true,cached};
  }
  function request(type,input,options={}){
    const query=String(input??'').trim().normalize('NFC');
    if(type==='audio'&&(!query||query.length>650||/\p{Cc}/u.test(query)))
      return Promise.reject(new Error('录音文本应为 1 至 650 个字符。'));
    if(type==='word'&&!/^[\p{Script=Latin}\p{M}][\p{Script=Latin}\p{M} ’'.-]{0,99}$/u.test(query))
      return Promise.reject(new Error('请输入 1 至 100 个字符的德语词或短语。'));
    const demo=options.demo===true,cacheOnly=options.cacheOnly===true;
    if(!window.WortheftProvider){
      if(demo)return browserDemo(type,query,cacheOnly);
      return Promise.reject(new Error('在线服务需要在 Android 应用内使用。'));
    }
    return new Promise((resolve,reject)=>{
      const id=String(++seq);
      if(type==='audio')speechId=id;
      const waitForAudio=type==='audio'&&options.waitForAudio===true;
      const timer=setTimeout(()=>receive(id,false,'请求超时，请重试。'),waitForAudio?120000:35000);
      pending.set(id,{timer,resolve,reject});
      try{window.WortheftProvider.request(id,type,query,demo,cacheOnly,waitForAudio,options.speed??1);}
      catch{receive(id,false,'服务暂不可用，请重试。');}
    });
  }
  return Object.freeze({settings,configure,hasKey,clearKey,receive,stopSpeech,lookup:(q,o)=>request('word',q,o),speak:(q,o)=>request('audio',q,o)});
})();
