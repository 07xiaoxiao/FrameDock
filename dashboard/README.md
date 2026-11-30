# FrameDock 管理后台

FrameDock 管理后台使用 React 和 Vite。先启动 Python API，再在本目录配置 `DY_ADMIN_USERNAME` 和 `DY_ADMIN_PASSWORD`，运行 `npm ci` 和 `npm run dev`。完整步骤见[项目说明](../README.md)。

发布时运行 `npm run build` 生成 `dist/`。生产环境由 Nginx 提供静态页面，管理请求经 FrameDock 管理服务鉴权。

模板来源及许可见[第三方声明](../THIRD_PARTY_NOTICES.md)和本目录的 [MIT 许可证](LICENSE)。
