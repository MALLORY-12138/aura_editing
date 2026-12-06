# Tidal Bloom — 协同视频粗剪与桌面端全栈应用

Tidal Bloom 是一个面向视频粗剪与创意方向协同的桌面端 / Web 全栈应用，支持素材导入、情感曲线（Emotional Arc）拖拽塑造、多段故事线编排、粗剪版本生成以及剪辑清单导出。

项目采用 **Express (`server.ts`) + Vite 中间件单服务一体化架构** 搭配 **Electron 固定窗口桌面端**（视口严格锁定为 **`1440 × 960`**，不可拉伸、不可最大化、禁用系统全屏与缩放），既可在本地一步拉起「前后端联调 + 桌面窗口实时预览」，也可直接打包 Windows / macOS 安装包。

---

## 环境要求

- **Node.js**：建议 `v22.x` 及以上（附带 `npm`）
- **操作系统**：
  - Windows 10 / 11（用于本地运行与打包 `.exe`）
  - macOS 12+（用于本地运行与打包 `.dmg` / `.app`）

---

## 本地初始化与打开方式（还没有本地目录时）

1. **下载或克隆项目到本地目录**：
   - 若已关联 GitHub 仓库：`git clone <仓库地址>` 后进入目录；
   - 或在 AI Studio 右上角下载项目压缩包并解压到本地文件夹，使用 VS Code / 终端打开该目录。

2. **安装依赖**：

   ```bash
   npm install
   ```

3. **前后端 + 桌面端同步联调（推荐）**：

   ```bash
   npm run desktop:dev
   ```

   该命令会统一启动 `server.ts`（在 `3000` 端口同时提供 `/api/*` 后端接口与 Vite 前端热更新服务），待 `/api/health` 就绪后自动弹出固定 `1440 × 960` 的 **Tidal Bloom** 桌面端窗口：
   - 修改 `src/` 前端界面会实时生效；
   - 修改 `server.ts` 后端接口可直接与桌面端界面联调，草稿会自动同步保存在服务端 `data/projects/tidal-bloom.json`（同时保留浏览器/桌面端本地 `localStorage` 兜底）。

4. **浏览器按 `1440 × 960` 桌面比例预览（仅 Web + 后端联调）**：

   ```bash
   npm run dev
   ```

   打开 `http://localhost:3000`，在 Chrome/Edge 按 `F12` 开启设备模拟并设置视口为 `1440 × 960`，即可直接按桌面端等比例预览并与 `/api/*` 后端交互。

5. **本地构建预览（Electron 加载静态产物）**：

   ```bash
   npm run desktop:preview
   ```

---

## 打包 Windows / macOS 桌面安装包

打包产物统一输出至项目根目录下的 `release/` 文件夹：

- **Windows（生成 `.exe` 安装包与免安装便携版，需在 Windows 环境下运行）**：

  ```bash
  npm run desktop:build:win
  ```

  打包完成后，打开 `release/` 目录即可双击运行 `.exe` 安装包或 `release/win-unpacked/Tidal Bloom.exe`。

- **macOS（生成 `.dmg` 与 `.zip`，需在 macOS 环境下运行）**：

  ```bash
  npm run desktop:build:mac
  ```

  打包完成后，打开 `release/` 目录双击 `.dmg` 拖入「应用程序」（或解压 `.zip` 运行 `Tidal Bloom.app`）。

- **快速生成未打包可执行目录**：

  ```bash
  npm run desktop:pack
  ```

> **提示**：单独打包成离线桌面端时页面通过本地 `file://` 加载，会自动降级使用本地存储；若希望离线安装包也连接远程后端，请在构建前配置环境变量 `VITE_API_BASE_URL` 指向已部署的后端地址。

---

## 后端接口说明（`server.ts`）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/health` | 健康检查，确认服务与端口 `3000` 正常就绪 |
| `GET /api/projects/:projectId` | 读取服务端保存的项目草稿（默认 `tidal-bloom`） |
| `PUT /api/projects/:projectId` | 校验并持久化项目草稿至 `data/projects/<projectId>.json` |

---

## 桌面端窗口与交互说明

- **固定尺寸锁定**：窗口内容区严格锁定为 `1440 × 960`（`useContentSize: true`），`resizable: false`、`maximizable: false`、`fullscreenable: false`。
- **标题栏控制**：使用系统标准窗口边框，仅保留 **最小化** 与 **关闭** 按钮。
- **防缩放与防变形**：禁用 `Ctrl/Cmd + +/-/0`、`F11` 及系统菜单缩放；播放器全屏按钮切换为窗口内「剧场模式」覆盖预览（按 `Esc` 退出）。

---

## 常用脚本说明

| 命令 | 用途 |
| --- | --- |
| `npm run desktop:dev` | 启动 Express + Vite 一体化服务并打开 Electron 桌面端 |
| `npm run dev` | 启动 Express + Vite 一体化开发服务（端口 `3000`） |
| `npm run start` | 以生产模式运行 `node server.ts`（配合 `npm run build`） |
| `npm run desktop:preview` | 构建前端产物并在 Electron 中预览 |
| `npm run desktop:pack` | 打包生成 `release/*-unpacked` 免安装目录 |
| `npm run desktop:build:win` | 构建 Windows `.exe` 安装包与便携版 |
| `npm run desktop:build:mac` | 构建 macOS `.dmg` 与 `.zip` 安装包 |
| `npm run build` | 构建前端生产静态资源至 `dist/` |
| `npm run lint` | 执行 TypeScript 类型检查（`tsc --noEmit`） |
| `npm run clean` | 清理 `dist/` 与 `release/` 构建产物 |

---

## 目录结构

```text
.
├── server.ts               # Express 后端接口 + Vite 开发中间件 / 生产静态托管入口
├── electron/
│   ├── main.cjs            # Electron 主进程（锁定 1440×960 窗口、禁用缩放与全屏）
│   └── preload.cjs         # 预加载脚本（上下文隔离与缩放上限锁定）
├── scripts/
│   └── desktop-dev.mjs     # 等待 /api/health 就绪后拉起 Electron 的开发脚本
├── src/
│   ├── api/
│   │   └── projectClient.ts # 前端草稿与后端 /api/projects 同步客户端
│   ├── assets/images/      # 本地打包的示例视频帧图片资源
│   ├── components/         # RoughCutWorkspace、DetailedEditWorkspace、EmotionalArcEditor 等
│   ├── data/               # 初始项目与分段配置
│   ├── App.tsx             # 固定 1440×960 容器与本地+服务端双写持久化
│   └── index.css           # Tailwind CSS 全局样式
├── electron-builder.yml    # Windows / macOS 桌面端打包配置
├── package.json            # 项目依赖与桌面端/全栈脚本
├── vite.config.ts          # Vite 配置（启用 base: './' 以适配桌面端本地文件加载）
└── README.md               # 项目初始化、全栈联调与桌面端打包文档
```
