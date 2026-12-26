# VPS 剩余价值计算器

> 一个精美的单页 Web 应用，用于精确计算 VPS 订阅的剩余价值，并生成标准化交易帖。

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

## 在线预览

访问 [vpscalc.seaya.link](https://vpscalc.seaya.link)

## 功能特性

- **精确日期计算**：支持闰年/闰月，按实际日历天数计算剩余价值
- **实时汇率**：自动获取 USD/CNY/EUR/GBP/JPY 汇率，失败时自动降级
- **交易帖生成**：一键生成 Markdown / 纯文本格式交易帖，支持导出为图片
- **溢价/折价计算**：支持设置溢价或折价，自动汇总到最终价值
- **响应式布局**：完美适配桌面端、平板和移动端
- **Glassmorphism 设计**：毛玻璃界面，默认使用随主题变化的渐变，可选自定义背景图
- **主题切换**：支持深色/浅色/自动模式
- **表单持久化**：输入内容自动保存到 localStorage

## 技术栈

- **React 18** + **TypeScript** (strict mode)
- **Vite** 构建工具
- **Tailwind CSS** 样式框架
- **shadcn/ui** 组件库
- **Lucide React** 图标库

## 本地开发

### 前置要求

- Node.js >= 18
- npm >= 9

### 安装依赖

```bash
npm install
```

### 启动开发服务器

```bash
npm run dev
```

开发服务器默认运行在 `http://localhost:5173`

### 构建生产版本

```bash
npm run build
```

构建产物输出到 `dist/` 目录。

## 部署

本项目为纯前端静态应用，构建后仅需部署 `dist/` 目录中的文件。

### 一键部署

点击下方按钮即可将项目直接部署到对应平台（需先授权连接 GitHub 仓库）：

| 平台 | 按钮 |
|------|------|
| **Vercel** | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FSeameee%2Fvps_calc&project-name=vps-calc&repo-name=vps-calc) |
| **Netlify** | [![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/Seameee/vps_calc) |

### 命令行部署

```bash
# 构建生产版本
npm run build

# 使用 Vercel CLI
npm i -g vercel
vercel --prod

# 使用 Netlify CLI
npm i -g netlify-cli
netlify deploy --prod --dir=dist

# 使用 Wrangler (Cloudflare Pages)
npm i -g wrangler
wrangler pages deploy dist --project-name=vps-calc
```

### 手动部署

1. 执行 `npm run build` 构建生产版本
2. 将 `dist/` 目录中的文件上传到任意静态托管服务（Nginx、Apache、对象存储等）
3. 确保配置所有路由重定向到 `index.html`（SPA 路由）

### 自定义背景图

在构建前设置 `VITE_BG_API_URL` 可以更换背景。变量留空或未设置时，页面使用内置渐变背景。

#### Vercel

1. 进入项目的 **Settings → Environment Variables**。
2. 添加 `VITE_BG_API_URL`，值填图片的 HTTPS 地址。正式站点选择 **Production**。
3. 保存后重新部署。

#### Netlify

1. 进入项目的 **Project configuration → Environment variables**。
2. 添加 `VITE_BG_API_URL`，值填图片的 HTTPS 地址。变量范围保留默认值，或选 **Builds**；只想在正式站点使用时，只给 **Production** 设置值。
3. 保存后到 **Deploys** 触发一次新的构建。

如果是手动上传 `dist/`，按下面的本地方法配置并重新构建。后台变量不会写进已经生成的文件。

#### 本地开发

在项目根目录的 `.env.local` 中填入图片地址（模板见 [`.env.example`](.env.example)）：

```dotenv
VITE_BG_API_URL=https://images.example.com/daily.webp
```

修改后重启开发服务器。手动部署时，重新运行 `npm run build`，再上传 `dist/`。

URL 可以指向图片文件，也可以指向直接返回图片的 API；不支持返回 JSON 的接口。如果 API 会跳转到其他域名，填写跳转后的图片 URL。URL 会写入前端文件，不要带访问令牌。

## 项目结构

```
vps_calc/
├── public/              # 静态资源
├── src/
│   ├── components/      # React 组件
│   │   ├── ui/          # shadcn/ui 组件
│   │   ├── layout/      # 布局组件（Header, Footer, Background 等）
│   │   ├── calculator/  # 计算器相关组件
│   │   └── trade-post/  # 交易帖生成组件
│   ├── hooks/           # 自定义 React Hooks
│   ├── types/           # TypeScript 类型定义
│   ├── utils/           # 工具函数
│   ├── lib/             # 库配置（cn() 工具函数等）
│   ├── App.tsx          # 根组件
│   └── main.tsx         # 应用入口
├── index.html
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

## API 依赖

汇率按下列顺序尝试，前一个源失败或超时后自动降级（每个源独立 5 秒超时）：

1. `https://open.er-api.com/v6/latest/{base}`（免费，无需 Key）
2. `https://api.exchangerate-api.com/v4/latest/{base}`（免费，无需 Key）
3. `https://api.frankfurter.dev/v1/latest?base={base}`（欧洲央行参考汇率，免费，无需 Key）

成功结果写入 localStorage 并缓存 1 小时；三个源全部失败时退回内置硬编码汇率。

## 浏览器兼容性

- Chrome >= 90
- Firefox >= 88
- Safari >= 14
- Edge >= 90

## 许可证

本项目采用 [MITNC-1.1 许可证](LICENSE)（MIT + No Capture：按行为规则排除对公众限制科研、或把前沿模型仅提供给 VIP 小圈子的 AI 实验室，如 Anthropic）。

## 贡献

欢迎提交 Issue 和 Pull Request。请确保在提交前运行 `npm run lint` 和 `npx tsc --noEmit` 检查代码。
