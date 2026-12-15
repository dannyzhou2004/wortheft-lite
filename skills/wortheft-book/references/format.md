# Wortheft Lite 个人词包规范 · wortheft-pack v1

版本 1 是数据协议。平台从空书架开始，词书由使用者提供。运行时依据 app/src/main/assets/pack.js 的 validateText、importText 和 hydrate。独立技能随附同源校验器 scripts/validator.cjs。

## 从源稿到手机

复制 assets/template.json 到仓库外的个人目录，填写书名、身份、来源和权限。words 中每个对象填写下表字段。空模板不能直接导入。用 Node.js 在技能目录执行下列命令，将 /work 替换为个人目录。

```sh
node scripts/book.mjs build /work/source.json /work/book.pack.json
node scripts/book.mjs check /work/book.pack.json
```

build 不覆盖已有文件。它补齐协议常量、把未设置来源或许可的词条从书级继承、内嵌媒体并校验。媒体须逐项填写权限。check 接受多个最终文件，额外检查跨包冲突。源稿使用 UTF-8 标准 JSON，键名不重复。只写下列字段，多余信息可能被忽略，不能夹带隐私或密钥。

将生成的单个 JSON 传到手机。首页「导入词书」或「我的 → 导入词库 → 选择词包文件」。用「我的 → 选择词书」指定学习范围。按等级筛选跨书生效。多册进度跟随各自词条，个人设置与日计划在本机共享。

## 最终 JSON

| 层级 | 字段与约束 |
|---|---|
| 顶层 | format 固定为 `wortheft-pack`，version 为数字 1，packId、title（最多 120）、source、license 必填。words 包含 1–2000 条，resources 是 0–512 项数组。整个文件含 Base64 最多 12 MiB。|
| 身份 | 所有 ID 区分大小写，匹配 `^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$`。packId 全局唯一。词条 externalId 必填，可选 senseId。二者组成的键在所有词包中唯一。建议用作者命名空间加固定编号，禁止使用可变排序位置。|
| 必填文本 | word 展示词形、meaning 中文释义、level、phrase 搭配、example 德文例句、source 可追溯来源、license 实际许可或使用范围。普通字符串非空，默认最多 2048 个 UTF-16 码元。|
| 分级 | level 取 A1、A2、B1、B2、C1、C2、自选、未分级。缺证据用未分级。frequency 为非负安全整数或 null。制作工具在有数字时要求 frequencySource 说明语料范围和计数方法。|
| 可选文本 | translation 为主例句中文译文，建议必填。lemma 原形、ipa、partOfSpeech、article、plural。选填文本未知可省略或填 null。|
| 词形和例句 | forms 最多 40 项，每项 label 唯一且最多 80，value 最多 240。examples 最多 12 项，每项 de、zh 必填且分别不超过 650。|
| 义项 | senses 可省略，提供时为 1–12 项。每项 id 在本词内唯一，meaning 最多 400。可选 hint、collocation、imageAlt 各最多 650，examples 最多 8 组德中句对。exam 仅有依据时填 source、reference，各最多 300。嵌套义项共享一张学习卡，需要独立练习时分成带不同 senseId 的词条。|
| 媒体引用 | 词条 audioId 指向词头、exampleAudioId 指向主例句，必须是 WAV。词条或嵌套义项的 imageId 指向 PNG，须同时有 imageAlt。引用限包内，资源不可闲置。|

### 媒体源稿

资源填成 `{"id":"author.001.head","file":"media/author.001.head.wav","source":"实际录制者及日期","license":"实际许可范围"}`。路径以源稿目录为根，禁止绝对路径、上跳、越界链接。建议命名为稳定 ID 加 .head.wav、.sentence.wav、.sense.png。变更文件时重新构建，不手改校验值。

最终资源以 id、source、license、mime、bytes、sha256、data 表示，不保留 file。bytes 是原始字节数，每个文件最多 4 MiB，sha256 是原始内容的小写十六进制摘要，data 是标准带填充的 Base64，无前缀、无换行。资源 ID 在包内唯一。

- audio/wav 为 RIFF WAVE，标准 16 字节 fmt 块，PCM 16 位，单声道或立体声，8000–48000 Hz，最长 60 秒。建议 24000 Hz 单声道。
- image/png 为静态 PNG，每边 1–2048 像素。命令行校验区块、CRC 和压缩流，App 还会实际解码图片。音质、读音、释义与授权需要人工核实。

### 增补与错误

当前只支持追加。新章用新 packId 和未导入的新词条键，保留原书原 ID。修改已导入内容暂不支持就地覆盖。请保留源稿和映射，不要清除应用数据来解决冲突。重复 ID、引用缺失、类型错误、摘要不符或资源超限会拒绝整包。四选一练习建议至少准备四个不同释义。来源和许可须与实际材料相符，不能用笼统声明替代缺失授权。
