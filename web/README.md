# Wortheft Lite 网页版

在线访问：<https://dannyzhou2004.github.io/wortheft-lite/>（无需安装）。

手机访问：解压 Wortheft-Lite-web.zip，把解压后的整个目录上传到独立的 HTTPS 静态站点。保留 index.html、audio、源码压缩包和许可文件的相对位置。直接分享站点网址。无需后端。首题起按需加载 MP3，网络中断时未加载的录音不可用。服务器可见录音请求和常规访问日志。
电脑离线：把 Wortheft-Lite.html 和 Wortheft-Lite-web-source.zip 并排保存，在 Chrome 或 Edge 打开 HTML。无需解压源码。手机文件管理器可能只显示预览，建议用网站。

首次选书后点开始学习。浏览器限制自动播放时点朗读。学习记录、词书和设置仅保存在当前浏览器。请保持网址或文件路径不变。换设备、无痕模式或清理数据可能导致进度丢失。没有云同步、Android 语音模型或在线 AI 服务。

## 从源码重建
在解压出的根目录运行 python -m pip install soundfile==0.14.0 numpy，然后 python web/build.py。使用 Python 3.11+ 和支持 Opus 解码与 MP3 编码的 libsndfile。输出位于 dist。同步更新时用同一批 Lite assets（含录音库和索引）重建，勿混用不同批次的资源。保留 LICENSE、OPEN-BOOKS.md、应用内逐条署名和对应源码。
测试用 Node 24 和 Chrome，必要时设置 CHROME_PATH。运行 node web/test.mjs，检查本地 HTTP 和单文件两种入口。测试使用临时用户目录。