// Single 10-locale setup source for the four standalone AI provider bundles.
const providers = ['antigravity-gemini', 'claude', 'chatgpt', 'grok'];
const titles = ['Gemini / Antigravity', 'Claude / Claude Code', 'ChatGPT', 'Grok'];

const locales = {
  en: [
    'English',
    'Load plugin.json with mcp_config.json and skills/ting-studio/SKILL.md.',
    'Load plugin.json and .mcp.json together, merge mcpServers.ting into your local config, or connect directly to https://ting.gg/mcp over Streamable HTTP.',
    'Import openapi-actions.json (24 curated operations) into Actions and configure Bearer authentication with TING_AGENT_TOKEN (Ting Studio) or TING_API_TOKEN (Publisher). For remote MCP, use mcp-connector.json as a template. Sensitive live activations and public publishing always require human approval in Ting Studio.',
    'Load tools.json (37 tools) in your backend. Expose only the tools returned by tools/list for the caller token and invoke them via tools/call. Validate inputs and route approval-gated actions through Ting Studio human approval.',
    'Use Node 22+ for local stdio. Store TING_AGENT_TOKEN and TING_API_TOKEN in a local credential manager outside prompts and shared files. Scoped Ting Studio agent tokens unlock only granted studio scopes over remote HTTP and stdio; live activation, public publishing, promotion, and rollback require explicit human approval.',
    'Setup',
  ],
  de: [
    'Deutsch',
    'Lade plugin.json mit mcp_config.json und skills/ting-studio/SKILL.md.',
    'Lade plugin.json und .mcp.json zusammen, füge mcpServers.ting in die lokale Konfiguration ein oder verbinde dich per Streamable HTTP mit https://ting.gg/mcp.',
    'Importiere openapi-actions.json (24 kuratierte Operationen) in Actions und richte Bearer-Authentifizierung mit TING_AGENT_TOKEN (Ting Studio) oder TING_API_TOKEN (Publisher) ein. Nutze mcp-connector.json als Vorlage für Remote-MCP. Live-Aktivierungen und öffentliche Veröffentlichungen erfordern immer eine menschliche Freigabe in Ting Studio.',
    'Lade tools.json (37 Tools) im Backend. Biete nur die von tools/list für das Aufrufer-Token zurückgegebenen Funktionen an und rufe sie über tools/call auf. Prüfe Argumente und führe freigabepflichtige Aktionen über die menschliche Freigabe in Ting Studio aus.',
    'Nutze Node 22+ für lokales stdio. Bewahre TING_AGENT_TOKEN und TING_API_TOKEN sicher im lokalen Schlüsselspeicher auf, außerhalb von Prompts und geteilten Dateien. Eingeschränkte Ting Studio-Agent-Tokens schalten nur gewährte Berechtigungen frei; Live-Aktivierung, öffentliche Veröffentlichung, Freigabe und Rollback erfordern eine ausdrückliche menschliche Freigabe.',
    'Einrichtung',
  ],
  es: [
    'Español',
    'Carga plugin.json junto con mcp_config.json y skills/ting-studio/SKILL.md.',
    'Carga plugin.json y .mcp.json juntos, añade mcpServers.ting a tu configuración local o conéctate directamente a https://ting.gg/mcp mediante Streamable HTTP.',
    'Importa openapi-actions.json (24 operaciones seleccionadas) en Actions y configura la autenticación Bearer con TING_AGENT_TOKEN (Ting Studio) o TING_API_TOKEN (Publisher). Para MCP remoto usa mcp-connector.json como plantilla. Las activaciones en vivo y publicaciones públicas requieren siempre aprobación humana en Ting Studio.',
    'Carga tools.json (37 herramientas) en el servidor. Ofrece solo las funciones devueltas por tools/list para el token activo e invócalas mediante tools/call. Valida los parámetros y gestiona las acciones protegidas mediante la aprobación humana en Ting Studio.',
    'Usa Node 22+ para stdio local. Guarda TING_AGENT_TOKEN y TING_API_TOKEN en un almacén seguro local fuera de prompts y archivos compartidos. Los tokens de agente de Ting Studio habilitan solo los permisos concedidos; la activación en vivo, publicación pública, promoción y reversión requieren aprobación humana explícita.',
    'Configuración',
  ],
  it: [
    'Italiano',
    'Carica plugin.json insieme a mcp_config.json e skills/ting-studio/SKILL.md.',
    'Carica insieme plugin.json e .mcp.json, unisci mcpServers.ting nella configurazione locale oppure collegati direttamente a https://ting.gg/mcp tramite Streamable HTTP.',
    'Importa openapi-actions.json (24 operazioni selezionate) in Actions e configura l’autenticazione Bearer con TING_AGENT_TOKEN (Ting Studio) o TING_API_TOKEN (Publisher). Per MCP remoto usa mcp-connector.json come modello. Attivazioni live e pubblicazioni pubbliche richiedono sempre approvazione umana in Ting Studio.',
    'Carica tools.json (37 strumenti) nel backend. Esponi solo le funzioni restituite da tools/list per il token chiamante e invocale tramite tools/call. Convalida gli argomenti e gestisci le azioni sensibili tramite approvazione umana in Ting Studio.',
    'Usa Node 22+ per stdio locale. Conserva TING_AGENT_TOKEN e TING_API_TOKEN in un archivio credenziali locale fuori da prompt e file condivisi. I token agente di Ting Studio sbloccano solo gli ambiti autorizzati; attivazione live, pubblicazione pubblica, promozione e rollback richiedono approvazione umana esplicita.',
    'Configurazione',
  ],
  ar: [
    'العربية',
    'حمّل plugin.json مع mcp_config.json وskills/ting-studio/SKILL.md.',
    'حمّل plugin.json و.mcp.json معًا أو أضف mcpServers.ting إلى إعداداتك المحلية، أو اتصل مباشرةً عبر Streamable HTTP على https://ting.gg/mcp.',
    'استورد openapi-actions.json (24 عملية مختارة) في Actions واضبط مصادقة Bearer باستخدام TING_AGENT_TOKEN (Ting Studio) أو TING_API_TOKEN (الناشر). استخدم mcp-connector.json نموذجًا لـ MCP البعيد. يتطلب التفعيل المباشر والنشر العام دائمًا موافقة بشرية في Ting Studio.',
    'حمّل tools.json (37 أداة) على الخادم. اعرض فقط الدوال التي يعيدها tools/list لرمز المتصل واستدعها عبر tools/call. تحقّق من المدخلات ووجّه الإجراءات المحمية عبر موافقة بشرية في Ting Studio.',
    'استخدم Node 22 أو أحدث مع stdio المحلي. احفظ TING_AGENT_TOKEN وTING_API_TOKEN في مخزن محلي آمن خارج المحادثات والملفات المشتركة. تفتح رموز وكلاء Ting Studio الصلاحيات الممنوحة فقط؛ ويتطلب التفعيل المباشر والنشر العام والترقية والتراجع موافقة بشرية صريحة.',
    'الإعداد',
  ],
  zh: [
    '中文',
    '一起加载 plugin.json、mcp_config.json 和 skills/ting-studio/SKILL.md。',
    '一起加载 plugin.json 和 .mcp.json，将 mcpServers.ting 合并到本地配置，或通过 Streamable HTTP 直接连接 https://ting.gg/mcp。',
    '将 openapi-actions.json（精选 24 个操作）导入 Actions，并使用 TING_AGENT_TOKEN（Ting Studio）或 TING_API_TOKEN（发布者）配置 Bearer 身份验证。远程 MCP 请参考 mcp-connector.json。线上激活与公开发布始终需要在 Ting Studio 中完成人工审批。',
    '在后端加载 tools.json（37 个工具）。仅向模型提供当前令牌下 tools/list 返回的工具，并通过 tools/call 调用。验证参数并将需要审批的操作交由 Ting Studio 人工审批。',
    '本地 stdio 需使用 Node 22 或更高版本。请将 TING_AGENT_TOKEN 和 TING_API_TOKEN 存放在本地安全凭据库中，切勿写入提示词或共享文件。限定权限的 Ting Studio 代理令牌仅开放已授权范围；线上激活、公开发布、版本提升和回滚均需明确的人工审批。',
    '设置',
  ],
  ja: [
    '日本語',
    'plugin.json、mcp_config.json、skills/ting-studio/SKILL.md を一緒に読み込みます。',
    'plugin.json と .mcp.json を一緒に読み込むか、mcpServers.ting をローカル設定に追加するか、Streamable HTTP で https://ting.gg/mcp に直接接続します。',
    'openapi-actions.json（厳選された 24 操作）を Actions にインポートし、TING_AGENT_TOKEN（Ting Studio）または TING_API_TOKEN（パブリッシャー）で Bearer 認証を設定します。リモート MCP には mcp-connector.json をひな形として使います。本番有効化や一般公開には常に Ting Studio での人間による承認が必要です。',
    'バックエンドで tools.json（37 ツール）を読み込み、呼び出し元トークンに対して tools/list が返した関数のみを提供し、tools/call で呼び出します。引数を検証し、承認が必要な操作は Ting Studio の承認フローを経由してください。',
    'ローカル stdio には Node 22 以降を使います。TING_AGENT_TOKEN と TING_API_TOKEN はプロンプトや共有ファイルに含めず、ローカルの資格情報ストアに保管してください。スコープ付きの Ting Studio エージェントトークンは許可された範囲のみを開放します。本番有効化、一般公開、昇格、ロールバックには明示的な人間承認が必要です。',
    '設定',
  ],
  ko: [
    '한국어',
    'plugin.json을 mcp_config.json 및 skills/ting-studio/SKILL.md와 함께 불러오세요.',
    'plugin.json과 .mcp.json을 함께 불러오거나 로컬 설정에 mcpServers.ting을 추가하거나, Streamable HTTP로 https://ting.gg/mcp에 직접 연결하세요.',
    'openapi-actions.json(엄선된 24개 작업)을 Actions에 가져오고 TING_AGENT_TOKEN(Ting Studio) 또는 TING_API_TOKEN(게시자)으로 Bearer 인증을 설정하세요. 원격 MCP에는 mcp-connector.json을 템플릿으로 사용하세요. 라이브 활성화 및 공개 게시는 항상 Ting Studio의 사람 승인이 필요합니다.',
    '백엔드에서 tools.json(37개 도구)을 불러오세요. 호출 토큰에 대해 tools/list가 반환한 함수만 제공하고 tools/call로 호출하세요. 인수를 검증하고 승인 필요 작업은 Ting Studio 승인 흐름을 통해 처리하세요.',
    '로컬 stdio에는 Node 22 이상을 사용하세요. TING_AGENT_TOKEN과 TING_API_TOKEN은 프롬프트나 공유 파일에 넣지 말고 로컬 자격 증명 저장소에 보관하세요. 범위가 지정된 Ting Studio 에이전트 토큰은 허용된 권한만 개방하며, 라이브 활성화·공개 게시·승격·롤백에는 명시적인 사람 승인이 필요합니다.',
    '설정',
  ],
  fr: [
    'Français',
    'Chargez plugin.json avec mcp_config.json et skills/ting-studio/SKILL.md.',
    'Chargez plugin.json et .mcp.json ensemble, fusionnez mcpServers.ting dans votre configuration locale ou connectez-vous directement à https://ting.gg/mcp en Streamable HTTP.',
    'Importez openapi-actions.json (24 opérations sélectionnées) dans Actions et configurez l’authentification Bearer avec TING_AGENT_TOKEN (Ting Studio) ou TING_API_TOKEN (Publisher). Pour MCP distant, utilisez mcp-connector.json comme modèle. L’activation en production et la publication publique exigent toujours une approbation humaine dans Ting Studio.',
    'Chargez tools.json (37 outils) côté serveur. N’exposez que les fonctions retournées par tools/list pour le jeton actif et appelez-les via tools/call. Validez les paramètres et passez par l’approbation humaine Ting Studio pour les actions sensibles.',
    'Utilisez Node 22+ pour stdio local. Conservez TING_AGENT_TOKEN et TING_API_TOKEN dans un gestionnaire d’identifiants local, hors des prompts et fichiers partagés. Les jetons d’agent Ting Studio à portée limitée n’ouvrent que les droits accordés ; l’activation en direct, la publication publique, la promotion et le retour arrière requièrent une approbation humaine explicite.',
    'Configuration',
  ],
  pl: [
    'Polski',
    'Załaduj plugin.json razem z mcp_config.json oraz skills/ting-studio/SKILL.md.',
    'Załaduj razem plugin.json i .mcp.json, dodaj mcpServers.ting do lokalnej konfiguracji albo połącz się bezpośrednio z https://ting.gg/mcp przez Streamable HTTP.',
    'Zaimportuj openapi-actions.json (24 wybrane operacje) do Actions i skonfiguruj uwierzytelnianie Bearer przy użyciu TING_AGENT_TOKEN (Ting Studio) lub TING_API_TOKEN (Publisher). Dla zdalnego MCP użyj mcp-connector.json jako szablonu. Aktywacja produkcyjna i publiczne publikowanie zawsze wymagają zatwierdzenia przez człowieka w Ting Studio.',
    'Załaduj tools.json (37 narzędzi) po stronie backendu. Udostępniaj wyłącznie funkcje zwrócone przez tools/list dla bieżącego tokenu i wywołuj je przez tools/call. Waliduj argumenty, a akcje wymagające zgody kieruj przez zatwierdzenie w Ting Studio.',
    'Dla lokalnego stdio użyj Node 22+. Przechowuj TING_AGENT_TOKEN i TING_API_TOKEN w lokalnym menedżerze poświadczeń, poza promptami i współdzielonymi plikami. Tokeny agenta Ting Studio o ograniczonym zakresie odblokowują tylko przyznane uprawnienia; aktywacja na żywo, publikacja publiczna, promocja i cofnięcie wersji wymagają wyraźnego zatwierdzenia przez człowieka.',
    'Konfiguracja',
  ],
};

export function guides() {
  return Object.fromEntries(
    providers.map((provider, i) => {
      const sections = Object.entries(locales).map(
        ([lang, [name, ...copy]]) =>
          '## ' +
          name +
          '\n\n' +
          copy[i] +
          '\n\n' +
          copy[4] +
          '\n\n[' +
          copy[5] +
          '](https://ting.gg/docs/api?view=mcp&locale=' +
          lang +
          ') · `TING_MCP_LOCALE=' +
          lang +
          '` · `Accept-Language: ' +
          lang +
          '`',
      );
      return [
        provider + '/README.md',
        '# Ting Studio · ' +
          titles[i] +
          '\n\n`npx -y https://ting.gg/ting-gg-mcp-2.0.0.tgz --stdio` · `https://ting.gg/mcp`\n\n- `stdio` · `TING_API_ORIGIN=https://ting.gg` · `TING_AGENT_TOKEN` (Ting Studio) · `TING_API_TOKEN` (Publisher) · `TING_SESSION_COOKIE` (Local Studio)\n- HTTPS · `Authorization: Bearer ${TING_AGENT_TOKEN}` · `tools/list` → `tools/call`\n\n' +
          sections.join('\n\n') +
          '\n',
      ];
    }),
  );
}
