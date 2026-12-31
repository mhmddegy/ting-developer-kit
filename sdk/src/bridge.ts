import {
  SUPPORTED_LOCALES,
  isSafeHttpsUrl,
  isSafeLaunchArgs,
  isSupportedLocale,
  utf8ByteLength,
  type SupportedLocale,
} from './schemas.ts';

export const LAUNCHER_BRIDGE_PROTOCOL = 'Ting Launcher Bridge v1' as const;
export const BRIDGE_MAX_MESSAGE_BYTES = 8_192;
export const BRIDGE_SUPPORTED_LOCALES = SUPPORTED_LOCALES;

export const BRIDGE_WEB_TO_HOST_ACTIONS = [
  'play',
  'install',
  'update',
  'stop',
  'chooseFolder',
  'setLocale',
  'openUrl',
  'selfUpdate',
  'toggleSettings',
] as const;

export type BridgeWebToHostActionType = (typeof BRIDGE_WEB_TO_HOST_ACTIONS)[number];

export type BridgeWebToHostAction =
  | { type: 'play'; launchArgs?: string }
  | { type: 'install' }
  | { type: 'update' }
  | { type: 'stop' }
  | { type: 'chooseFolder' }
  | { type: 'setLocale'; locale: SupportedLocale }
  | { type: 'openUrl'; url: string }
  | { type: 'selfUpdate' }
  | { type: 'toggleSettings' };

export interface BridgeHostStateMessage {
  type: 'hostState';
  busy: boolean;
  canStop: boolean;
  progressPercent: number | null;
  statusText: string;
  transferText: string;
  installPath: string;
  locale: SupportedLocale;
  updateAvailable: boolean;
  updateVersion: string | null;
  phase?: 'ready' | 'working' | 'error';
}

export interface BridgeValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates an outbound runtime -> desktop launcher host action against Ting Launcher Bridge v1 rules.
 */
export function validateBridgeAction(action: unknown): BridgeValidationResult {
  if (!action || typeof action !== 'object' || Array.isArray(action)) {
    return { valid: false, error: 'Bridge action must be a JSON object.' };
  }
  const serialized = JSON.stringify(action);
  if (utf8ByteLength(serialized) > BRIDGE_MAX_MESSAGE_BYTES) {
    return { valid: false, error: `Bridge action exceeds ${BRIDGE_MAX_MESSAGE_BYTES} byte limit.` };
  }

  const msg = action as Record<string, unknown>;
  switch (msg.type) {
    case 'play':
      if (msg.launchArgs !== undefined && !isSafeLaunchArgs(msg.launchArgs)) {
        return { valid: false, error: 'play.launchArgs contains disallowed shell characters or exceeds 256 chars.' };
      }
      return { valid: true };
    case 'openUrl':
      if (!isSafeHttpsUrl(msg.url)) {
        return { valid: false, error: 'openUrl.url must be a clean https:// URL without embedded credentials.' };
      }
      return { valid: true };
    case 'setLocale':
      if (typeof msg.locale !== 'string' || !isSupportedLocale(msg.locale)) {
        return { valid: false, error: `setLocale.locale must be one of: ${SUPPORTED_LOCALES.join(', ')}.` };
      }
      return { valid: true };
    case 'install':
    case 'update':
    case 'stop':
    case 'chooseFolder':
    case 'selfUpdate':
    case 'toggleSettings':
      return { valid: true };
    default:
      return { valid: false, error: `Unknown bridge action type "${String(msg.type)}".` };
  }
}

/**
 * Parses and validates an inbound `hostState` message from the native desktop launcher host.
 */
export function parseHostStateMessage(raw: unknown): BridgeHostStateMessage | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    if (utf8ByteLength(raw) > BRIDGE_MAX_MESSAGE_BYTES) return null;
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const m = obj as Record<string, unknown>;
  if (m.type !== 'hostState') return null;

  const locale = typeof m.locale === 'string' && isSupportedLocale(m.locale) ? m.locale : 'en';
  const phase =
    m.phase === 'ready' || m.phase === 'working' || m.phase === 'error' ? m.phase : undefined;

  return {
    type: 'hostState',
    busy: Boolean(m.busy),
    canStop: Boolean(m.canStop),
    progressPercent:
      typeof m.progressPercent === 'number' && Number.isFinite(m.progressPercent)
        ? Math.max(0, Math.min(100, m.progressPercent))
        : null,
    statusText: typeof m.statusText === 'string' ? m.statusText : '',
    transferText: typeof m.transferText === 'string' ? m.transferText : '',
    installPath: typeof m.installPath === 'string' ? m.installPath : '',
    locale,
    updateAvailable: Boolean(m.updateAvailable),
    updateVersion: typeof m.updateVersion === 'string' ? m.updateVersion : null,
    ...(phase ? { phase } : {}),
  };
}

export interface BridgeTransport {
  postMessage(payload: string): void;
}

export interface LauncherBridgeClient {
  readonly protocol: typeof LAUNCHER_BRIDGE_PROTOCOL;
  send(action: BridgeWebToHostAction): void;
  play(launchArgs?: string): void;
  install(): void;
  update(): void;
  stop(): void;
  chooseFolder(): void;
  setLocale(locale: SupportedLocale): void;
  openUrl(url: string): void;
  selfUpdate(): void;
  toggleSettings(): void;
}

/**
 * Resolves the native desktop launcher transport if running inside a desktop host,
 * or accepts an explicit transport for testing and browser previews.
 */
export function createLauncherBridgeClient(transport?: BridgeTransport): LauncherBridgeClient {
  const resolveTransport = (): BridgeTransport | null => {
    if (transport) return transport;
    const g = globalThis as Record<string, unknown>;
    const win = (g.window ?? g) as Record<string, unknown>;
    const chromeObj = win.chrome as { webview?: { postMessage?(payload: string): void } } | undefined;
    if (chromeObj?.webview?.postMessage) {
      return { postMessage: (payload) => chromeObj.webview!.postMessage!(payload) };
    }
    const webkitObj = win.webkit as {
      messageHandlers?: { tingBridge?: { postMessage?(payload: string): void } };
    } | undefined;
    if (webkitObj?.messageHandlers?.tingBridge?.postMessage) {
      return {
        postMessage: (payload) => webkitObj.messageHandlers!.tingBridge!.postMessage!(payload),
      };
    }
    return null;
  };

  function send(action: BridgeWebToHostAction) {
    const check = validateBridgeAction(action);
    if (!check.valid) {
      throw new Error(check.error || 'Invalid Ting Launcher Bridge v1 action.');
    }
    const active = resolveTransport();
    if (!active) {
      throw new Error('Desktop launcher host bridge transport is not available in this environment.');
    }
    active.postMessage(JSON.stringify(action));
  }

  return {
    protocol: LAUNCHER_BRIDGE_PROTOCOL,
    send,
    play: (launchArgs?: string) => send(launchArgs ? { type: 'play', launchArgs } : { type: 'play' }),
    install: () => send({ type: 'install' }),
    update: () => send({ type: 'update' }),
    stop: () => send({ type: 'stop' }),
    chooseFolder: () => send({ type: 'chooseFolder' }),
    setLocale: (locale: SupportedLocale) => send({ type: 'setLocale', locale }),
    openUrl: (url: string) => send({ type: 'openUrl', url }),
    selfUpdate: () => send({ type: 'selfUpdate' }),
    toggleSettings: () => send({ type: 'toggleSettings' }),
  };
}
