# 上游与许可

这个仓库不是 GoldCage 的官方项目，也不是 jidouqie 发布的客户端。

- 上游：[jidouqie/goldcage](https://github.com/jidouqie/goldcage)
- 固定提交：`01632c7c19316e2a6d0ae79ee4167742060f6125`（2026-12-15）
- 上游许可证：PolyForm Noncommercial License 1.0.0，见
  [`assets/upstream/LICENSE`](assets/upstream/LICENSE)
- 必须保留的声明：`Required Notice: Copyright 2026 jidouqie (https://github.com/jidouqie)`

`assets/upstream/goldcage-01632c7c1931.tar.gz` 是用于构建 desktop 镜像的确定性归档：
把上游 `desktop/` 的内容放到归档根目录作为 Docker 构建上下文（这样才能匹配上游
Dockerfile 里的 `COPY keysync/`、`COPY root/`），另附 `LICENSE`、`README.md`。
不包含 `docs/assets/` 里的角色图片。
归档的 SHA-256 在 `assets/upstream/checksum.txt` 和 `src/lib/release.ts` 中。

GoldCage 的代码、脚本和镜像仍遵循上游许可证；它禁止商业用途。若要把这个集成作为商业产品
分发，必须先取得上游作者授权。Claude Desktop、Chrome 等第三方软件在构建镜像时从官方来源
安装，遵循各自的许可和服务条款。这个仓库不发布预构建的 GoldCage 镜像。

插件自己的界面代码与上游代码分离；界面使用自己的 SVG 图形和文字，不使用上游角色美术。
