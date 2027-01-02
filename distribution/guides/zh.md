# Ting Distribution SDK · 为自有启动器接入游戏更新

[README](../README.md) · [Ting.gg](https://ting.gg/zh/distribution-sdk) · [下载 SDK](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

保留现有界面，接入 Ting Cloud。更新程序验证已签名的版本，只下载缺失或有变化的文件，每个文件均完整下载。 SDK 源码免费。托管构建、发布、提升版本和回滚需要付费方案。

## 导出可信配置

在 Ting Studio 中打开启动器设计器，点击“导出”。选择 Windows x64 或 Linux x64，将原始 JSON 导出为 `Ting.Config.json`。Linux 也支持直接下载配置。请将对应的配置文件和更新程序一同打包到可信的启动器安装包中。

使用绝对路径。首次安装时，父目录必须已存在，游戏子目录必须尚未创建。将更新程序和配置文件放在游戏目录之外。以独立进程运行更新程序，并分别传入各个参数。

请先为目标平台准备好已启用的 Stable 版本。在 `Orbit` 下新建 `launcher` 文件夹，放入对应的更新程序和配置文件。重命名或运行程序前，请验证下载文件的签名。验证失败时立即停止。调整以下路径，执行对应平台的命令。切勿向玩家分发发布密钥或 Studio 令牌。

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale zh
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale zh
```

## 连接界面控件

- `check` — 对照 Stable 渠道的签名版本检查本地安装。
- `update` — 安装当前版本或下载已更改的文件，在界面中显示进度。
- `repair` — 校验本地文件哈希值，恢复缺失或受损的文件。
- `launch` — 启动通过验证的游戏。如果需要更新，请先运行 update。
- `news` — 加载本地化的启动器新闻，以纯文本显示。

使用可信 `Ting.Config.json` 中的 `keyId` 和 `publicKeyPem`。对 payload 和 signature 进行 `base64url` 解码，在解析之前对原始载荷字节验证 `RSA-SHA256` 签名。核对 `projectId`、渠道和平台。Windows x64 省略 platform，Linux x64 包含 "platform": "linux-x64"。

## 从构建服务器发布

将 CLI 上传所用的发布密钥保存在服务器或 CI 中。提升版本和回滚需使用具有 `releases:activate` 权限的 Studio 令牌。若收到 `202 approval_required`，请在 Ting Studio 中获得批准后，使用一次性 `approvalId` 重试。

- 即使游戏页面设为私密，Stable 渠道的清单和文件仍然公开。更新程序使用 Stable 渠道。
- 访问 Test 渠道需要 Studio 登录会话。所有者和管理员可读取清单，只有所有者可下载文件。
- 每个平台的每个渠道保留当前版本和最多两个历史版本。回滚会更改当前版本，玩家将在下次更新时获取该版本。
