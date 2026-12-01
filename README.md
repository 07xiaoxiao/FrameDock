<p align="center">
  <img src="dashboard/public/framedock-mark.png" alt="FrameDock" width="80">
</p>

<h1 align="center">FrameDock</h1>

<p align="center"><strong>可自部署的 Muse API 网关</strong><br>用一个 API 接入文字对话、生图和视频。</p>

<p align="center">
  <strong><a href="https://muse.acctt.top/admin/login/">在线预览</a></strong> · <a href="#快速开始">快速开始</a> · <a href="#api-接入">API 接入</a> · <a href="#部署">部署</a> · <a href="#许可证">MIT 许可证</a>
</p>

<p align="center">在线预览打开 FrameDock 登录页，登录后可进入后台。</p>

## 后台截图

![FrameDock 账号管理页面，显示演示账号的额度、可用状态和最后使用时间](branding/dashboard-preview.jpg)

## 功能

- **Muse 账号池**：按用户隔离账号，支持手动、批量和浏览器登录导入。额度可以后台刷新，刷新期间仍显示上次结果和时间。
- **API Key 和用量**：可创建多个客户端 Key，查看每个 Key 的模型用量、请求记录及生成任务。
- **文字、图片和视频**：支持 OpenAI 风格的流式对话、同步生图、参考图编辑与异步生成任务。
- **中英文管理后台**：支持邮箱验证码、GitHub 和 Google 登录，提供用户、角色和菜单权限管理。

## 快速开始

需要 Python 3.11+、Node.js 22.13+，以及可用的 Chrome 或 Chromium。浏览器用于网页登录和直连失败时的回退。

1. 将 [`.env.example`](.env.example) 复制为 `.env`。`FRAMEDOCK_KEY` 可留空，首次启动时会生成并保存随机服务主 Key。如需启用直连，将 `FRAMEDOCK_DIRECT_CHAT` 和 `FRAMEDOCK_DIRECT_MEDIA` 设为 `1`。
2. 安装依赖，然后启动 API。

   ```sh
   python -m pip install -r requirements.txt
   python -m uvicorn app:app --host 127.0.0.1 --port 18610
   ```

3. 将 [后台配置示例](dashboard/.env.example) 复制为 `dashboard/.env.local`，填入至少 8 个字符的 `FRAMEDOCK_ADMIN_PASSWORD`。管理员账号默认是 `admin`，可通过 `FRAMEDOCK_ADMIN_USERNAME` 修改。使用账号密码登录时可以省去 SMTP 和 OAuth 配置。

   ```sh
   cd dashboard
   npm ci
   npm run dev
   ```

4. 打开终端显示的 Vite 地址并访问 `/admin/login/`。用配置的账号密码登录，在「账号管理」导入自己的 Muse 账号，再到「Key 管理」创建客户端 Key。

发送一个文字对话请求，将 `YOUR_CLIENT_KEY` 换成刚创建的客户端 Key。

```sh
curl http://127.0.0.1:18610/v1/chat/completions \
  -H 'Authorization: Bearer YOUR_CLIENT_KEY' \
  -H 'Content-Type: application/json' \
  -d '{"model":"muse-spark","messages":[{"role":"user","content":"你好"}]}'
```

## 管理员登录与旧配置升级

部署者通过环境变量配置管理员账号密码。普通用户也可在「注册账号」页面选择「账号密码注册」，填写账号和至少 8 个字符的密码。新账号归入「用户」角色，角色禁用时暂停普通用户注册和登录。生产环境将后台配置写入私有环境文件，并设置实际的 `FRAMEDOCK_ADMIN_PUBLIC_ORIGIN`。可设置独立的 `FRAMEDOCK_ADMIN_SESSION_SECRET`，使用至少 32 个字符的随机值。

已有实例可继续读取旧环境变量，设置了同名的新版 `FRAMEDOCK_*` 时以新版为准。管理员账号密码登录需要显式填写 `FRAMEDOCK_ADMIN_PASSWORD`。

## GitHub 和 Google 快捷登录

在各自平台注册 OAuth 客户端，并将凭证填入后台服务的私有环境文件。本机使用 `dashboard/.env.local`，systemd 部署使用 `/etc/framedock-muse/admin.env`。

| 登录方式 | 环境变量 | 回调路径 |
| --- | --- | --- |
| GitHub | `FRAMEDOCK_ADMIN_GITHUB_CLIENT_ID`、`FRAMEDOCK_ADMIN_GITHUB_CLIENT_SECRET` | `/api/local-admin/oauth/github/callback` |
| Google | `FRAMEDOCK_ADMIN_GOOGLE_CLIENT_ID`、`FRAMEDOCK_ADMIN_GOOGLE_CLIENT_SECRET` | `/api/local-admin/oauth/google/callback` |

在注册表单中填写完整的 HTTPS 回调地址，域名应与 `FRAMEDOCK_ADMIN_PUBLIC_ORIGIN` 一致。首次完成 GitHub 或 Google 授权会创建并登录普通用户账号。若平台返回已验证的邮箱，会填入用户管理的「联系方式」。

## 邮箱验证码注册和登录

在后台服务的私有环境文件中设置 `FRAMEDOCK_ADMIN_SMTP_FROM`、`FRAMEDOCK_ADMIN_SMTP_HOST`、`FRAMEDOCK_ADMIN_SMTP_PASSWORD` 和独立的 `FRAMEDOCK_ADMIN_EMAIL_CODE_SECRET`。验证码密钥至少 32 个字符。SMTP 默认用 465 端口，也可以用 `FRAMEDOCK_ADMIN_SMTP_PORT=587` 配置 STARTTLS。SMTP 用户名和发信地址不同时，设置 `FRAMEDOCK_ADMIN_SMTP_USER`。

在登录页填写邮箱和 6 位验证码。首次验证会自动创建普通用户账号并登录，已开通邮箱登录的用户会直接进入原账号。验证码 10 分钟内有效，60 秒后可重发。

用已有邮箱登录过的用户首次使用 Google 或 GitHub 时，使用快捷账号授权后，再验证该邮箱一次即可绑定。旧版分开的账号可在这一步合并，保留两边的 Muse 账号、API Key、媒体和历史。合并后，同一邮箱和已绑定的快捷方式都进入同一个账号。

### 首次绑定管理员邮箱

部署人在服务器终端运行以下命令，用后台服务的运行用户执行第二条，数据库路径取 `FRAMEDOCK_ADMIN_STATE_DIR` 下的 `admin-sessions.sqlite`。

```sh
npm run build:admin-setup
node dist-admin-setup/adminSetupCli.js https://your-domain.example /absolute/path/admin-sessions.sqlite
```

打开终端生成的专用登录链接。可以用 GitHub 或 Google 授权绑定平台返回的已验证邮箱，也可以填写邮箱和验证码，点击「绑定并登录」。首次绑定成功的邮箱成为管理员邮箱。链接有效期为 20 分钟，绑定成功后立即失效。之后管理员可以用同一个已绑定的快捷登录账号，或使用邮箱验证码。旧版初始化的 Gmail 管理员可用对应的 Google 账号快捷登录补齐绑定，其他邮箱通过验证码确认一次。部署时已指定 `FRAMEDOCK_ADMIN_LOGIN_EMAIL` 的实例可以从普通登录页直接验证这个邮箱。

## API 接入

Muse 账号按登录用户隔离。导入、检测和调用使用当前用户自己的账号池，生成的客户端 Key 也使用同一个账号池。升级前没有归属记录的账号和 Key 归入管理员账号池。

停用或删除用户会撤销其已发出的客户端 Key。重新启用用户后，可生成新 Key。网页登录导入优先用 Muse 已验证的账号标识更新原记录，保留备注和使用历史。无法验证身份时，只按完全相同的会话去重。

媒体接口返回的下载和预览链接有效期为 15 分钟。可在媒体库刷新或重新查询任务取得新链接。

视频创建和异步生图支持 `Idempotency-Key`。同一个 Key 和相同请求体会直接返回原任务，参考素材链接过期也可查询到原结果。复用 Key 发送不同请求体返回 `409`。服务重启时会恢复尚未提交给 Muse 的任务。若任务可能已经提交，查询结果会保留提交状态并提示核对，服务不会重新发送。

Base URL 为部署地址加 `/v1`。客户端请求使用 `Authorization: Bearer <客户端 Key>`。异步任务用提交时的 Key 查询。

| 功能 | 入口 | 模型 |
| --- | --- | --- |
| 文字对话 | `POST /v1/chat/completions`，支持流式回复 | `muse-spark` |
| 同步生图 | `POST /v1/images/generations` | `muse-image` |
| 图片编辑 | `POST /v1/images/edits` | `muse-image` |
| 异步生图 | `POST /v1/images/tasks`，用 `GET /v1/images/tasks/{id}` 查询 | `muse-image` |
| 视频 | `POST /v1/videos`，用 `GET /v1/videos/{id}` 查询 | `muse-video` |

## 部署

- [`deploy/framedock`](deploy/framedock) 提供 Linux systemd 和 Nginx 示例。部署时按实际域名和安装路径调整，API 与后台服务监听本机，HTTPS 由 Nginx 提供。后台使用 `npm run build` 和 `npm run build:admin` 构建。若沿用示例的 API 端口，在后台服务环境中设置 `FRAMEDOCK_MUSE_INTERNAL_ORIGIN=http://127.0.0.1:18710`，并用 `FRAMEDOCK_MUSE_ENV_FILE` 指向 API 服务实际使用的 `.env` 文件。
- 安装 FFmpeg 可在媒体库生成视频缩略图。根目录的 Docker Compose 适合单独启动 Python API，完整的双语后台使用上面的部署示例。
- [`browser-extension/`](browser-extension) 是 Chrome 和 Edge 登录扩展的源码。自建站点使用前，将扩展清单和后台脚本中的 FrameDock HTTPS 源地址改为自己的部署地址。
- 版本号及更新说明见 [`framedock-release.json`](framedock-release.json)，异步生成的超时和排队行为见 [`GENERATION_QUEUE.md`](GENERATION_QUEUE.md)。

已有本地部署迁移目录后，把原后台目录中的 `.env.local` 和 `.local-data/` 移到 `dashboard/`，以继续使用已有登录配置和数据。使用自定义状态目录的实例沿用原有配置。

## 许可证

项目保留原代码的 [MIT 许可证](LICENSE) 和 [第三方声明](THIRD_PARTY_NOTICES.md)。FrameDock 是独立的 Muse 接入项目。发布源码时请排除 `.env`、账号 Cookie、运行数据库和浏览器配置。
