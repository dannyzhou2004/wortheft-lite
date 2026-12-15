# Wortheft Lite 0.1

**德语词书学习工具：安卓版 + 网页版。** 内置 A1–B2 四册参考词书共 2,028 词，每词配德中例句与本地录音；断网也能学，可导入自己的词书。

## 两种用法，选一个开始

| | 入口 | 说明 |
| --- | --- | --- |
| 🌐 **浏览器直接体验** | <https://dannyzhou2004.github.io/wortheft-lite/> | 不用安装、不用注册；手机电脑都能用。**推荐先试这个** |
| 📱 **安卓版 APK** | [Wortheft-Lite-0.1.apk](https://github.com/dannyzhou2004/wortheft-lite/releases/download/v0.1.0/Wortheft-Lite-0.1.apk) | **约 193 MB，Android 11 及以上**。装好后离线可用 |

> **只想装 App？只下这个 APK 就行。** 发布页里还有 `.zip`、`LICENSE`、`OPEN-BOOKS.md` 等，它们是源码、站点包和许可文件，**不是安装包**。
>
> **校验是可选的**：不想校验可以直接安装；介意的按 [使用说明](使用说明.md) 里的命令比对 SHA-256。

**学习记录存在哪？** 不联网、不上传。安卓版存在手机本机，网页版存在当前浏览器——换设备、无痕窗口或清除数据都会丢，没有云同步。

**许可入口**：应用内「我的 → 设置 → 内容与许可」；许可全文见 [LICENSE](LICENSE)，词书来源见 [OPEN-BOOKS.md](OPEN-BOOKS.md)。

<p align="center">
  <img src="docs/screenshots/home.png" width="200" alt="首页">
  <img src="docs/screenshots/choose-book.png" width="200" alt="选择词书">
  <img src="docs/screenshots/study.png" width="200" alt="学习界面">
</p>

## 三步开始

1. 首次打开，选词书：**A1 / A2 / B1 / B2**（内置）或「日常德语」示例。
2. 「单词」页点**开始学习**，默认每天 10 个新词（可在「调整计划」里改 5–50）。
3. 学完打卡；第二天首页会出现「每日复习」。

四册词书**各自记录进度**。学完 A1，到「我的 → 切换词书模式」切 A2 / B1 / B2 即可，手动切换、互不影响。

手机安装（允许未知来源、被浏览器拦截怎么办、升级如何保留进度）见 [使用说明.md](使用说明.md)。

## 网页版

- **在线**：<https://dannyzhou2004.github.io/wortheft-lite/>，打开即用。录音按需加载，网络中断时未加载的录音不可用。
- **离线单文件**：下载 [Wortheft-Lite.html](https://github.com/dannyzhou2004/wortheft-lite/releases/download/v0.1.0/Wortheft-Lite.html)（约 33 MB，录音全部内嵌），用 Chrome 或 Edge 打开。
- **自己部署站点**（可选，进阶）：解压 `Wortheft-Lite-web.zip`，整个目录上传到任意 HTTPS 静态站点；保留 `index.html`、`audio/`、许可与源码包的相对位置。
- 源码在 [web/](web) 目录；重建命令见下。

## 导入自己的词书

先用 `skills/wortheft-book` 制书，再「我的 → 词书管理 → 导入词库」导入 `.pack.json`。**先切到目标词书**；导入是追加，不会覆盖。词包格式见 [规范](skills/wortheft-book/references/format.md)。

## 许可

本仓库**代码**采用 GNU AGPL-3.0，Copyright 2026 DannyZhou2004，见 [LICENSE](LICENSE)。该许可证**只覆盖代码，不覆盖词书数据、例句、录音与模型**：

| 内容 | 许可 |
| --- | --- |
| 应用代码：js / css / java / 构建脚本 / 制书工具 / 网页版 | **AGPL-3.0** |
| 词书与德汉释义 | **CC BY-SA 4.0**（基于 WikDict / Wiktionary 筛选、简繁转换、去重与修订） |
| 例句 | **Tatoeba CC BY 2.0 FR**，或本项目自编；逐条作者与句号见 [OPEN-BOOKS.md](OPEN-BOOKS.md) |
| 学习录音 | Supertonic 3 合成输出 |
| Supertonic 3 模型、Sherpa-ONNX、ONNX Runtime | OpenRAIL-M / Apache-2.0 / MIT，**不在本仓库**，构建时由 [offline-tts.ps1](offline-tts.ps1) 按固定摘要下载 |

分发修改版或以网络服务形式提供本程序时，须按 AGPL-3.0 公开对应源代码；随附词书内容时须同时满足 CC BY-SA 4.0 的署名与同许可共享要求。网页版页面内有「网页版说明 → 下载网页版源码与许可」入口。

## 联网与隐私

在「我的 → 设置 → 联网与隐私」查看数据流向、服务商地址、密钥及缓存管理。联网补词和 AI 语音默认关闭。启用后向所选服务发送查询或朗读文本，密钥仅在本机保存并用于对该服务鉴权。项目不设中转服务器。网页版不连接 AI 服务。

## Windows 本地构建（安卓版）

使用 Node.js 22+、Python 3.12、PowerShell 7、JDK 17、Android SDK Platform 35、Build Tools 35.0.0 和 tar。首次构建需要下载校验过的模型和运行库。保持资源原始字节，禁止把 study-speech.bank 按文本转换。

```powershell
./build.ps1 -Sdk $env:ANDROID_HOME -Jdk $env:JAVA_HOME
python check-apk.py dist/Wortheft-Lite-0.1.apk
```

首次本地构建会创建本机签名。默认输出目录为 dist，请把下载的正式包保存在其他目录，避免同名文件被覆盖。不要上传 .lite-signing 或用新签名覆盖已发布的应用。

## 网页版构建

需要 Python 3.11+、支持 Opus 解码与 MP3 编码的 libsndfile。

```sh
python -m pip install soundfile==0.14.0 numpy
python web/build.py
node web/test.mjs
```

输出在 `dist/`：`Wortheft-Lite.html`、`Wortheft-Lite-web.zip`、`Wortheft-Lite-web-source.zip`。详见 [web/README.md](web/README.md)。

## 检查和交付

在仓库根执行 `python tests/check.py`。提交及拉取请求在 Ubuntu 和 Windows 上运行相同检查，包括词包生成、无效资源拒绝及模拟 APK 资源检查。此步骤无需 Android SDK。构建后再执行 `python check-apk.py dist/Wortheft-Lite-0.1.apk`。请在对应版本的源码目录中检查 APK，脚本会比对锁定资源、版本日志和许可内容，不能代替 Android 签名验证。发布时附上与该 APK 同源的源码归档、校验值与各项许可。请勿提交本机签名材料或模型。

验收范围与已知限制见 [docs/QA-0.1.md](docs/QA-0.1.md)。

## 反馈

[提交 Issue](https://github.com/dannyzhou2004/wortheft-lite/issues/new/choose)：应用问题请附版本、系统、词书、复现步骤；词条纠错请注明词头与例句。不要提交密钥、私人词包或未脱敏日志。
