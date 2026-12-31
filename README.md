# 美善祥 AI · MSX AI 应用聚合平台

一个真实数据驱动的 AI 应用聚合网站：首页聚合 **财经、恋爱、宠物、房子、心理、设计、广告** 七个分类入口并预留扩展留白位；顶部是「AI实操训练营」广告栏（按钮留白位 + AI 生成宣传短片滚动播放）；中间有滚动 AI 快讯与实时新闻区；底部是「联系我们」定制需求表单；另附 `/admin` 内容维护台，可随时替换广告栏、留白位与视频素材。

项目完整目录位于 **`D:\msx-ai`**（未占用系统盘 C 盘）。

![首页桌面端](docs/screenshots/home-desktop.png)

## 端口与地址

| 服务 | 端口 | 本地地址 | 配置位置 |
| --- | --- | --- | --- |
| 前端（Vite dev / preview） | **5176** | <http://127.0.0.1:5176> | `frontend/vite.config.ts`（`strictPort: true`） |
| 后端（FastAPI / Uvicorn） | **8003** | <http://127.0.0.1:8003> | `backend/app/config.py`、`backend/run.py`、`backend/.env` |
| 后端托管前端（单端口） | **8003** | <http://127.0.0.1:8003> | 同上，FastAPI 托管 `frontend/dist` |

端口已确认互不冲突且当前未被其他进程占用。`5176` 与 `8003` 均为非常用端口；Vite 开启了 `strictPort`，如果端口被占用会直接报错而不是悄悄切换端口。前后端接口基地址、Vite 代理目标、启动脚本与 CORS 白名单已统一到上述端口。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18 + TypeScript + Vite + React Router + Lucide Icons + 手写响应式 CSS |
| 后端 | FastAPI + Pydantic + httpx + feedparser |
| 数据库 | SQLite（WAL 模式，`backend/data/msx.db`） |
| 实时数据 | 15 个公开 RSS / Atom / Hacker News 源、GitHub Search API、腾讯行情 |
| 素材 | 本地 `/media/ads/` 静态视频与封面，可由后台上传替换 |

## 快速启动

### 方式一：一键启动（单端口，推荐直接体验）

双击项目根目录的 `start.bat`。脚本会启动 FastAPI（`http://127.0.0.1:8003`），由 FastAPI 直接托管已构建好的前端页面，随后自动打开浏览器。

- 首页：<http://127.0.0.1:8003/>
- 分类页：`http://127.0.0.1:8003/category/finance`（将 `finance` 换成其他分类 slug）
- 内容维护台：<http://127.0.0.1:8003/admin>
- API 文档：<http://127.0.0.1:8003/docs>
- 健康检查（含端口与 CORS 生效配置）：<http://127.0.0.1:8003/api/health>

### 方式二：前后端分离开发（前端 5176 + 后端 8003）

```bash
# 终端 1：后端（热重载，监听 8003）
cd /d D:\msx-ai\backend
.venv\Scripts\python.exe run.py --reload

# 终端 2：前端（Vite dev，监听 5176）
cd /d D:\msx-ai\frontend
npm run dev
```

打开 <http://127.0.0.1:5176>。也可以分别运行 `dev-backend.bat` 和 `dev-frontend.bat`。

开发模式下 `.env.development` 设置 `VITE_API_BASE=http://127.0.0.1:8003`，浏览器会从 `http://127.0.0.1:5176` **直接跨域请求** `http://127.0.0.1:8003`，用于真实验证 CORS；`vite.config.ts` 同时保留 `/api`、`/media` 代理到 8003 作为相对基地址时的回退。

### 方式三：手动启动（单端口生产构建）

```bash
cd /d D:\msx-ai\backend
.venv\Scripts\python.exe run.py
```

等价于 `.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8003`。前端构建产物已生成在 `frontend/dist/`，FastAPI 会自动托管并处理 SPA 路由回退。修改前端后重新构建：

```bash
cd /d D:\msx-ai\frontend
npm install
npm run build
```

如需预览构建产物：`npm run preview`（同样使用 5176，`strictPort`，并配置了到 8003 的 `/api`、`/media` 代理）。

### 环境变量

后端：复制 `backend/.env.example` 为 `backend/.env` 按需修改。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `MSX_BACKEND_HOST` | `127.0.0.1` | 后端监听地址 |
| `MSX_BACKEND_PORT` | `8003` | 后端监听端口（`run.py` 使用） |
| `MSX_FRONTEND_PORT` | `5176` | 前端端口，用于生成默认 CORS 白名单，需与 Vite 配置一致 |
| `MSX_ADMIN_KEY` | `msx-admin-2026` | `/admin` 内容维护台密钥，**正式部署必须修改** |
| `MSX_CORS_ORIGINS` | 空 | 额外允许的前端来源，逗号分隔，例如 `https://msx.example.com,https://www.msx.example.com`（不要带末尾 `/`） |
| `MSX_CORS_ORIGIN_REGEX` | 本地/内网正则 | 默认允许 `localhost`、`127.0.0.1`、`10.x`、`192.168.x`、`172.16-31.x`（任意端口）；正式环境可设为空值关闭 |
| `MSX_CORS_MAX_AGE` | `600` | 预检结果缓存秒数 |
| `MSX_NEWS_TTL` | `600` | 新闻缓存有效期（秒） |
| `MSX_REPO_TTL` | `86400` | GitHub 开源项目缓存有效期（秒） |
| `MSX_MARKET_TTL` | `60` | 行情缓存有效期（秒） |
| `GITHUB_TOKEN` | 空 | 可选；匿名 GitHub Search API 限额为 10 次/分钟，填入 Token 可提高限额 |

前端：`frontend/.env.example` 说明了 `VITE_API_BASE` 的三种用法。

## 跨域（CORS）与 API 基础地址方案

### 1. 后端允许来源与请求方法

后端在 `backend/app/main.py` 中启用 `CORSMiddleware`，配置来自 `backend/app/config.py`：

- **允许来源（默认）**：`http://localhost:5176`、`http://127.0.0.1:5176`、`http://localhost:8003`、`http://127.0.0.1:8003`，加上 `MSX_CORS_ORIGINS` 中配置的生产前端域名。
- **允许来源正则（默认）**：`^https?://(localhost|127\.0\.0\.1|10\.x|192\.168\.x|172\.16-31\.x)(:\d+)?$`，方便本机任意端口与局域网真机调试；正式部署可设 `MSX_CORS_ORIGIN_REGEX=` 关闭。
- **允许方法**：`GET, POST, PUT, PATCH, DELETE, OPTIONS`（覆盖业务接口与预检请求）。
- **允许请求头**：`Accept, Authorization, Content-Type, X-Admin-Key`（后台接口使用 `X-Admin-Key`，JSON 提交使用 `Content-Type`）。
- **暴露响应头**：`Content-Length, Content-Type`；`allow_credentials=True`；预检缓存 `max_age=600`。
- 不在白名单的来源：普通请求不会收到 `Access-Control-Allow-Origin`，预检请求返回 `400`。

可用下面的命令快速核对：

```bash
# 健康检查会返回 server.port、frontend.port 与 cors 生效配置
curl http://127.0.0.1:8003/api/health

# 预检：前端 5176 跨域 PUT 后台配置（携带 X-Admin-Key）
curl -i -X OPTIONS http://127.0.0.1:8003/api/admin/config ^
  -H "Origin: http://127.0.0.1:5176" ^
  -H "Access-Control-Request-Method: PUT" ^
  -H "Access-Control-Request-Headers: content-type,x-admin-key"
```

预期返回 `200`，并包含 `access-control-allow-origin: http://127.0.0.1:5176`、`access-control-allow-methods`（含 PUT/POST/GET）与 `access-control-allow-headers`（含 X-Admin-Key）。

### 2. 前端请求基础地址解析顺序

`frontend/src/lib/api.ts` 按以下优先级确定 `API_BASE`：

1. **运行时配置**：`window.__MSX_CONFIG__.API_BASE`（来自 `frontend/public/runtime-config.js`，构建后位于 `dist/runtime-config.js`，**可不重新构建直接修改**）。
2. **构建时环境变量**：`import.meta.env.VITE_API_BASE`（`.env.development` / `.env.production` / `.env.local`）。
3. **同源相对地址**：为空时使用 `/api`、`/media`（FastAPI 托管前端或 Vite 代理场景）。

当 `API_BASE` 为绝对地址时，`mediaUrl()` 会自动把后端返回的 `/media/ads/...` 媒体路径解析到后端源（例如 `http://127.0.0.1:8003/media/ads/...`），确保广告视频、封面、后台预览在跨域部署下也能正常加载。

### 3. 三种运行场景

| 场景 | 前端地址 | 后端地址 | API 基础地址 | CORS 是否参与 |
| --- | --- | --- | --- | --- |
| 本地开发（前后端分离） | `http://127.0.0.1:5176` | `http://127.0.0.1:8003` | `.env.development`：`http://127.0.0.1:8003` | 是（直接跨域，已实测） |
| 单端口部署（FastAPI 托管 dist） | `http://host:8003` | `http://host:8003` | 空（同源相对地址） | 否（同源） |
| 独立前端部署（Nginx / CDN / 静态站点） | `https://msx.example.com` | `https://api.msx.example.com` | 构建时 `VITE_API_BASE` 或构建后编辑 `dist/runtime-config.js` | 是（后端配置生产域名） |

**独立前端部署示例：**

```bash
# 1) 构建时指定后端地址
cd /d D:\msx-ai\frontend
set VITE_API_BASE=https://api.msx.example.com
npm run build

# 或者：构建后直接修改 dist/runtime-config.js（无需重新构建）
# window.__MSX_CONFIG__ = { API_BASE: "https://api.msx.example.com" };
```

```env
# 2) 后端 backend/.env 中加入前端生产来源
MSX_CORS_ORIGINS=https://msx.example.com,https://www.msx.example.com
MSX_CORS_ORIGIN_REGEX=
```

如果前端与后端同域但走不同路径（例如前端 `https://msx.example.com`、后端反代到同域 `/api`），则无需跨域：将 `API_BASE` 留空，并把 `/api`、`/media` 反代到 `127.0.0.1:8003` 即可。

## 真实数据说明（无 mock、无虚假种子数据）

- **AI 新闻**：运行时真实抓取 15 个公开源，按标题与高信号短语打分类标签后写入 SQLite。来源包括量子位、IT之家、36氪、虎嗅、爱范儿、雷峰网、钛媒体、InfoQ、开源中国、OpenAI News、Google AI Blog、Google DeepMind、The Verge AI、Ars Technica AI、Hacker News（Algolia API）。抓取失败的数据源会如实记录并展示为离线，不用假数据填充。
- **开源项目**：每个分类通过 GitHub Search API 实时检索（按 Star 排序、限定近期活跃），再按分类相关性规则过滤；数据缓存 24 小时，可在分类页手动刷新。
- **实时行情**：财经分类页的 5 个指数（上证指数、深证成指、创业板指、恒生指数、纳斯达克）来自腾讯行情接口，缓存 60 秒；涨红跌绿，符合国内习惯。
- **精选应用**：7 个分类 × 6 款 = 42 款真实 AI 产品，全部为公开可访问的官方入口，由编辑目录维护（`backend/content/apps.json`），不是测试占位数据。
- **联系我们**：表单提交真实写入 SQLite `contacts` 表并返回唯一需求编号，后台可查。
- **广告短片**：当前 3 条宣传短片为 **AI 生成画面 + 动态化渲染** 输出的 6 秒 1280×720 循环 MP4（AI 绘图模型生成画面，经镜头运动、暗角与颗粒处理合成视频），封面图同步生成。广告栏本身是配置驱动的，可直接在 `/admin` 上传替换为任意 AI 视频模型（如可灵、即梦、Runway、Veo 等）生成的 MP4 / WebM。
- **SQLite 里的数据**：`backend/data/msx.db` 是构建阶段由 `scripts/warm_data.py` 从上述真实源抓取的热缓存（非手写种子数据），包含新闻、开源项目、行情缓存和抓取日志；`contacts` 表在交付前已清空测试记录。执行 `warm_data.py` 可随时重新抓取。

### 分类新闻较少时的处理

部分垂直分类（如宠物、心理、房子）在某一时刻未必有足够的直接匹配资讯。分类详情接口会优先返回「分类相关」资讯，不足 4 条时用最新 AI 快讯补足，并在每张卡片上明确标注 **分类相关 / 最新快讯**，不伪造分类新闻。

## 页面与功能

### 首页

1. **顶部工具条 + 粘性导航**：实时数据源在线数（如 15/15）、当天日期、分类/精选/新闻/联系导航、内容维护入口、定制 CTA。
2. **广告栏（AI实操训练营）**：位于首屏显著位置。左侧为广告文案、亮点标签与 **按钮留白位**（默认文案「AI实操训练营」，带「留白位 · 按钮文案与链接可替换」提示，点击后滚动到联系表单并预选对应需求类型）；右侧为 AI 宣传短片无缝滚动播放，悬停暂停。
3. **AI 快讯栏**：横向无缝滚动最新资讯，悬停暂停，点击跳转原文。
4. **Hero 区**：品牌主张 + 实时统计（分类数、应用数、资讯数、数据源在线数）+ 「今日 AI 现场」面板（头条、三条次要快讯、手动刷新）。
5. **应用分类聚合区**：7 个分类卡片 + 3 个留白位（1 个标准位 + 2 个宽位）。分类卡片展示应用数、开源项目数，点击进入分类详情页。
6. **编辑精选**：8 款跨分类代表应用，真实官网链接。点击「访问官网」在正常浏览器中直接打开新标签页；若预览面板或弹窗拦截导致无法打开，会显示兜底弹窗，提供完整 URL、复制链接与再次打开入口。
7. **AI 新闻区**：来源筛选（全部 / 国内媒体 / 海外媒体 / 官方博客）实时调用接口切换；头条深色卡片 + 6 条列表卡片；支持手动刷新。
8. **联系我们**：定制 AI 应用需求表单（称呼、联系方式、需求类型、预算、需求描述），前端校验 + 后端校验，提交成功展示需求编号并支持复制。
9. **页脚**：品牌信息、快速导航、数据源列表、内容维护入口。

### 分类详情页 `/category/:slug`

- 分类 Hero：图标、名称、英文名、描述、统计（应用数 / 分类相关资讯数 / 开源项目数 / 更新时间）。
- 财经分类额外展示 5 个指数的实时行情条。
- 6 款精选应用卡片（标签、定价方式、官网入口）。
- 领域资讯（4 条，标注分类相关 / 最新快讯）+ GitHub 开源项目（最多 6 条，Star、语言、更新时间）。
- 「刷新本页数据」会真实重新抓取新闻、GitHub 与行情。
- 「定制同类应用」跳回首页联系区并预选需求类型。
- 其他 6 个分类快捷入口。

### 内容维护台 `/admin`

- 默认密钥：`msx-admin-2026`（页面已预填；正式部署请修改 `.env` 并在页面输入新密钥）。
- 可维护内容：
  - 广告栏文案：广告标识、眉题、主标题、副标题、描述、课程亮点（最多 6 个）。
  - 按钮留白位：文案、跳转链接、提示小字、点击后预选的需求类型。
  - 视频素材：最多 8 条；上传 / 替换 MP4 / WebM（≤80MB）、上传封面 JPG/PNG/WebP（≤8MB）、填写外部视频地址、调整顺序、移除、编辑标题/角标/无障碍描述。
  - 分类留白位：最多 8 个；标签、标题、说明、按钮文案、跳转链接、预选需求类型。
- 点击「保存并发布」立即生效，无需重启或重新构建；支持「撤销修改」。
- 保存后配置写入 `backend/content/ad_config.json` 与 `backend/content/site_config.json`，上传的素材保存在 `backend/media/ads/`。

也可以不通过后台，直接编辑上述 JSON 文件并替换 `backend/media/ads/` 下的文件；只需保持字段结构不变，刷新页面即生效。

## API 一览

所有接口正常流程均返回 **HTTP 200** 与真实 JSON 数据（仅无效密钥返回 401、不存在的分类/需求编号返回 404、表单非法参数返回 422、非白名单来源的 CORS 预检返回 400）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务健康检查、SQLite 行数、端口配置与生效的 CORS 配置 |
| GET | `/api/overview` | 分类数、应用数、新闻数、开源项目数、数据源在线数、更新时间 |
| GET | `/api/site` | 品牌、Hero、分类留白位、联系区、页脚配置 |
| GET | `/api/ads` | 广告栏配置（文案、按钮留白位、视频列表） |
| GET | `/api/categories` | 7 个分类及各自应用数 / 相关资讯数 / 开源项目数 |
| GET | `/api/categories/{slug}` | 分类详情：应用、资讯（含 `matched` 标记）、开源项目；财经附行情 |
| POST | `/api/categories/{slug}/refresh` | 真实刷新该分类的新闻、开源项目与行情，返回最新详情 |
| GET | `/api/apps` | 应用目录，可按 `category` 过滤 |
| GET | `/api/apps/featured?limit=8` | 编辑精选应用 |
| GET | `/api/news?limit=&offset=&group=&category=&q=` | 新闻分页与筛选；`group` 支持 `all/cn/global/official` |
| GET | `/api/news/ticker?limit=12` | 快讯栏数据 |
| POST | `/api/news/refresh` | 真实抓取全部新闻源并入库（8 秒内重复调用返回 `skipped: true`） |
| GET | `/api/market/indices` | 5 个指数实时行情（缓存 60 秒） |
| POST | `/api/contact` | 提交定制需求，写入 SQLite 并返回需求编号 |
| GET | `/api/contact/{ticket_no}` | 按需求编号查询受理状态 |
| GET | `/api/admin/config` | 读取后台配置（需 `X-Admin-Key`） |
| PUT | `/api/admin/config` | 保存广告栏与留白位配置（需 `X-Admin-Key`） |
| POST | `/api/admin/upload` | 上传视频 / 图片素材到 `media/ads/`（需 `X-Admin-Key`） |
| GET | `/media/ads/*` | 静态广告素材访问 |
| GET | `/`, `/category/:slug`, `/admin` | 前端 SPA 页面（由 FastAPI 托管） |

## 项目结构

```text
D:\msx-ai
├─ backend
│  ├─ app
│  │  ├─ main.py            # FastAPI 应用、CORS、全部 API
│  │  ├─ config.py          # 端口、CORS 白名单、路径、密钥、TTL
│  │  ├─ database.py        # SQLite 表结构与读写
│  │  ├─ content.py         # 内容/配置读写、校验、媒体列表
│  │  └─ services
│  │     ├─ news.py         # 15 个新闻源抓取、AI 过滤、分类打标、入库
│  │     ├─ repos.py        # GitHub 实时检索与相关性过滤
│  │     └─ market.py       # 腾讯行情抓取与缓存
│  ├─ run.py                # 后端统一入口（默认 127.0.0.1:8003，支持 --reload）
│  ├─ content
│  │  ├─ categories.json    # 7 个分类（文案、配色、图标、关键词、GitHub 查询）
│  │  ├─ apps.json          # 42 款真实 AI 应用目录
│  │  ├─ ad_config.json     # 广告栏配置（可后台替换）
│  │  └─ site_config.json   # 站点文案、留白位、联系区、页脚配置
│  ├─ media/ads             # 广告视频、封面及 AI 生成源图
│  ├─ data/msx.db           # SQLite 热缓存（新闻/开源/行情/需求/抓取日志）
│  ├─ scripts
│  │  ├─ warm_data.py       # 抓取真实数据预热 SQLite
│  │  └─ smoke_test.py      # 全量 API + CORS 冒烟测试（默认请求 8003）
│  ├─ requirements.txt
│  └─ .env.example
├─ frontend
│  ├─ public/runtime-config.js  # 运行时 API_BASE 覆盖入口（构建后可直接修改）
│  ├─ .env.development          # 开发：VITE_API_BASE=http://127.0.0.1:8003
│  ├─ .env.production           # 生产：VITE_API_BASE 留空（同源）
│  ├─ .env.example              # 环境变量说明
│  ├─ vite.config.ts            # 端口 5176、strictPort、代理目标 8003
│  ├─ src
│  │  ├─ pages              # HomePage / CategoryPage / AdminPage / NotFoundPage
│  │  ├─ components         # AdBar / NewsTicker / Hero / CategoryGrid / NewsSection ...
│  │  ├─ lib                # API 封装（API_BASE / mediaUrl）、类型、格式化、站点上下文
│  │  └─ styles.css         # 设计系统与响应式样式
│  ├─ dist                  # 已构建产物（单端口部署由 FastAPI 托管）
│  └─ package.json
├─ docs/screenshots         # 桌面端与移动端截图
├─ start.bat                # 一键启动（FastAPI 8003 托管前端）
├─ dev-backend.bat          # 后端 8003 热重载
├─ dev-frontend.bat         # 前端 5176 开发服务器
└─ README.md
```

## 内容与素材维护速查

- **换广告文案 / 按钮留白位**：打开 `/admin` 修改并保存；或编辑 `backend/content/ad_config.json`。
- **换广告视频**：在 `/admin` 对应素材行点击「上传 / 替换视频」，或把 MP4/WebM 放进 `backend/media/ads/` 后在配置中填写 `/media/ads/文件名.mp4`；也可直接填写外部 `https://...mp4` 地址。
- **换留白位**：在 `/admin` 的「分类留白位」中修改标签、标题、说明、按钮文案、链接、预选需求类型，支持增删（最多 8 个）。
- **新增分类**：在 `backend/content/categories.json` 追加对象（`slug/name/en/index/icon/color/tint/description/keywords/strong_keywords/github_query`），并在 `apps.json` 添加应用、`frontend/src/components/Icons.tsx` 中按需补充图标映射（未知图标会回退为星形图标）。重新构建前端后生效。
- **刷新真实数据**：首页或分类页的刷新按钮；或执行 `backend/.venv/Scripts/python.exe backend/scripts/warm_data.py`；服务运行期间新闻每 10 分钟自动检查更新。
- **修改端口**：同时修改 `backend/.env`（`MSX_BACKEND_PORT` / `MSX_FRONTEND_PORT`）、`frontend/vite.config.ts`（`FRONTEND_PORT` 与 `BACKEND_TARGET`）、`frontend/.env.development`（`VITE_API_BASE`）及启动脚本；后端默认 CORS 白名单会随端口环境变量自动生成。

## 验证记录

在交付环境（Windows，后端 `http://127.0.0.1:8003`）执行：

```bash
backend\.venv\Scripts\python.exe backend\scripts\smoke_test.py
```

结果：**42 个请求，40 个通过，0 个失败**；2 个非 200 均为负向安全用例（不带密钥访问 `/api/admin/config` 返回 401、非白名单来源 `https://evil.example` 的预检返回 400）。其余请求全部返回 200 与真实数据，包括：

- 首页初始化所需接口、3 个广告视频 / 封面静态资源；
- **CORS 专项**：来自 `http://127.0.0.1:5176` 的 `POST /api/contact`、`PUT /api/admin/config`、`POST /api/admin/upload` 预检全部 200，并回显 `Access-Control-Allow-Origin`、允许方法（含 POST/PUT/GET）与允许头（含 `X-Admin-Key`、`Content-Type`）；`http://localhost:5176` 与 `http://192.168.1.50:5176` 正常；`https://evil.example` 无 ACAO 且预检 400；
- 4 组新闻筛选、快讯、新闻刷新（真实抓取 15 个源）；
- 7 个分类详情（每类 6 款应用、4 条资讯、≥3 个开源项目，财经含 5 个行情指数）；
- 联系表单提交 → 需求编号查询（测试后已清理测试记录）；
- 后台配置读取 / 保存、视频上传与回放；
- 分类刷新（真实新闻 + GitHub + 行情）；
- 3 个 SPA 路由（`/`、`/category/finance`、`/admin`）。

浏览器端（Chromium）对三种运行方式分别验证：
- 外部官网跳转：正常浏览器中点击 PettiChat「访问官网」直接在新标签页打开 `http://www.pettichat.com.cn`；模拟 `window.open` 被拦截时显示外部链接兜底弹窗，可复制链接、再次打开或关闭（5176 与 8003 均已验证）。


1. **前后端分离开发**：打开 `http://127.0.0.1:5176`，页面发出的 API / 媒体请求全部指向 `http://127.0.0.1:8003`（0 个请求指向 5176 的 `/api`），无 CORS 报错；跨域后台配置读取、保存（PUT + `X-Admin-Key` 预检）与联系表单提交（POST JSON 预检）均成功；广告视频从 8003 加载并自动播放。
2. **单端口生产构建**：打开 `http://127.0.0.1:8003`，API 与媒体全部同源相对路径，页面、视频、后台均正常。
3. **独立部署模拟**：用 `npm run preview` 在 5176 托管 `dist`，通过 `dist/runtime-config.js` 设置 `API_BASE=http://127.0.0.1:8003`，页面直接跨域请求 8003 成功，证明构建产物无需重新构建即可切换后端地址。

### 截图

| 页面 | 截图 |
| --- | --- |
| 首页 · 桌面端 | ![首页桌面端](docs/screenshots/home-desktop.png) |
| 首页 · 移动端 | ![首页移动端](docs/screenshots/home-mobile.png) |
| 分类详情 · 财经（含实时行情） | ![财经分类](docs/screenshots/category-finance.png) |
| 分类详情 · 宠物（含最新快讯补位） | ![宠物分类](docs/screenshots/category-pet.png) |
| 分类详情 · 移动端 | ![恋爱分类移动端](docs/screenshots/category-love-mobile.png) |
| 内容维护台 · 桌面端 | ![内容维护台](docs/screenshots/admin.png) |
| 内容维护台 · 移动端 | ![内容维护台移动端](docs/screenshots/admin-mobile.png) |
| 移动端导航 | ![移动端菜单](docs/screenshots/mobile-menu.png) |
| 联系表单提交成功 | ![联系成功](docs/screenshots/contact-success.png) |
| 外部链接兜底弹窗（弹窗被拦截时） | ![外部链接兜底弹窗](docs/screenshots/external-link-dialog.png) |

## 部署与安全提示

- 默认监听 `127.0.0.1:8003`，仅本机可访问；如需对外提供服务，请在前面加 Nginx / Caddy 反向代理并启用 HTTPS，不要把 Uvicorn 直接暴露到公网。
- 正式部署前修改 `MSX_ADMIN_KEY`，并同步修改 `frontend/src/pages/AdminPage.tsx` 的默认预填密钥或在后台页面手动输入新密钥。
- 独立域名部署时，务必把前端生产来源写入 `backend/.env` 的 `MSX_CORS_ORIGINS`，并将 `MSX_CORS_ORIGIN_REGEX=` 设为空以关闭本地/内网正则；前端 `API_BASE` 指向后端 HTTPS 地址。
- `GITHUB_TOKEN` 为可选配置；匿名访问 GitHub Search API 时，频繁刷新可能触发限流，此时分类刷新会返回 200 并保留上次缓存的开源项目，页面会提示“GitHub 暂时受限，已保留缓存”。
- 外部新闻与产品链接均为第三方内容，链接有效性受对方站点策略影响；应用卡片与新闻卡片均在新窗口打开原文。
- 本项目的 SQLite 仅存储聚合缓存与用户主动提交的需求信息；联系表单信息只用于需求沟通。
