# Wortheft Lite 0.1

Android 15 德语学习应用，自带 A1 至 B2 四册参考词书，共 2,028 词，每词配德中例句，词头和句子均有本地录音。词书按主题和词频参考分级，非官方考试词表。查看 [内容署名与改动](OPEN-BOOKS.md)、[更新日志](CHANGELOG.md) 和 [制书指南](skills/wortheft-book/AGENT-PROMPT.md)。

## Windows 本地构建

使用 PowerShell 7、JDK 17、Android SDK Platform 35、Build Tools 35.0.0 和 tar。首次构建需要下载校验过的模型和运行库。保持资源原始字节，禁止把 study-speech.bank 按文本转换。制书工具已放入同目录 skills，构建无需上级工作区。

```powershell
./build.ps1 -Sdk $env:ANDROID_HOME -Jdk $env:JAVA_HOME
python check-apk.py dist/Wortheft-Lite-0.1.apk
```

首次本地构建会创建本机签名。不要上传 .lite-signing 或用新签名覆盖已发布的应用。此快照包含合成学习录音，不包含私有签名、个人声纹和用户资料。

## 许可

本仓库**代码**采用 GNU AGPL-3.0，Copyright 2026 上理学长，见 [LICENSE](LICENSE)。该许可证**只覆盖代码，不覆盖词书数据、例句、录音与模型**：

| 内容 | 许可 |
| --- | --- |
| 应用代码：js / css / java / 构建脚本 / 制书工具 | **AGPL-3.0** |
| 词书与德汉释义 | **CC BY-SA 4.0**（基于 WikDict / Wiktionary 筛选、简繁转换、去重与修订；改编须注明并同许可共享） |
| 例句 | **Tatoeba CC BY 2.0 FR**，或本项目自编；逐条作者与句号见 [OPEN-BOOKS.md](OPEN-BOOKS.md) |
| 学习录音 | Supertonic 3 合成输出，不含 Tatoeba 原声 |
| Supertonic 3 模型、Sherpa-ONNX、ONNX Runtime | OpenRAIL-M / Apache-2.0 / MIT，**不在本仓库**，构建时由 [offline-tts.ps1](offline-tts.ps1) 按固定摘要下载 |

分发修改版或以网络服务形式提供本程序时，须按 AGPL-3.0 公开对应源代码；随附词书内容时须同时满足 CC BY-SA 4.0 的署名与同许可共享要求。

## 联网与隐私

在「我的 → 设置 → 联网与隐私」查看数据流向、服务商地址、密钥及缓存管理。联网补词和 AI 语音默认关闭。启用后向所选服务发送查询或朗读文本，密钥仅在本机保存并用于对该服务鉴权。自定义地址由使用者指定。项目不设中转服务器。

## 检查和交付

在仓库根执行 `python tests/check.py`。提交及拉取请求会运行相同检查。构建后再执行 `python check-apk.py dist/Wortheft-Lite-0.1.apk`。发布时附上与该 APK 同源的源码归档、校验值与各项许可。请勿提交本机签名材料或模型。
