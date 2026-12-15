// Browser playback shares Android's text index. No native bridge or remote TTS.
const webPlayer=(()=>{
 let context, current, generation=0, finish
 function unlock(){
   context??=new (window.AudioContext||window.webkitAudioContext)()
   if(context.state!=='running')context.resume().catch(()=>{})
   return context
 }
 for(const name of ['click','keydown','touchend'])document.addEventListener(name,unlock,true)
 function cancel(){
   generation++
   current?.stop()
   current=null
   finish?.()
 }
 async function start(data,rate=1){
   const ctx=unlock()
   const buffer=await ctx.decodeAudioData(typeof data==='string'?Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer:data)
   if(ctx.state!=='running')await Promise.race([ctx.resume(),new Promise(r=>setTimeout(r,500))])
   if(ctx.state!=='running')throw Error('请点一下播放按钮开启声音')
   const source=ctx.createBufferSource()
   source.buffer=buffer
   source.playbackRate.value=rate
   source.connect(ctx.destination)
   return source
 }
 window.WortheftSound={cue:id=>{if(webEffects[id])start(webEffects[id]).then(s=>s.start()).catch(()=>{})}}
 async function play(id,options){
   cancel()
   const seq=generation
   const embedded=document.getElementById('clip-'+id)
   const data=embedded?embedded.textContent:await fetch('audio/'+id+'.mp3').then(r=>{
     if(!r.ok)throw Error('录音未加载，请联网重试')
     return r.arrayBuffer()
   })
   const src=await start(data,options.speed??1)
   if(seq!==generation)throw Error('已停止播放')
   current=src
   const ended=new Promise(resolve=>{finish=src.onended=()=>{
      if(current===src){current=null;finish=null}
      resolve()
   }})
   src.start()
   if(options.waitForAudio)await ended
   return {packed:true,offline:true}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
 return {play,cancel}
})()
function webHelp(){
 overlay('Wortheft Lite · 网页版','<p>点读词头和例句可播放预录音频。听不到时请检查媒体音量，再点一次播放。未收录的文本暂不合成。</p><p>学习进度和导入词书保存在当前浏览器。请使用固定网址或文件路径，避免无痕模式和清理网站数据。</p><p>网页版不连接 AI 服务，无需填写密钥。</p><a href="Wortheft-Lite-web-source.zip" download>下载网页版源码与许可</a>')
}
speechSettings=providerMenu=showNetworkPrivacy=webHelp
readGermanSpeech=readGermanGenerated=(text,opts={})=>{
 const clip=studySpeechClip(text)
 return clip?webPlayer.play(clip[0],opts):Promise.reject(Error('此内容暂无预录音频'))
}
