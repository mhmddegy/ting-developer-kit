# Ting Distribution SDK · 자체 런처에 게임 업데이트 연결

[README](../README.md) · [Ting.gg](https://ting.gg/ko/distribution-sdk) · [SDK 다운로드](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

기존 인터페이스를 그대로 두고 Ting Cloud에 연결하세요. 업데이터는 서명된 릴리스를 검증하고 누락되거나 변경된 파일만 파일 단위로 내려받습니다. SDK 소스 코드는 무료입니다. 빌드 호스팅과 게시, 승격, 롤백에는 유료 요금제가 필요합니다.

## 신뢰할 수 있는 설정 내보내기

Ting Studio에서 런처 디자이너 → 내보내기를 엽니다. Windows x64 또는 Linux x64를 선택하고 원본 JSON을 `Ting.Config.json`으로 내보냅니다. Linux 설정은 직접 다운로드할 수도 있습니다. 신뢰할 수 있는 런처 패키지에 해당 설정 파일과 업데이터를 함께 포함하세요.

절대 경로를 사용하세요. 처음 설치할 때 상위 폴더는 이미 있어야 하며 게임 하위 폴더는 아직 없어야 합니다. 업데이터와 설정 파일은 게임 폴더 밖에 둡니다. 인수를 개별적으로 전달하여 업데이터 프로세스를 실행합니다.

대상 플랫폼에서 활성 상태인 Stable 릴리스가 필요합니다. `Orbit` 아래에 `launcher` 폴더를 새로 만들고 다운로드한 업데이터와 해당 설정 파일을 넣으세요. 파일 이름을 바꾸거나 실행하기 전에 바이너리 서명을 검증하세요. 검증에 실패하면 중단하세요. 경로를 맞게 변경하고 플랫폼에 맞는 명령을 실행하세요. 게시 키와 Studio 토큰은 플레이어에게 절대 배포하지 마세요.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale ko
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale ko
```

## 컨트롤 연결

- `check` — 서명된 Stable 릴리스와 로컬 설치 상태를 비교합니다.
- `update` — 활성 릴리스를 설치하거나 변경된 파일을 내려받습니다. 인터페이스에 진행 상황을 표시하세요.
- `repair` — 로컬 파일 해시를 확인하고 누락되거나 손상된 파일을 복구합니다.
- `launch` — 검증된 게임을 실행합니다. 업데이트가 필요하면 먼저 update를 실행하세요.
- `news` — 선택한 언어로 런처 소식을 받아 일반 텍스트로 표시합니다.

신뢰할 수 있는 `Ting.Config.json`의 `keyId`와 `publicKeyPem`을 사용합니다. payload와 signature를 `base64url`로 디코딩하고 파싱 전에 원본 페이로드 바이트의 `RSA-SHA256` 서명을 검증합니다. `projectId`, 채널, 플랫폼을 대조합니다. Windows x64는 platform을 생략하고 Linux x64는 "platform": "linux-x64"를 포함합니다.

## 빌드 서버에서 게시

CLI 업로드용 게시 키는 서버나 CI에 보관하세요. 승격과 롤백에는 `releases:activate` 권한이 있는 Studio 토큰을 사용합니다. `202 approval_required`를 받으면 Ting Studio에서 승인받고 일회용 `approvalId`로 다시 요청하세요.

- 게임 페이지가 비공개여도 Stable 매니페스트와 파일은 공개됩니다. 업데이터는 Stable을 사용합니다.
- Test에는 Studio 로그인 세션이 필요합니다. 소유자와 관리자는 매니페스트를 읽을 수 있고 파일은 소유자만 다운로드할 수 있습니다.
- 플랫폼 및 채널별로 활성 릴리스와 이전 릴리스 최대 두 개를 보관합니다. 롤백하면 활성 릴리스가 바뀌고 플레이어는 다음 업데이트에서 해당 버전을 받습니다.
