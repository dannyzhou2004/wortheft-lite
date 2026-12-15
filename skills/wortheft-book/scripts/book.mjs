import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import validator from './validator.cjs';
const { validateText } = validator;

// Validate the compressed stream as well as the shared chunk checks.
// Full pixel decoding remains the WebView's responsibility.
globalThis.createImageBitmap = async blob => {
  const b = Buffer.from(await blob.arrayBuffer()), parts = [];
  for (let i=8; i<b.length;) {
    const size=b.readUInt32BE(i);
    if (b.toString('ascii',i+4,i+8)==='IDAT') parts.push(b.subarray(i+8,i+8+size));
    i+=size+12;
  }
  if (!inflateSync(Buffer.concat(parts),{maxOutputLength:34*1024*1024}).length)
    throw Error('空 PNG 数据');
  return {close(){}};
};

function read(file,max) {
  const st=fs.statSync(file);
  if (!st.isFile() || st.size>max) throw Error('不是普通文件或超过大小限制 '+file);
  return fs.readFileSync(file);
}
function input(file) {
  return new TextDecoder('utf-8',{fatal:true}).decode(read(file,12*1024*1024));
}
function assemble(file) {
  const root=path.dirname(fs.realpathSync(file));
  const p=JSON.parse(input(file));
  p.format??='wortheft-pack';
  p.version??=1;
  p.resources??=[];
  let total=0;
  p.resources=p.resources.map(({id,file,source,license})=>{
    if (typeof file!=='string'||path.isAbsolute(file)||file.includes(':')||file.split(/[\\/]/).includes('..'))
      throw Error('资源只允许相对路径');
    const target=fs.realpathSync(path.resolve(root,file)), rel=path.relative(root,target);
    if (rel.startsWith('..')||path.isAbsolute(rel)) throw Error('资源越界');
    const mime={'.png':'image/png','.wav':'audio/wav'}[path.extname(file).toLowerCase()];
    if (!mime) throw Error('仅支持 PNG 和 WAV');
    const bytes=read(target,4*1024*1024);
    if ((total+=bytes.length)>9*1024*1024) throw Error('资源太大，请拆包');
    return {id,mime,source,license,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),data:bytes.toString('base64')};
  });
  for (const w of p.words) {
    w.source??=p.source;
    w.license??=p.license;
    if (w.frequency!=null&&!w.frequencySource?.trim()) throw Error('提供 frequency 时请说明 frequencySource');
  }
  return JSON.stringify(p);
}

try {
  const [action,...args]=process.argv.slice(2);
  if (action==='build'&&args.length===2) {
    const text=assemble(args[0]);
    const p=await validateText(text);
    fs.writeFileSync(args[1],text,{flag:'wx'});
    console.log('已生成',p.packId,p.words.length,'条',p.resources.length,'个资源');
  } else if (action==='check'&&args.length) {
    const ids=new Set(),books=new Set();
    for (const f of args) {
      const p=await validateText(input(f));
      if (books.has(p.packId)) throw Error('重复词包 '+p.packId);
      books.add(p.packId);
      for (const w of p.words) {
        const key=w.externalId+'/'+w.senseId;
        if (ids.has(key)) throw Error('跨包重复 '+key);
        ids.add(key);
      }
      console.log('通过',p.packId,p.words.length,'条',p.resources.length,'个资源');
    }
  } else throw Error('node book.mjs build source.json out.pack.json 或 check a.pack.json [b.pack.json ...]');
} catch (err) {
  console.error('失败',err.message);
  process.exitCode=1;
}
