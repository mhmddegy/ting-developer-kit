# Ting Studio · Gemini / Antigravity

`npx -y https://ting.gg/ting-gg-mcp-2.0.0.tgz --stdio` · `https://ting.gg/mcp`

- `stdio` · `TING_API_ORIGIN=https://ting.gg` · `TING_AGENT_TOKEN` (Ting Studio) · `TING_API_TOKEN` (Publisher) · `TING_SESSION_COOKIE` (Local Studio)
- HTTPS · `Authorization: Bearer ${TING_AGENT_TOKEN}` · `tools/list` → `tools/call`

## English

Load plugin.json with mcp_config.json and skills/ting-studio/SKILL.md.

Use Node 22+ for local stdio. Store TING_AGENT_TOKEN and TING_API_TOKEN in a local credential manager outside prompts and shared files. Scoped Ting Studio agent tokens unlock only granted studio scopes over remote HTTP and stdio; live activation, public publishing, promotion, and rollback require explicit human approval.

[Setup](https://ting.gg/docs/api?view=mcp&locale=en) · `TING_MCP_LOCALE=en` · `Accept-Language: en`

## Deutsch

Lade plugin.json mit mcp_config.json und skills/ting-studio/SKILL.md.

Nutze Node 22+ für lokales stdio. Bewahre TING_AGENT_TOKEN und TING_API_TOKEN sicher im lokalen Schlüsselspeicher auf, außerhalb von Prompts und geteilten Dateien. Eingeschränkte Ting Studio-Agent-Tokens schalten nur gewährte Berechtigungen frei; Live-Aktivierung, öffentliche Veröffentlichung, Freigabe und Rollback erfordern eine ausdrückliche menschliche Freigabe.

[Einrichtung](https://ting.gg/docs/api?view=mcp&locale=de) · `TING_MCP_LOCALE=de` · `Accept-Language: de`

## Español

Carga plugin.json junto con mcp_config.json y skills/ting-studio/SKILL.md.

Usa Node 22+ para stdio local. Guarda TING_AGENT_TOKEN y TING_API_TOKEN en un almacén seguro local fuera de prompts y archivos compartidos. Los tokens de agente de Ting Studio habilitan solo los permisos concedidos; la activación en vivo, publicación pública, promoción y reversión requieren aprobación humana explícita.

[Configuración](https://ting.gg/docs/api?view=mcp&locale=es) · `TING_MCP_LOCALE=es` · `Accept-Language: es`

## Italiano

Carica plugin.json insieme a mcp_config.json e skills/ting-studio/SKILL.md.

Usa Node 22+ per stdio locale. Conserva TING_AGENT_TOKEN e TING_API_TOKEN in un archivio credenziali locale fuori da prompt e file condivisi. I token agente di Ting Studio sbloccano solo gli ambiti autorizzati; attivazione live, pubblicazione pubblica, promozione e rollback richiedono approvazione umana esplicita.

[Configurazione](https://ting.gg/docs/api?view=mcp&locale=it) · `TING_MCP_LOCALE=it` · `Accept-Language: it`

## العربية

حمّل plugin.json مع mcp_config.json وskills/ting-studio/SKILL.md.

استخدم Node 22 أو أحدث مع stdio المحلي. احفظ TING_AGENT_TOKEN وTING_API_TOKEN في مخزن محلي آمن خارج المحادثات والملفات المشتركة. تفتح رموز وكلاء Ting Studio الصلاحيات الممنوحة فقط؛ ويتطلب التفعيل المباشر والنشر العام والترقية والتراجع موافقة بشرية صريحة.

[الإعداد](https://ting.gg/docs/api?view=mcp&locale=ar) · `TING_MCP_LOCALE=ar` · `Accept-Language: ar`

## 中文

一起加载 plugin.json、mcp_config.json 和 skills/ting-studio/SKILL.md。

本地 stdio 需使用 Node 22 或更高版本。请将 TING_AGENT_TOKEN 和 TING_API_TOKEN 存放在本地安全凭据库中，切勿写入提示词或共享文件。限定权限的 Ting Studio 代理令牌仅开放已授权范围；线上激活、公开发布、版本提升和回滚均需明确的人工审批。

[设置](https://ting.gg/docs/api?view=mcp&locale=zh) · `TING_MCP_LOCALE=zh` · `Accept-Language: zh`

## 日本語

plugin.json、mcp_config.json、skills/ting-studio/SKILL.md を一緒に読み込みます。

ローカル stdio には Node 22 以降を使います。TING_AGENT_TOKEN と TING_API_TOKEN はプロンプトや共有ファイルに含めず、ローカルの資格情報ストアに保管してください。スコープ付きの Ting Studio エージェントトークンは許可された範囲のみを開放します。本番有効化、一般公開、昇格、ロールバックには明示的な人間承認が必要です。

[設定](https://ting.gg/docs/api?view=mcp&locale=ja) · `TING_MCP_LOCALE=ja` · `Accept-Language: ja`

## 한국어

plugin.json을 mcp_config.json 및 skills/ting-studio/SKILL.md와 함께 불러오세요.

로컬 stdio에는 Node 22 이상을 사용하세요. TING_AGENT_TOKEN과 TING_API_TOKEN은 프롬프트나 공유 파일에 넣지 말고 로컬 자격 증명 저장소에 보관하세요. 범위가 지정된 Ting Studio 에이전트 토큰은 허용된 권한만 개방하며, 라이브 활성화·공개 게시·승격·롤백에는 명시적인 사람 승인이 필요합니다.

[설정](https://ting.gg/docs/api?view=mcp&locale=ko) · `TING_MCP_LOCALE=ko` · `Accept-Language: ko`

## Français

Chargez plugin.json avec mcp_config.json et skills/ting-studio/SKILL.md.

Utilisez Node 22+ pour stdio local. Conservez TING_AGENT_TOKEN et TING_API_TOKEN dans un gestionnaire d’identifiants local, hors des prompts et fichiers partagés. Les jetons d’agent Ting Studio à portée limitée n’ouvrent que les droits accordés ; l’activation en direct, la publication publique, la promotion et le retour arrière requièrent une approbation humaine explicite.

[Configuration](https://ting.gg/docs/api?view=mcp&locale=fr) · `TING_MCP_LOCALE=fr` · `Accept-Language: fr`

## Polski

Załaduj plugin.json razem z mcp_config.json oraz skills/ting-studio/SKILL.md.

Dla lokalnego stdio użyj Node 22+. Przechowuj TING_AGENT_TOKEN i TING_API_TOKEN w lokalnym menedżerze poświadczeń, poza promptami i współdzielonymi plikami. Tokeny agenta Ting Studio o ograniczonym zakresie odblokowują tylko przyznane uprawnienia; aktywacja na żywo, publikacja publiczna, promocja i cofnięcie wersji wymagają wyraźnego zatwierdzenia przez człowieka.

[Konfiguracja](https://ting.gg/docs/api?view=mcp&locale=pl) · `TING_MCP_LOCALE=pl` · `Accept-Language: pl`
