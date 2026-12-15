'use strict';
module.exports=(()=>{
  const limit=12*1024*1024,resourceLimit=4*1024*1024;
  const idPattern=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
  const hashPattern=/^[0-9a-f]{64}$/;
  const mimeTypes=['image/png','audio/wav'];
  const levels=['A1','A2','B1','B2','C1','C2','自选','未分级'];
  const resourcesById=new Map(),loaded=new Set();
  let words,appendEntries,db,ready,baseLength;
  const fail=msg=>{throw new Error(msg)};
  function obj(x,title){
    if(!x||typeof x!=='object'||Array.isArray(x))fail(title+' 应为对象');
    return x;
  }
  function str(x,key,max=2048,required=true){
    const value=x[key];
    if(!required&&value==null)return '';
    if(typeof value!=='string'||value.length>max||!value.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value))fail(key+' 为空、过长或含控制字符');
    return value.trim();
  }
  function id(x,key){const s=str(x,key,96);if(!idPattern.test(s))fail(key+' 的 ID 格式不正确');return s}
  function unique(set,key){if(set.has(key))fail('重复 ID：'+key);set.add(key)}
  const entryKey=w=>w.externalId+'/'+(w.senseId||'');
  function bytesFrom(b64){
    if(typeof b64!=='string'||!b64.length||b64.length>4*Math.ceil(resourceLimit/3)||b64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b64))fail('资源 Base64 格式或大小不合规');
    const binary=atob(b64);
    if(btoa(binary)!==b64||binary.length>resourceLimit)fail('资源编码不规范或超限');
    return Uint8Array.from(binary,c=>c.charCodeAt(0));
  }
  const four=(bytes,n)=>String.fromCharCode(...bytes.subarray(n,n+4));
  function checkWav(b){
    const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    if(b.length<44||four(b,0)!=='RIFF'||four(b,8)!=='WAVE'||v.getUint32(4,true)!==b.length-8)fail('WAV 容器错误');
    let align=0,data=0,i=12,rate=0;
    for(;i+8<=b.length;){
      const name=four(b,i),size=v.getUint32(i+4,true),at=i+8;
      if(at+size+(size%2)>b.length)fail('WAV 区块越界');
      if(name==='fmt '){
        if(align||size!==16||v.getUint16(at,true)!==1)fail('WAV 仅支持标准 PCM fmt 格式');
        const ch=v.getUint16(at+2,true);rate=v.getUint32(at+4,true);align=v.getUint16(at+12,true);
        if(![1,2].includes(ch)||rate<8000||rate>48000||v.getUint16(at+14,true)!==16||align!==ch*2||v.getUint32(at+8,true)!==rate*align)fail('WAV 需要 16 位 PCM，单声道或立体声，8–48 kHz');
      }
      if(name==='data'){if(!align||data||!size||size%align)fail('WAV 波形数据错误');data=size}
      i=at+size+(size%2);
    }
    if(i!==b.length||!data||data/(align*rate)>60)fail('WAV 时长或结尾不符合规范');
  }
  const crc=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
  async function checkPng(b){
    const sig=[137,80,78,71,13,10,26,10],v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    if(b.length<45||sig.some((n,i)=>b[i]!==n))fail('PNG 文件头错误');
    let pos=8,header=false,content=false,end=false;
    while(pos+12<=b.length){
      const size=v.getUint32(pos),type=four(b,pos+4),start=pos+8,next=start+size+4;
      if(next>b.length||end)fail('PNG 区块错误');
      let sum=0xffffffff;
      for(let j=pos+4;j<start+size;j++)sum=crc[(sum^b[j])&255]^(sum>>>8);
      if(((sum^0xffffffff)>>>0)!==v.getUint32(start+size))fail('PNG 校验和错误');
      if(!header&&type!=='IHDR')fail('PNG 缺少图头');
      if(type==='IHDR'){
        if(header||size!==13)fail('PNG 图头无效');
        const width=v.getUint32(start),height=v.getUint32(start+4);
        if(!width||!height||width>2048||height>2048)fail('图片每边应为 1–2048 像素');
        header=true;
      }else if(type==='IDAT')content=true;
      else if(type==='IEND'){if(size||!content)fail('PNG 缺少像素数据');end=true}
      else if(type==='acTL')fail('仅支持静态 PNG');
      pos=next;
    }
    if(pos!==b.length||!end)fail('PNG 截断');
    const bitmap=await createImageBitmap(new Blob([b],{type:'image/png'}));bitmap.close();
  }
  async function validateText(text){
    if(typeof text!=='string'||text.length>limit||new Blob([text]).size>limit)fail('词包须为 12 MiB 以内的 UTF-8 JSON');
    const p=obj(JSON.parse(text.replace(/^\uFEFF/,'')),'词包');
    if(p.format!=='wortheft-pack'||p.version!==1)fail('不支持的词包格式或版本');
    const packId=id(p,'packId'),title=str(p,'title',120),source=str(p,'source'),license=str(p,'license');
    if(!Array.isArray(p.resources)||p.resources.length>512||!Array.isArray(p.words)||!p.words.length||p.words.length>2000)fail('每包需要 1–2000 个词条，最多 512 个资源');
    const media=[],mediaMap=new Map(),seen=new Set(),used=new Set();
    for(const entry of p.resources){
      const r=obj(entry,'资源'),resourceId=id(r,'id'),mime=str(r,'mime',32);
      unique(seen,resourceId);
      if(!mimeTypes.includes(mime)||!hashPattern.test(r.sha256)||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>resourceLimit)fail(resourceId+' 的类型、字节数或 SHA-256 不正确');
      const bytes=bytesFrom(r.data);
      if(bytes.length!==r.bytes)fail(resourceId+' 字节数不符');
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(hash!==r.sha256)fail(resourceId+' SHA-256 不匹配');
      if(mime==='audio/wav')checkWav(bytes);else await checkPng(bytes);
      const item={id:resourceId,mime,sha256:hash,bytes:r.bytes,data:r.data,source:str(r,'source'),license:str(r,'license')};
      media.push(item);mediaMap.set(resourceId,item);
    }
    seen.clear();
    const entries=p.words.map(raw=>{
      const w=obj(raw,'词条'),word={externalId:id(w,'externalId'),senseId:w.senseId==null?'':id(w,'senseId')};
      unique(seen,entryKey(word));
      for(const field of ['word','meaning','level','phrase','example','source','license'])word[field]=str(w,field);
      for(const field of ['translation','ipa','partOfSpeech','frequencySource','article','plural','lemma','imageAlt'])word[field]=str(w,field,2048,false);
      if(w.examples!==undefined){
        if(!Array.isArray(w.examples)||w.examples.length>12)fail('examples 须为最多 12 组德中例句');
        word.examples=w.examples.map(raw=>{
          const pair=obj(raw,'双语例句');
          return {de:str(pair,'de',650),zh:str(pair,'zh',650)};
        });
      }
      if(w.forms!==undefined){
        if(!Array.isArray(w.forms)||w.forms.length>40)fail('forms 须为最多 40 项的词形数组');
        const labels=new Set();
        word.forms=w.forms.map(raw=>{
          const form=obj(raw,'词形'),label=str(form,'label',80),value=str(form,'value',240);
          unique(labels,label);return {label,value};
        });
      }
      if(!levels.includes(word.level))fail('未知等级 '+word.level);
      word.frequency=w.frequency??null;
      if(word.frequency!==null&&(!Number.isSafeInteger(word.frequency)||word.frequency<0))fail('frequency 应为非负整数');
      function mediaReference(raw,item,field,mime){
        if(raw[field]==null)return;
        const key=id(raw,field);
        if(mediaMap.get(key)?.mime!==mime)fail(field+' 指向缺失或类型不符的资源 '+key);
        item[field]=key;used.add(key);
      }
      mediaReference(w,word,'imageId','image/png');
      mediaReference(w,word,'audioId','audio/wav');
      mediaReference(w,word,'exampleAudioId','audio/wav');
      if(word.imageId&&!word.imageAlt)fail('图片需要 imageAlt 说明');
      if(w.senses!==undefined){
        if(!Array.isArray(w.senses)||w.senses.length<1||w.senses.length>12)fail('senses 须为 1 至 12 个义项');
        const senseIds=new Set();
        word.senses=w.senses.map(raw=>{
          const value=obj(raw,'义项'),sense={id:id(value,'id'),meaning:str(value,'meaning',400)};
          unique(senseIds,sense.id);
          for(const field of ['hint','collocation','imageAlt'])sense[field]=str(value,field,650,false);
          if(value.examples!==undefined){
            if(!Array.isArray(value.examples)||value.examples.length>8)fail('每个义项最多 8 组德中例句');
            sense.examples=value.examples.map(raw=>{
              const pair=obj(raw,'义项例句');
              return {de:str(pair,'de',650),zh:str(pair,'zh',650)};
            });
          }
          if(value.exam!=null){
            const evidence=obj(value.exam,'考义证据');
            sense.exam={source:str(evidence,'source',300),reference:str(evidence,'reference',300)};
          }
          mediaReference(value,sense,'imageId','image/png');
          if(sense.imageId&&!sense.imageAlt)fail('义项配图需要 imageAlt 说明');
          return sense;
        });
      }
      return word;
    });
    if(media.some(r=>!used.has(r.id)))fail('包中含有未被词条引用的资源');
    return {packId,title,source,license,words:entries,resources:media};
  }
  return {validateText};
})();
