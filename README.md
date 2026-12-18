# servercraft-app-workstation

ServerCraft 的独立 Workstation 插件：**在自己的受管主机上创建、打开和管理隔离的 Claude 工作机**。

## 它解决什么

Workstation 原本是本机 Docker Desktop 上的一套隔离桌面。这个插件把它放进 ServerCraft 的
「操作系统」里：

- **工作机是对象**：一台工作机有自己的 Claude 登录数据、浏览器资料、机器身份、显示端口和
  一个固定出口；用户看到的是「打开桌面 / 停止 / 启动 / 日志 / 删除」，不是容器和端口。
- **一台主机可以有多台工作机**：每台有独立数据卷和 Relay 工作机出口，共享已经构建好的
  Workstation 桌面镜像。
- **默认用 RelayCraft 做出网**：选一个 Relay 节点，ServerCraft 为该工作机创建独立的
  「工作机出口」；这个工作机只从该节点出网，节点不可用时不自动切换。没有 Relay 的用户可以
  在高级选项里填已有的 SOCKS5。
- **控制面在 ServerCraft**：没有单独的 Workstation 网页后台。ServerCraft 管服务器、资源检查、
  出口、生命周期和本机入口；Workstation 自己的桌面仍是实际工作的地方。
- **不暴露桌面端口**：桌面只监听服务器的回环地址，由 ServerCraft 建 SSH 隧道送到操作者
  本机的回环地址，再由宿主尝试在系统浏览器打开（插件同时保留可复制的本机地址）。

## 依赖

这是 ServerCraft **0.2.0 / SDK 1.3** 的应用，依赖宿主新增的通用能力：

- `stacks.*`：受控工作机栈（`servercraft.stack/1`）的校验、构建、启动、状态、日志、删除和
  回环入口；不开放任意 shell/任意宿主机挂载。
- `egress.*`：列出 Relay 节点、创建工作机出口、吊销出口。
- `hosts.*`：受管主机目录（`platform` / `access` / `arch` / `wslDistro` / `capabilities`），
  主机选择器据此显示平台标识；旧宿主回退到 `servers.list`。
- 权限：`servers:read`、`apps:open`、`stacks:read`、`stacks:write`、`stacks:open`、
  `egress:use`、`clipboard:write`。

Relay 侧需要 RelayCraft **0.4** 的工作机出口支持和 `relay-gateway` 镜像。一个 Relay 网络仍只
需要一套控制面；原有节点可直接复用，同一节点可以同时服务普通 Relay 用户和多台工作机。
每台工作机在 Relay 中占一条独立 grant，有自己的凭证、轮换、用量和吊销关系。

受管主机当前支持 **Linux SSH** 与 **Windows SSH**。Linux 主机需要 Docker Engine + Compose
（v2）、`/dev/net/tun` 和足够的内存/磁盘；Windows 主机由 ServerCraft 通过 **WSL2 Ubuntu
里的 Docker Engine** 运行 Linux 容器。ServerCraft 的主机编辑页可以检查并准备 Workstation
运行环境（启用 WSL2 时可能需要一次 Windows 重启）；插件只做预检，不会自己安装 Docker
或改内核。macOS 与本机 Docker 模式暂未纳入本轮验收。

## 使用

1. 在 ServerCraft 应用市场安装 **Workstation**。先按 RelayCraft 的方式部署控制面和至少一个
   出口节点（或准备一个 Docker 容器网络能访问的 SOCKS5）。
2. 打开 Workstation，选择主机（Linux 服务器、Windows 主机等），点「新建工作机」。
3. 填名字，选一个 **RelayCraft 固定出口**（推荐）或「已有 SOCKS5」。内存默认 6GB、显示
   倍率默认 1×；更多设置里可以改内存、倍率和可选的构建代理。2× 更清晰，但像素量和带宽约
   为 1× 的三倍，浏览器窗口较宽时还可能触发 Selkies 的 4080 像素宽度上限导致鼠标坐标偏移；
   如果遇到鼠标位置不准或卡顿，先用 1×。
4. 点「创建并启动」。第一次会：
   - 检查服务器环境；
   - 为该工作机创建 Relay 工作机出口（一次性登记凭证只交给连接器）；
   - 获取固定源码归档、校验 SHA-256、在服务器上构建 Workstation desktop 镜像；
   - 写入配置并启动 `relay-gateway` → `net` → `desktop`；
   - 等待桌面端口就绪并记录。
   这可能需要较长时间，界面会显示构建/启动阶段。已经构建过的镜像会被复用。
5. 创建成功后点击「打开桌面」。宿主会在系统浏览器打开 Workstation 自己的桌面；在里面
   可以正常使用 Claude Desktop、Claude Code、Chrome 和 Workstation 自带的自检/更新。

工作机卡片上的「出口 · 节点名 · 固定」表示它只固定用那个 Relay 节点。每台工作机只绑定一个
出口，不支持桌面里按应用分流。删除时默认保留登录数据；选择永久删除数据需要再次输入名字确认。
删除会吊销这台工作机自己的 Relay 工作机出口，不影响其他工作机或普通用户。

## 数据与网络路径

```text
ServerCraft 控制面（应用 / 本机入口）
  │ 创建：egress.bindRelay → 工作机出口对象
  │ 打开：SSH 隧道 127.0.0.1:<随机> → 服务器 127.0.0.1:<端口>
  ▼
服务器上的工作机栈（隔离的 Docker 网络）
  desktop（Workstation 桌面，network_mode: service:net）
      │ 全部流量 → TUN
      ▼
    net（sing-box TUN，cap NET_ADMIN + /dev/net/tun）
      │ SOCKS5
      ▼
    relay-gateway（固定节点连接器）
      │ Shadowsocks
      ▼
    固定的 Relay 节点 → 互联网
```

`relay-gateway` 的 SOCKS5 **不发布到宿主机**，只在工作机私有 Docker 网络内可达。连接器把
一次性登记凭证换成自己的设备密钥和 refresh token（存在自己的工作机数据卷里），随后按
工作机权限读取固定节点的授权并跟随同节点凭证轮换。它每隔一段时间检查一次配置，出口被
吊销后会在一个轮询周期内关闭本地代理。Relay 管理员 token 和节点长期私钥都不进入这个插件
或工作机。

所用的栈文件/环境变量由 `src/lib/stack.ts` 生成：

- desktop 镜像固定从上游提交 `01632c7c1931` 的干净归档构建，源归档的 SHA-256 也固定；
- `sing-box` 固定到 `v1.14.9` 的 manifest digest；
- relay-gateway 固定到 RelayCraft 0.4 的连接器镜像；
- 工作机内 `TZ / LANG / SELKIES_*` 等设置保留上游默认的洛杉矶时区和英文桌面环境；
- 第一版不挂载宿主机目录、不启用 `hostrun`，也不支持宿主机文件共享。

## 开发

```bash
# 本机 Node 24 可能因原生模块签名报 ERR_DLOPEN_FAILED；用 Node 22 即可
export PATH="$HOME/.nvm/versions/node/v22.23.2/bin:$PATH"
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

产物：`dist/app.js`（IIFE 单文件，CSS 内联）。

本地没有宿主注入时打开页面会显示连接错误态。真实功能要在已接入 `stacks.*` / `egress.*` 的
ServerCraft 0.2.0 中加载。可在 `pnpm dev` 时自行在 `index.html` 放一份
`src-tauri/../public/plugins/servercraft-plugin-sdk.js`，但需要宿主上下文才能调用。

### 目录

```text
app.json                        ServerCraft 清单
assets/workstation-desktop.tar.gz   clean-room 桌面构建上下文归档
src/
  App.vue                       工作机列表、服务器/Relay 选项、创建/删除/打开编排
  components/
    WorkstationCard.vue         工作机卡片
    CreateWorkstationModal.vue  新建向导与构建进度
    LogsModal.vue               容器日志
    RemoveWorkstationModal.vue  删除与数据保留/永久删除选择
  api/sdk.ts                    宿主 Plugin SDK 单例
  api/host.ts                   stacks.* / egress.* 的浏览器侧封装
  lib/release.ts                上游、镜像和版本的固定值
  lib/stack.ts                  Workstation stack spec 生成器（纯函数）
  lib/stack.test.ts             工作机栈契约测试（Vitest）
  types/host.ts                 命令/事件类型
  styles.css                    自包含的暗/浅色主题和布局
```

工作机栈构建只产生声明式 JSON，不直接执行命令；脚本、环境变量和值都经过宿主校验。构建
源的下载、校验、构建和部署由 ServerCraft 的 `stacks.*` 完成。

## 发布

1. 把本仓库推到 `imore-fun/servercraft-app-workstation`，启用 GitHub Actions Pages；
   `.github/workflows/pages.yml` 会在 `main` / `v*` tag 上构建 `dist/app.js` 并发布。
2. 更新 `app.json` 的 `version`（以及 bundle URL 的 `?v=`），打不可变 tag。
3. 在 `servercraft-apps` 的 `marketplace.json` 加：
   `{ "repo": "imore-fun/servercraft-app-workstation", "branch": "v0.1.0", "path": "app.json" }`。

`DESKTOP_SOURCE_URL` 指向本仓库不可变 tag 下的 clean-room 桌面源码归档（jsDelivr 地址）。
改版本时必须同步重新生成 `assets/workstation-desktop.tar.gz`、更新 `DESKTOP_SOURCE_SHA256`，
并 review `sing-box` 镜像 digest 和 relay-gateway 镜像版本。

## 边界

- 第一版**不支持**：hostrun、任意宿主机目录挂载、共享目录、自动部署 RelayCraft、自动更新
  Workstation 版本、备份/恢复、团队共享、公网访问、代理认证、工作机配额/计费用量页面。
- 一台工作机绑定**一个 Relay 节点**。固定节点不等于固定公网出口 IP；节点离线/吊销时没有
  fallback，也不退回直连。这是 Workstation 的产品前提，不是故障。
- Workstation 隔离的是 Claude 看到的环境，**不是防恶意代码的安全沙箱**；请遵守 Claude 条款，
  不把它宣传成“防封号”或绝对匿名保证。
- RelayCraft 的 `relay-gateway` 镜像必须在 ServerCraft 0.2.0 对应版本可用。当前部署所需的
  `stacks.*`/`egress.*` 和旧版 ServerCraft 不兼容。
- 许可证：新增的 Rust core 与插件代码归项目所有者；第三方运行时（webtop / Selkies /
  Docker / Claude / Chrome 等）按自己的许可证与条款使用，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
