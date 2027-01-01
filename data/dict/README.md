# 离线德→汉词典

构建时用，页面不访问网络。

| 文件 | 来源 |
|---|---|
| `wikdict-de-zh.sqlite3` | [Wikdict de-zh](https://download.wikdict.com/dictionaries/sqlite/2/de-zh.sqlite3) |
| `kaikki-de-zh.jsonl` | [kaikki 中文维基「德语」](https://kaikki.org/zhwiktionary/德语/) |
| `de-zh.sqlite` | 上面两份灌装后的查询库 |

重灌：`python3 scripts/import-de-zh.py`
重填本期词：`python3 build.py --dict`

这三份都不进 git（体积大、可再下）。构建时合并 `data/dict-cache.json` 和 `data/common-words.json`。Studio 按需加载 `docs/dictionary.json`。

## 语境释义

日更在现有 GLM 分段请求中附带询问最多 10 条易混词义。它与全文翻译共用已有的 `GLM_API_KEY`、`GLM_BASE_URL` 和 `DEUTSCH_AI_MODEL`，可能增加输出 token。模型返回从零开始的句子索引 `i`、区分大小写的原文词形 `form`、词条 `word`、词性 `pos` 和本句含义 `zh`。同一个词形在该句出现多次、字段不合法或句子索引错误的结果会丢弃。合格项写入对应句子的 `senses` 数组。日更会跳过字幕未变的已有课程。

点词优先使用当前词条的个人释义。已识别的固定搭配、可分动词和特定同形词使用本地规则，其余按句子语境、课程重点词、普通词典的顺序查找。词卡标注 Im Kontext 或 Im Kontext · KI。Studio 在浏览器内应用本地规则，字幕不发给 GLM。没有在线查词请求，也不需要在前端存密钥。

可用 `node --experimental-strip-types tests/context_words.mjs` 检查易混词，用 `node --experimental-strip-types tests/word_coverage.mjs` 统计构建后的命中率。命中率只统计非空释义。
