import fs from 'node:fs'; import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';import http from 'node:http';import assert from 'node:assert/strict';
const delay=t=>new Promise(r=>setTimeout(r,t)),profile=fs.mkdtempSync(path.join(os.tmpdir(),'greenQA-'));
let app,chrome,ws,serial=0;const cb=new Map();
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
const server=http.createServer((req,res)=>{
 let name=req.url.slice(1)||'index.html'
 if(!/^(index\.html|audio\/\d+\.mp3)$/.test(name)){res.writeHead(404).end();return}
 res.setHeader('content-type',name.endsWith('.html')?'text/html;charset=utf-8':'audio/mpeg')
 fs.createReadStream(profile+'/site/'+name).pipe(res)
})
const call=(method,params={})=>new Promise((resolve,reject)=>{let id=++serial;cb.set(id,m=>m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result));ws.send(JSON.stringify({id,method,params}))});
const ev=async expression=>{let r=await call('Runtime.evaluate',{expression,returnByValue:true,userGesture:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value};
const tap=async s=>{let q='document.querySelector('+JSON.stringify(s)+')';for(let t=0;t<45&&!await ev('!!'+q);t++)await delay(100);if(!await ev('!!'+q))throw Error(s+await ev('document.body.innerText.slice(-400)'));await ev(q+'.click()');await delay(90)};

const count=()=>ev('(()=>{let r=state.round;return [roundProgress(r).newCount,roundProgress(r).reviewCount,ids.filter(hasLearned).length]})()');
try{
execFileSync('python',['-m','zipfile','-e','dist/Wortheft-Lite-web.zip',profile+'/site'])
await new Promise(r=>server.listen(0,'127.0.0.1',r));
chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-background-networking','--no-first-run','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
for(let i=0;i<80&&!fs.existsSync(profile+'/DevToolsActivePort');i++)await delay(150);
let port=parseInt(fs.readFileSync(profile+'/DevToolsActivePort','utf8'));
let tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
ws=new WebSocket(tabs.find(v=>v.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
ws.onmessage=({data})=>{let m=JSON.parse(data);if(m.id){cb.get(m.id)?.(m);cb.delete(m.id)}else if(m.method==='Runtime.exceptionThrown')console.log('JS error',m.params.exceptionDetails.exception?.description)};
await call('Emulation.setFocusEmulationEnabled',{enabled:true});await call('Runtime.enable');await call('Network.enable');await call('Network.setCacheDisabled',{cacheDisabled:true});
for(const width of [390,1366]){
 await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<600})
 await call('Page.navigate',{url:width===390?'http://127.0.0.1:'+server.address().port:pathToFileURL(path.resolve('dist/Wortheft-Lite.html')).href})
 await delay(950)
 console.log(width,await ev('document.body.innerText.slice(-160)'))
 await tap('.accept-credit');await tap('#start-selected-book');await delay(600)
 console.log(await ev('[words.length,document.documentElement.scrollWidth,document.body.innerText.slice(0,200)]'))
 assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth'))
 await ev('window.starts=[];const begin=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){starts.push(this.buffer.duration);return begin.apply(this,args)}')
 await tap('#learn')
 if(await ev("!!document.querySelector('#confirm-plan')"))await tap('#confirm-plan')
 await delay(600)
 console.log(await ev('[starts,document.body.innerText.slice(-180)]'))
 await ev('readGermanSpeech(studySpeechClips[0][0],{waitForAudio:true})')
 assert.ok(await ev('starts.length>0'))
 const answer=async good=>{await ev('(()=>{let r=state.round,i=r.queue[r.pos],k=r.choices.findIndex(x=>(x===i)==='+good+');document.querySelectorAll(".choices button")[k].click()})()');await delay(good?620:80)}
 const count=()=>ev('(()=>{let r=state.round;return [roundProgress(r).newCount,roundProgress(r).reviewCount,ids.filter(hasLearned).length]})()')
 assert.ok(await ev('starts.some(t=>t>1)'))
 await answer(false);assert.deepEqual(await count(),[10,0,0])
 await answer(true);assert.deepEqual(await count(),[10,0,0])
 assert.ok(await ev('document.body.innerText.includes("例句")'))
 await tap('#next');assert.deepEqual(await count(),[9,1,0])
 if(width===390){
 for(let i=0;i<45;i++){if(await ev('!!document.querySelector(".summary")'))break;await answer(true);if(await ev('!!document.querySelector("#next")'))await tap('#next')}
 assert.deepEqual(await count(),[0,0,10])
 }
 await call('Page.reload');await delay(900)
 console.log(width,await ev('document.body.innerText.slice(0,120)'))
 assert.equal(await ev('ids.filter(hasLearned).length'),width===390?10:0)
 assert.ok(await ev('ids.some(inLearning)||ids.some(hasLearned)'))
 console.log('PASS',width)
}
}finally{
if(ws?.readyState===1){ws.send(JSON.stringify({id:++serial,method:'Browser.close'}));await delay(500);ws.close()}
if(chrome&&chrome.exitCode===null)chrome.kill();server.close();await delay(450);if(path.dirname(profile)!==path.resolve(os.tmpdir())||!path.basename(profile).startsWith('greenQA-'))throw Error('temp');fs.rmSync(profile,{recursive:true,force:true,maxRetries:4})}
