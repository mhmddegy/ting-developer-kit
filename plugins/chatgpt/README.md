# Ting Studio · ChatGPT

`npx -y https://ting.gg/ting-gg-mcp-2.0.0.tgz --stdio` · `https://ting.gg/mcp`

- `stdio` · `TING_API_ORIGIN=https://ting.gg` · `TING_AGENT_TOKEN` (Ting Studio) · `TING_API_TOKEN` (Publisher) · `TING_SESSION_COOKIE` (Local Studio)
- HTTPS · `Authorization: Bearer ${TING_AGENT_TOKEN}` · `tools/list` → `tools/call`

## English

Import openapi-actions.json (24 curated operations) into Actions and configure Bearer authentication with TING_AGENT_TOKEN (Ting Studio) or TING_API_TOKEN (Publisher). For remote MCP, use mcp-connector.json as a template. Sensitive live activations and public publishing always require human approval in Ting Studio.

Use Node 22+ for local stdio. Store TING_AGENT_TOKEN and TING_API_TOKEN in a local credential manager outside prompts and shared files. Scoped Ting Studio agent tokens unlock only granted studio scopes over remote HTTP and stdio; live activation, public publishing, promotion, and rollback require explicit human approval.

[Setup](https://ting.gg/docs/api?view=mcp&locale=en) · `TING_MCP_LOCALE=en` · `Accept-Language: en`

## Deutsch

Importiere openapi-actions.json (24 kuratierte Operationen) in Actions und richte Bearer-Authentifizierung mit TING_AGENT_TOKEN (Ting Studio) oder TING_API_TOKEN (Publisher) ein. Nutze mcp-connector.json als Vorlage für Remote-MCP. Live-Aktivierungen und öffentliche Veröffentlichungen erfordern immer eine menschliche Freigabe in Ting Studio.

Nutze Node 22+ für lokales stdio. Bewahre TING_AGENT_TOKEN und TING_API_TOKEN sicher im lokalen Schlüsselspeicher auf, außerhalb von Prompts und geteilten Dateien. Eingeschränkte Ting Studio-Agent-Tokens schalten nur gewährte Berechtigungen frei; Live-Aktivierung, öffentliche Veröffentlichung, Freigabe und Rollback erfordern eine ausdrückliche menschliche Freigabe.

[Einrichtung](https://ting.gg/docs/api?view=mcp&locale=de) · `TING_MCP_LOCALE=de` · `Accept-Language: de`

## Español

Importa openapi-actions.json (24 operaciones seleccionadas) en Actions y configura la autenticación Bearer con TING_AGENT_TOKEN (Ting Studio) o TING_API_TOKEN (Publisher). Para MCP remoto usa mcp-connector.json como plantilla. Las activaciones en vivo y publicaciones públicas requieren siempre aprobación humana en Ting Studio.

Usa Node 22+ para stdio local. Guarda TING_AGENT_TOKEN y TING_API_TOKEN en un almacén seguro local fuera de prompts y archivos compartidos. Los tokens de agente de Ting Studio habilitan solo los permisos concedidos; la activación en vivo, publicación pública, promoción y reversión requieren aprobación humana explícita.

[Configuración](https://ting.gg/docs/api?view=mcp&locale=es) · `TING_MCP_LOCALE=es` · `Accept-Language: es`

## Italiano

Importa openapi-actions.json (24 operazioni selezionate) in Actions e configura l’autenticazione Bearer con TING_AGENT_TOKEN (Ting Studio) o TING_API_TOKEN (Publisher). Per MCP remoto usa mcp-connector.json come modello. Attivazioni live e pubblicazioni pubbliche richiedono sempre approvazione umana in Ting Studio.

Usa Node 22+ per stdio locale. Conserva TING_AGENT_TOKEN e TING_API_TOKEN in un archivio credenziali locale fuori da prompt e file condivisi. I token agente di Ting Studio sbloccano solo gli ambiti autorizzati; attivazione live, pubblicazione pubblica, promozione e rollback richiedono approvazione umana esplicita.

[Configurazione](https://ting.gg/docs/api?view=mcp&locale=it) · `TING_MCP_LOCALE=it` · `Accept-Language: it`

## العربية

استورد openapi-actions.json (24 عملية مختارة) في Actions واضبط مصادقة Bearer باستخدام TING_AGENT_TOKEN (Ting Studio) أو TING_API_TOKEN (الناشر). استخدم mcp-connector.json نموذجًا لـ MCP البعيد. يتطلب التفعيل المباشر والنشر العام دائمًا موافقة بشرية في Ting Studio.

استخدم Node 22 أو أحدث مع stdio المحلي. احفظ TING_AGENT_TOKEN وTING_API_TOKEN في مخزن محلي آمن خارج المحادثات والملفات المشتركة. تفتح رموز وكلاء Ting Studio الصلاحيات الممنوحة فقط؛ ويتطلب التفعيل المباشر والنشر العام والترقية والتراجع موافقة بشرية صريحة.

[الإعداد](https://ting.gg/docs/api?view=mcp&locale=ar) · `TING_MCP_LOCALE=ar` · `Accept-Language: ar`

## 中文

将 openapi-actions.json（精选 24 个操作）导入 Actions，并使用 TING_AGENT_TOKEN（Ting Studio）或 TING_API_TOKEN（发布者）配置 Bearer 身份验证。远程 MCP 请参考 mcp-connector.json。线上激活与公开发布始终需要在 Ting Studio 中完成人工审批。

本地 stdio 需使用 Node 22 或更高版本。请将 TING_AGENT_TOKEN 和 TING_API_TOKEN 存放在本地安全凭据库中，切勿写入提示词或共享文件。限定权限的 Ting Studio 代理令牌仅开放已授权范围；线上激活、公开发布、版本提升和回滚均需明确的人工审批。

[设置](https://ting.gg/docs/api?view=mcp&locale=zh) · `TING_MCP_LOCALE=zh` · `Accept-Language: zh`

## 日本語

openapi-actions.json（厳選された 24 操作）を Actions にインポートし、TING_AGENT_TOKEN（Ting Studio）または TING_API_TOKEN（パブリッシャー）で Bearer 認証を設定します。リモート MCP には mcp-connector.json をひな形として使います。本番有効化や一般公開には常に Ting Studio での人間による承認が必要です。

ローカル stdio には Node 22 以降を使います。TING_AGENT_TOKEN と TING_API_TOKEN はプロンプトや共有ファイルに含めず、ローカルの資格情報ストアに保管してください。スコープ付きの Ting Studio エージェントトークンは許可された範囲のみを開放します。本番有効化、一般公開、昇格、ロールバックには明示的な人間承認が必要です。

[設定](https://ting.gg/docs/api?view=mcp&locale=ja) · `TING_MCP_LOCALE=ja` · `Accept-Language: ja`

## 한국어

openapi-actions.json(엄선된 24개 작업)을 Actions에 가져오고 TING_AGENT_TOKEN(Ting Studio) 또는 TING_API_TOKEN(게시자)으로 Bearer 인증을 설정하세요. 원격 MCP에는 mcp-connector.json을 템플릿으로 사용하세요. 라이브 활성화 및 공개 게시는 항상 Ting Studio의 사람 승인이 필요합니다.

로컬 stdio에는 Node 22 이상을 사용하세요. TING_AGENT_TOKEN과 TING_API_TOKEN은 프롬프트나 공유 파일에 넣지 말고 로컬 자격 증명 저장소에 보관하세요. 범위가 지정된 Ting Studio 에이전트 토큰은 허용된 권한만 개방하며, 라이브 활성화·공개 게시·승격·롤백에는 명시적인 사람 승인이 필요합니다.

[설정](https://ting.gg/docs/api?view=mcp&locale=ko) · `TING_MCP_LOCALE=ko` · `Accept-Language: ko`

## Français

Importez openapi-actions.json (24 opérations sélectionnées) dans Actions et configurez l’authentification Bearer avec TING_AGENT_TOKEN (Ting Studio) ou TING_API_TOKEN (Publisher). Pour MCP distant, utilisez mcp-connector.json comme modèle. L’activation en production et la publication publique exigent toujours une approbation humaine dans Ting Studio.

Utilisez Node 22+ pour stdio local. Conservez TING_AGENT_TOKEN et TING_API_TOKEN dans un gestionnaire d’identifiants local, hors des prompts et fichiers partagés. Les jetons d’agent Ting Studio à portée limitée n’ouvrent que les droits accordés ; l’activation en direct, la publication publique, la promotion et le retour arrière requièrent une approbation humaine explicite.

[Configuration](https://ting.gg/docs/api?view=mcp&locale=fr) · `TING_MCP_LOCALE=fr` · `Accept-Language: fr`

## Polski

Zaimportuj openapi-actions.json (24 wybrane operacje) do Actions i skonfiguruj uwierzytelnianie Bearer przy użyciu TING_AGENT_TOKEN (Ting Studio) lub TING_API_TOKEN (Publisher). Dla zdalnego MCP użyj mcp-connector.json jako szablonu. Aktywacja produkcyjna i publiczne publikowanie zawsze wymagają zatwierdzenia przez człowieka w Ting Studio.

Dla lokalnego stdio użyj Node 22+. Przechowuj TING_AGENT_TOKEN i TING_API_TOKEN w lokalnym menedżerze poświadczeń, poza promptami i współdzielonymi plikami. Tokeny agenta Ting Studio o ograniczonym zakresie odblokowują tylko przyznane uprawnienia; aktywacja na żywo, publikacja publiczna, promocja i cofnięcie wersji wymagają wyraźnego zatwierdzenia przez człowieka.

[Konfiguracja](https://ting.gg/docs/api?view=mcp&locale=pl) · `TING_MCP_LOCALE=pl` · `Accept-Language: pl`
