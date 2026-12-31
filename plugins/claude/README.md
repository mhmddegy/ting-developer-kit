# Ting Studio · Claude / Claude Code

`npx -y https://ting.gg/ting-gg-mcp-2.0.0.tgz --stdio` · `https://ting.gg/mcp`

- `stdio` · `TING_API_ORIGIN=https://ting.gg` · `TING_AGENT_TOKEN` (Ting Studio) · `TING_API_TOKEN` (Publisher) · `TING_SESSION_COOKIE` (Local Studio)
- HTTPS · `Authorization: Bearer ${TING_AGENT_TOKEN}` · `tools/list` → `tools/call`

## English

Load plugin.json and .mcp.json together, merge mcpServers.ting into your local config, or connect directly to https://ting.gg/mcp over Streamable HTTP.

Use Node 22+ for local stdio. Store TING_AGENT_TOKEN and TING_API_TOKEN in a local credential manager outside prompts and shared files. Scoped Ting Studio agent tokens unlock only granted studio scopes over remote HTTP and stdio; live activation, public publishing, promotion, and rollback require explicit human approval.

[Setup](https://ting.gg/docs/api?view=mcp&locale=en) · `TING_MCP_LOCALE=en` · `Accept-Language: en`

## Deutsch

Lade plugin.json und .mcp.json zusammen, füge mcpServers.ting in die lokale Konfiguration ein oder verbinde dich per Streamable HTTP mit https://ting.gg/mcp.

Nutze Node 22+ für lokales stdio. Bewahre TING_AGENT_TOKEN und TING_API_TOKEN sicher im lokalen Schlüsselspeicher auf, außerhalb von Prompts und geteilten Dateien. Eingeschränkte Ting Studio-Agent-Tokens schalten nur gewährte Berechtigungen frei; Live-Aktivierung, öffentliche Veröffentlichung, Freigabe und Rollback erfordern eine ausdrückliche menschliche Freigabe.

[Einrichtung](https://ting.gg/docs/api?view=mcp&locale=de) · `TING_MCP_LOCALE=de` · `Accept-Language: de`

## Español

Carga plugin.json y .mcp.json juntos, añade mcpServers.ting a tu configuración local o conéctate directamente a https://ting.gg/mcp mediante Streamable HTTP.

Usa Node 22+ para stdio local. Guarda TING_AGENT_TOKEN y TING_API_TOKEN en un almacén seguro local fuera de prompts y archivos compartidos. Los tokens de agente de Ting Studio habilitan solo los permisos concedidos; la activación en vivo, publicación pública, promoción y reversión requieren aprobación humana explícita.

[Configuración](https://ting.gg/docs/api?view=mcp&locale=es) · `TING_MCP_LOCALE=es` · `Accept-Language: es`

## Italiano

Carica insieme plugin.json e .mcp.json, unisci mcpServers.ting nella configurazione locale oppure collegati direttamente a https://ting.gg/mcp tramite Streamable HTTP.

Usa Node 22+ per stdio locale. Conserva TING_AGENT_TOKEN e TING_API_TOKEN in un archivio credenziali locale fuori da prompt e file condivisi. I token agente di Ting Studio sbloccano solo gli ambiti autorizzati; attivazione live, pubblicazione pubblica, promozione e rollback richiedono approvazione umana esplicita.

[Configurazione](https://ting.gg/docs/api?view=mcp&locale=it) · `TING_MCP_LOCALE=it` · `Accept-Language: it`

## العربية

حمّل plugin.json و.mcp.json معًا أو أضف mcpServers.ting إلى إعداداتك المحلية، أو اتصل مباشرةً عبر Streamable HTTP على https://ting.gg/mcp.

استخدم Node 22 أو أحدث مع stdio المحلي. احفظ TING_AGENT_TOKEN وTING_API_TOKEN في مخزن محلي آمن خارج المحادثات والملفات المشتركة. تفتح رموز وكلاء Ting Studio الصلاحيات الممنوحة فقط؛ ويتطلب التفعيل المباشر والنشر العام والترقية والتراجع موافقة بشرية صريحة.

[الإعداد](https://ting.gg/docs/api?view=mcp&locale=ar) · `TING_MCP_LOCALE=ar` · `Accept-Language: ar`

## 中文

一起加载 plugin.json 和 .mcp.json，将 mcpServers.ting 合并到本地配置，或通过 Streamable HTTP 直接连接 https://ting.gg/mcp。

本地 stdio 需使用 Node 22 或更高版本。请将 TING_AGENT_TOKEN 和 TING_API_TOKEN 存放在本地安全凭据库中，切勿写入提示词或共享文件。限定权限的 Ting Studio 代理令牌仅开放已授权范围；线上激活、公开发布、版本提升和回滚均需明确的人工审批。

[设置](https://ting.gg/docs/api?view=mcp&locale=zh) · `TING_MCP_LOCALE=zh` · `Accept-Language: zh`

## 日本語

plugin.json と .mcp.json を一緒に読み込むか、mcpServers.ting をローカル設定に追加するか、Streamable HTTP で https://ting.gg/mcp に直接接続します。

ローカル stdio には Node 22 以降を使います。TING_AGENT_TOKEN と TING_API_TOKEN はプロンプトや共有ファイルに含めず、ローカルの資格情報ストアに保管してください。スコープ付きの Ting Studio エージェントトークンは許可された範囲のみを開放します。本番有効化、一般公開、昇格、ロールバックには明示的な人間承認が必要です。

[設定](https://ting.gg/docs/api?view=mcp&locale=ja) · `TING_MCP_LOCALE=ja` · `Accept-Language: ja`

## 한국어

plugin.json과 .mcp.json을 함께 불러오거나 로컬 설정에 mcpServers.ting을 추가하거나, Streamable HTTP로 https://ting.gg/mcp에 직접 연결하세요.

로컬 stdio에는 Node 22 이상을 사용하세요. TING_AGENT_TOKEN과 TING_API_TOKEN은 프롬프트나 공유 파일에 넣지 말고 로컬 자격 증명 저장소에 보관하세요. 범위가 지정된 Ting Studio 에이전트 토큰은 허용된 권한만 개방하며, 라이브 활성화·공개 게시·승격·롤백에는 명시적인 사람 승인이 필요합니다.

[설정](https://ting.gg/docs/api?view=mcp&locale=ko) · `TING_MCP_LOCALE=ko` · `Accept-Language: ko`

## Français

Chargez plugin.json et .mcp.json ensemble, fusionnez mcpServers.ting dans votre configuration locale ou connectez-vous directement à https://ting.gg/mcp en Streamable HTTP.

Utilisez Node 22+ pour stdio local. Conservez TING_AGENT_TOKEN et TING_API_TOKEN dans un gestionnaire d’identifiants local, hors des prompts et fichiers partagés. Les jetons d’agent Ting Studio à portée limitée n’ouvrent que les droits accordés ; l’activation en direct, la publication publique, la promotion et le retour arrière requièrent une approbation humaine explicite.

[Configuration](https://ting.gg/docs/api?view=mcp&locale=fr) · `TING_MCP_LOCALE=fr` · `Accept-Language: fr`

## Polski

Załaduj razem plugin.json i .mcp.json, dodaj mcpServers.ting do lokalnej konfiguracji albo połącz się bezpośrednio z https://ting.gg/mcp przez Streamable HTTP.

Dla lokalnego stdio użyj Node 22+. Przechowuj TING_AGENT_TOKEN i TING_API_TOKEN w lokalnym menedżerze poświadczeń, poza promptami i współdzielonymi plikami. Tokeny agenta Ting Studio o ograniczonym zakresie odblokowują tylko przyznane uprawnienia; aktywacja na żywo, publikacja publiczna, promocja i cofnięcie wersji wymagają wyraźnego zatwierdzenia przez człowieka.

[Konfiguracja](https://ting.gg/docs/api?view=mcp&locale=pl) · `TING_MCP_LOCALE=pl` · `Accept-Language: pl`
