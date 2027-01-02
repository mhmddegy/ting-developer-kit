# Ting Distribution SDK · 自作ランチャーにゲーム更新機能を追加

[README](../README.md) · [Ting.gg](https://ting.gg/ja/distribution-sdk) · [SDK をダウンロード](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

今の画面をそのまま使って Ting Cloud に接続できます。アップデーターはリリースの署名を検証し、不足または変更されたファイルだけをファイル単位でダウンロードします。 SDK のソースコードは無料です。ビルドのホスティング、公開、昇格、ロールバックには有料プランが必要です。

## 信頼できる設定をエクスポート

Ting Studio のランチャーデザイナーで「エクスポート」を開きます。Windows x64 または Linux x64 を選び、生の JSON を `Ting.Config.json` として書き出します。Linux 用の設定は直接ダウンロードすることもできます。対応する設定とアップデーターを信頼できるランチャーパッケージに同梱してください。

絶対パスを使用します。初回インストール時には親フォルダーが必要です。ゲーム用のサブフォルダーは事前に作成しないでください。アップデーターと設定はゲームフォルダーの外に保存し、引数を個別に渡してアップデーターのプロセスを起動します。

対象プラットフォームで有効な Stable リリースを用意します。`Orbit` の下に `launcher` フォルダーを新規作成し、ダウンロードしたアップデーターと対応する設定ファイルを置きます。名前の変更や実行の前に、ダウンロードしたファイルの署名を検証してください。失敗した場合は中断します。以下のパスを調整し、対象環境のコマンドを実行します。配信用の認証キーや Studio トークンはプレイヤーに配布しないでください。

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale ja
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale ja
```

## 操作ボタンを接続

- `check` — Stable の署名付きリリースとローカルのインストール内容を比較します。
- `update` — 有効なリリースをインストールするか、変更されたファイルをダウンロードします。進捗は自分の画面に表示できます。
- `repair` — ローカルファイルのハッシュを検証し、不足または破損したファイルを復元します。
- `launch` — 検証済みのゲームを起動します。更新が必要な場合は先に update を実行してください。
- `news` — 指定した言語のお知らせを取得し、プレーンテキストで表示します。

信頼できる `Ting.Config.json` の `keyId` と `publicKeyPem` を使用します。payload と signature を `base64url` からデコードし、解析前に元のペイロードのバイト列で `RSA-SHA256` 署名を検証します。`projectId`、チャンネル、プラットフォームを照合します。Windows x64 では platform が省略され、Linux x64 では "platform": "linux-x64" が含まれます。

## ビルドサーバーから公開

CLI でのアップロードに使う配信用の認証キーはサーバーか CI に保管します。昇格とロールバックには `releases:activate` 権限のある Studio トークンを使います。`202 approval_required` が返ったら、Ting Studio で承認を得て、使い切りの `approvalId` を指定して再度リクエストします。

- ゲームページが非公開でも、Stable のマニフェストとファイルは公開されます。アップデーターは Stable を使用します。
- Test には Studio のログインセッションが必要です。所有者と管理者はマニフェストを閲覧できます。ファイルのダウンロードは所有者に限られます。
- プラットフォームとチャンネルごとに、有効なリリースと過去最大 2 件を保持します。ロールバックで有効なリリースが切り替わり、次の更新でプレイヤーに配信されます。
