"""Build the web edition from the same locked resources as Android."""
from pathlib import Path
import base64, hashlib, io, json, re, sys, zipfile

web = Path(__file__).resolve().parent
root = web.parent
assets = root / 'app/src/main/assets'
dist = root / 'dist'
dist.mkdir(exist_ok=True)
def read(path):
    return path.read_text('utf-8-sig')
def b64(data):
    return base64.b64encode(data).decode('ascii')
def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
def require(test, name):
    if not test:
        raise ValueError(name)
def audio():
    import soundfile as sf
    bank = (assets/'study-speech.bank').read_bytes()
    index = json.loads(read(assets/'study-speech-index.js').split('=',1)[1].strip().rstrip(';'))
    result = {}
    for _, start, size, *_ in index:
        samples, rate = sf.read(io.BytesIO(bank[start:start+size]), dtype='float32')
        out = io.BytesIO()
        sf.write(out, samples, rate, format='MP3', compression_level=.92)
        out.seek(0)
        decoded, hz = sf.read(out, dtype='float32')
        require(hz == rate and abs(len(decoded)-len(samples)) < rate*.1 and abs(decoded).max()>.001, start)
        result[str(start)] = b64(out.getvalue())
    return result


def build(clips):
    template=read(assets/'index.html')
    template=re.sub(r'<link rel="stylesheet" href="(.*?)">',lambda m:'<style>'+read(assets/m[1])+'</style>',template)
    def script(m):
        name=m[1]
        js=read(assets/name)
        if name=='pack.js':
            js,n=re.subn(r'async function sampleText\(\)\{.*?\n  }',lambda _:'async function sampleText(){return '+dump(read(assets/'sample-pack.json'))+'}',js,flags=re.S)
            require(n==1,name)
        if name=='speech-routing.js':
            js=js.replace('window.WortheftOfflineSpeech?.cancel();','webPlayer.cancel();')
        if name=='version.js':
            js='const wortheftVersion="Web",wortheftReleaseNotes="";'
        if name=='home.js':
            fx={f.stem:b64(f.read_bytes()) for f in (assets/'effects').glob('*.wav')}
            js='const webEffects='+dump(fx)+';\n'+read(web/'browser.js')+'\n'+js.replace('启用离线朗读后，可以','点击播放按钮即可').replace('function showReleaseNotes(automatic=false){','function showReleaseNotes(automatic=false){if(!automatic)webHelp();return;')
        return '<script>'+js.replace('</script',r'<\/script')+'</script>'
    template=re.sub(r'<script src="([^"]+)"></script>',script,template)
    template=template.replace('更新日志','网页版说明').replace('完整许可随 Android 应用提供。','网页版仅播放预生成录音，未分发合成模型。')
    template=template.replace('<title>', '''<style>
    html{scroll-padding-bottom:100px}body{overflow-wrap:anywhere}
    @media(min-width:800px){body{background:#edf3ee}main{min-height:100vh;background:#fafcf9;box-shadow:0 0 42px #1349320d}button:hover:enabled{filter:brightness(.95)}}
    @media(prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition:none!important}}
    </style><title>''')
    require(len(clips)==len(json.loads(read(assets/'study-speech-index.js').split('=',1)[1].strip().rstrip(';'))),'audio count')
    with (dist/'Wortheft-Lite.html').open('w',encoding='utf8') as out:
        head,tail=template.split('<script id="bank"',1)
        out.write(head)
        for key,data in clips.items():
            out.write(f'<script type="text/plain" id="clip-{key}">{data}</script>')
        out.write('<script id="bank"'+tail)
    with zipfile.ZipFile(dist/'Wortheft-Lite-web.zip','w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('index.html',template)
        for key,data in clips.items():
            z.writestr('audio/'+key+'.mp3',base64.b64decode(data))
        for name in ['OPEN-BOOKS.md','LICENSE']:
            z.write(root/name,name)
    with zipfile.ZipFile(dist/'Wortheft-Lite-web-source.zip','w',zipfile.ZIP_DEFLATED) as z:
        for f in [root/'OPEN-BOOKS.md',root/'LICENSE',*assets.rglob('*'),*web.glob('*')]:
            if f.is_file() and (f.parent!=web or f.suffix in ['.py','.js','.md','.mjs']):
                z.write(f,f.relative_to(root))
    with zipfile.ZipFile(dist/'Wortheft-Lite-web.zip','a') as z:
        z.write(dist/'Wortheft-Lite-web-source.zip','Wortheft-Lite-web-source.zip')
    print(len(clips),'clips')
if __name__=='__main__':
    build(audio())
