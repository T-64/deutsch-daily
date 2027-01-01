<p align="center">
  <a href="https://t-64.github.io/deutsch-daily/">
    <img src=".github/assets/home-dark.png#gh-dark-mode-only" alt="Deutsch Daily" width="100%">
    <img src=".github/assets/home-light.png#gh-light-mode-only" alt="Deutsch Daily" width="100%">
  </a>
</p>

<h1 align="center">Deutsch <i>Daily</i></h1>

<p align="center">
  <i>tagesschau in Einfacher Sprache — Satz für Satz.</i><br>
  <a href="https://t-64.github.io/deutsch-daily/"><b>t-64.github.io/deutsch-daily</b></a>
</p>

<br>

每天一期 tagesschau 简易德语新闻。原声视频配官方字幕，逐句同步、逐句中文；跟读、循环、点词即查，生词导出 Anki。A2–B1，无需登录。

|  |  |
|---|---|
| **原声** | 当天节目视频，官方字幕按句切分、带时间轴，当前句跟着声音高亮 |
| **跟练** | 连续 · 逐句暂停 · 单句与 A–B 循环 · 0.75× / 1× / 1.25× / 1.5× · 仅音频 |
| **译文** | 盲听 · 只看当前句 · 全部 |
| **查词** | 任意单词可点，查词时自动暂停；重点词汇与语法按段整理 |
| **收藏** | 生词和整句可筛选、回听、一键导出 Anki / CSV，使用 JSON 备份恢复 |

<br>

## Pipeline

```
tagesschau.de ─▶ 官方字幕 ─▶ 切句 + 时间轴 ─▶ AI 逐句中文 · 分段 · 词汇 · 语法 ─▶ 校验 ─▶ GitHub Pages
```

[GitHub Actions](.github/workflows/update-lessons.yml) 在柏林傍晚及次日凌晨检查节目，目标是次日 08:00 前上线。官方字幕可能延迟，任务会隔离单日故障，分别报告生成结果和本次变更页面的上线核对结果。外部定时触发见 [`SCHEDULE.md`](.github/SCHEDULE.md)。

无需账号。学习记录不上传、不跨设备同步。主导航保留 Heute、Archiv 和 Merkliste，Studio 和 Fortschritt 位于页脚。在 Merkliste 的 Wörter 或 Sätze 标签下筛选后点击 Anki，即可下载 .apkg 文件并在 Anki 中导入和安排复习。

## 归档与数据保存

- 首页展示最新一期、继续学习和最近七期。`archive.html` 收录全部公开课程，支持按中德标题、日期、月份、收藏和学习状态查找。视频筛选基于当前浏览器最近一次加载结果。
- `notebook.html`、`stats.html`、`studio.html` 分别管理收藏、学习记录和本地课程。这些数据保存在当前站点的浏览器 localStorage。清理站点数据会丢失记录。生词本和 Studio 各有独立的 JSON 备份。Studio 最多保存 20 节课，本地音视频不上传，也不包含在备份中。
- 新闻源文件在 `data/`，公开页面在 `docs/`。原声来自外部媒体地址。视频加载失败后可继续阅读和查词。

### 公开下架

`config/retention.json` 默认关闭自动下架。`unpublished` 可填日期数组，`unpublish_after_days` 可设为正整数。课程按柏林日历日期满指定天数后，从目录、链接匹配和受管 HTML 中移除。三张冻结手工页单独管理。下架保留源文件、Git 历史和个人记录，公开仓库仍可访问源文件。

```bash
python3 build.py --plan                  # 只列出当前规则的影响
python3 build.py --plan --after-days 90  # 只模拟保留 90 天
```

修改配置后运行 `python3 build.py` 生成站点，再按现有流程发布。取消对应限制后重新构建即可恢复。日更即使没有新节目也会处理到期课程。

## Develop

```bash
(cd web && npm ci && npm run build)                # React → docs/app
python3 build.py                                   # data/content → docs/
python3 -m http.server 4185 -d docs                # 预览
(cd web && npm run dev)                            # 开发服务器读取 docs/ 的页面数据
python3 scripts/update_readings.py --env-file .env # 本地生成（需 GLM_API_KEY）
```

前端 Vite · React · Radix · Motion · Zustand；数据管线只用 Python 标准库。
结构与设计规范见 [`DESIGN.md`](DESIGN.md)，贡献方式见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

<br>

<p align="center">
  <sub>Video &amp; Untertitel © ARD / NDR tagesschau · 仅供个人语言学习 · 译文由 AI 生成 · <a href="NOTICE.md">Notice</a> · <a href="LICENSE">MIT</a></sub>
</p>
