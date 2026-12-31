import {
  WIDGET_CAPABILITIES,
  WIDGET_SCHEMA_VERSION,
  isSafeHttpsUrl,
  isSafeLaunchArgs,
  utf8ByteLength,
  type SupportedLocale,
  type WidgetCapability,
} from './schemas.ts';

export const WIDGET_RPC_PROTOCOL = 'ting.widget-rpc.v1' as const;
export const MAX_WIDGET_RPC_BYTES = 65_536;
export const MAX_WIDGET_EVENT_BYTES = 4_096;
export const DEFAULT_WIDGET_RPC_TIMEOUT_MS = 5_000;

export interface WidgetHostStateSnapshot {
  state: 'idle' | 'ready' | 'downloading' | 'installing' | 'playing' | 'maintenance' | 'error';
  busy: boolean;
  canStop: boolean;
  progressPercent: number | null;
  statusText: string;
  transferText: string;
  version?: string;
  channel?: string;
  platform?: 'windows-x64' | 'linux-x64';
  updateAvailable?: boolean;
}

export interface WidgetInitPayload {
  protocol: typeof WIDGET_RPC_PROTOCOL;
  widgetId: string;
  instanceId: string;
  locale: SupportedLocale;
  capabilities: WidgetCapability[];
  config: Record<string, unknown>;
  hostState?: WidgetHostStateSnapshot;
}

export interface WidgetUpdatePayload {
  config?: Record<string, unknown>;
  locale?: SupportedLocale;
  hostState?: WidgetHostStateSnapshot;
}

export interface MessagePortLike {
  postMessage(message: unknown): void;
  addEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void;
  onmessage?: ((event: { data: unknown }) => void) | null;
  start?(): void;
  close?(): void;
}

export interface WidgetRpcClientOptions {
  timeoutMs?: number;
  declaredCapabilities?: readonly WidgetCapability[];
}

export interface TingWidgetRpcClient {
  readonly protocol: typeof WIDGET_RPC_PROTOCOL;
  sendReady(preferredSize?: { w: number; h: number }): void;
  call<T = unknown>(
    capability: WidgetCapability,
    method: string,
    params?: Record<string, unknown>,
    userGestureTs?: number,
  ): Promise<T>;
  emitEvent(name: string, payload?: unknown): void;
  log(level: 'log' | 'warn' | 'error', message: string): void;
  readLauncherState(): Promise<WidgetHostStateSnapshot>;
  play(launchArgs?: string, userGestureTs?: number): Promise<{ accepted: boolean }>;
  install(userGestureTs?: number): Promise<{ accepted: boolean }>;
  stop(userGestureTs?: number): Promise<{ accepted: boolean }>;
  openUrl(url: string, userGestureTs?: number): Promise<{ accepted: boolean }>;
  navigatePage(pageId: string): Promise<{ accepted: boolean }>;
  getServerStatus(): Promise<Record<string, unknown>>;
  getWidgetState<T = Record<string, unknown>>(): Promise<T | null>;
  setWidgetState(state: Record<string, unknown>): Promise<{ saved: boolean }>;
  dispose(): void;
}

const CAPABILITY_SET = new Set<string>(WIDGET_CAPABILITIES);
const EVENT_NAME_RE = /^[a-zA-Z][a-zA-Z0-9._-]{0,47}$/;

/**
 * Creates a typed `ting.widget-rpc.v1` MessagePort RPC client for sandboxed Ting Studio widgets.
 */
export function createWidgetRpcClient(
  port: MessagePortLike,
  options: WidgetRpcClientOptions = {},
): TingWidgetRpcClient {
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_WIDGET_RPC_TIMEOUT_MS;
  const declared = options.declaredCapabilities ? new Set<string>(options.declaredCapabilities) : null;
  const pending = new Map<
    string,
    { resolve: (value: unknown) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  let seq = 0;
  let disposed = false;

  const handleMessage = (event: { data: unknown }) => {
    const msg = event?.data as Record<string, unknown> | null;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'rpc:response' && typeof msg.reqId === 'string') {
      const entry = pending.get(msg.reqId);
      if (!entry) return;
      pending.delete(msg.reqId);
      clearTimeout(entry.timer);
      if (msg.ok === true) {
        entry.resolve(msg.result);
      } else {
        const errObj = msg.error as { code?: string; message?: string } | undefined;
        const err = new Error(errObj?.message || 'Widget RPC request denied.');
        (err as Error & { code?: string }).code = errObj?.code || 'ERR_WIDGET_RPC';
        entry.reject(err);
      }
    }
  };

  if (typeof port.addEventListener === 'function') {
    port.addEventListener('message', handleMessage);
    port.start?.();
  } else {
    port.onmessage = handleMessage;
  }

  function postBounded(frame: Record<string, unknown>) {
    if (disposed) {
      throw new Error('Widget RPC client has been disposed.');
    }
    const bytes = utf8ByteLength(JSON.stringify(frame));
    if (bytes > MAX_WIDGET_RPC_BYTES) {
      throw new Error(`Widget RPC frame (${bytes} bytes) exceeds ${MAX_WIDGET_RPC_BYTES} byte cap.`);
    }
    port.postMessage(frame);
  }

  function sendReady(preferredSize?: { w: number; h: number }) {
    postBounded({
      type: 'ready',
      apiVersion: 1,
      ...(preferredSize ? { preferredSize } : {}),
    });
  }

  function call<T = unknown>(
    capability: WidgetCapability,
    method: string,
    params?: Record<string, unknown>,
    userGestureTs?: number,
  ): Promise<T> {
    if (!CAPABILITY_SET.has(capability)) {
      return Promise.reject(new Error(`Unknown widget capability "${capability}".`));
    }
    if (declared && !declared.has(capability)) {
      return Promise.reject(
        new Error(`Widget capability "${capability}" was not declared in widget manifest.`),
      );
    }
    seq += 1;
    const reqId = `wreq_${seq}_${Date.now().toString(36)}`;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(reqId);
        reject(new Error(`Widget RPC "${capability}:${method}" timed out after ${timeoutMs}ms.`));
      }, timeoutMs);
      pending.set(reqId, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });
      try {
        postBounded({
          type: 'rpc:request',
          reqId,
          capability,
          method,
          ...(params ? { params } : {}),
          ...(userGestureTs !== undefined ? { userGestureTs } : {}),
        });
      } catch (err) {
        pending.delete(reqId);
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  function emitEvent(name: string, payload?: unknown) {
    if (!EVENT_NAME_RE.test(name)) {
      throw new Error(`Invalid widget event name "${name}".`);
    }
    if (payload !== undefined) {
      const bytes = utf8ByteLength(JSON.stringify(payload));
      if (bytes > MAX_WIDGET_EVENT_BYTES) {
        throw new Error(`Widget event payload (${bytes} bytes) exceeds 4 KiB cap.`);
      }
    }
    postBounded({
      type: 'widget:event',
      name,
      ...(payload !== undefined ? { payload } : {}),
    });
  }

  function log(level: 'log' | 'warn' | 'error', message: string) {
    postBounded({
      type: 'widget:console',
      level,
      message: String(message).slice(0, 1024),
    });
  }

  function dispose() {
    disposed = true;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Widget unmounted before RPC response arrived.'));
    }
    pending.clear();
    if (typeof port.removeEventListener === 'function') {
      port.removeEventListener('message', handleMessage);
    } else if (port.onmessage === handleMessage) {
      port.onmessage = null;
    }
    port.close?.();
  }

  return {
    protocol: WIDGET_RPC_PROTOCOL,
    sendReady,
    call,
    emitEvent,
    log,
    readLauncherState: () => call<WidgetHostStateSnapshot>('launcher.state.read', 'get'),
    play: (launchArgs?: string, userGestureTs = Date.now()) => {
      if (launchArgs !== undefined && !isSafeLaunchArgs(launchArgs)) {
        return Promise.reject(new Error('Unsafe launchArgs rejected before RPC dispatch.'));
      }
      return call<{ accepted: boolean }>(
        'launcher.play',
        'play',
        launchArgs ? { launchArgs } : {},
        userGestureTs,
      );
    },
    install: (userGestureTs = Date.now()) =>
      call<{ accepted: boolean }>('launcher.install', 'install', {}, userGestureTs),
    stop: (userGestureTs = Date.now()) =>
      call<{ accepted: boolean }>('launcher.stop', 'stop', {}, userGestureTs),
    openUrl: (url: string, userGestureTs = Date.now()) => {
      if (!isSafeHttpsUrl(url)) {
        return Promise.reject(new Error('openUrl requires a clean https:// URL without credentials.'));
      }
      return call<{ accepted: boolean }>('launcher.openUrl', 'openUrl', { url }, userGestureTs);
    },
    navigatePage: (pageId: string) =>
      call<{ accepted: boolean }>('navigation.page', 'navigate', { pageId }),
    getServerStatus: () => call<Record<string, unknown>>('serverStatus.read', 'get'),
    getWidgetState: <T = Record<string, unknown>>() =>
      call<T | null>('storage.widgetState', 'get'),
    setWidgetState: (state: Record<string, unknown>) =>
      call<{ saved: boolean }>('storage.widgetState', 'set', { state }),
    dispose,
  };
}

export interface TingWidgetContext {
  readonly rpc: TingWidgetRpcClient;
  readonly init: WidgetInitPayload;
}

export interface TingWidgetDefinition {
  id: string;
  version?: string;
  capabilities?: readonly WidgetCapability[];
  preferredSize?: { w: number; h: number };
  onInit?(ctx: TingWidgetContext): void | Promise<void>;
  onMount?(ctx: TingWidgetContext): void | Promise<void>;
  onUpdate?(update: WidgetUpdatePayload, ctx: TingWidgetContext): void | Promise<void>;
  onUnmount?(ctx: TingWidgetContext): void | Promise<void>;
}

export interface DefinedTingWidget {
  readonly schemaVersion: typeof WIDGET_SCHEMA_VERSION;
  readonly protocol: typeof WIDGET_RPC_PROTOCOL;
  readonly definition: TingWidgetDefinition;
  connectPort(port: MessagePortLike, options?: WidgetRpcClientOptions): {
    rpc: TingWidgetRpcClient;
    destroy(): void;
  };
}

/**
 * Defines a typed sandboxed Ting Studio custom widget (`ting.widget.v1`) and wires its
 * `ting.widget-rpc.v1` lifecycle (`init` -> `mount` -> `update` -> `unmount`) over a `MessagePort`.
 */
export function defineTingWidget(definition: TingWidgetDefinition): DefinedTingWidget {
  if (!definition || typeof definition.id !== 'string' || !definition.id.trim()) {
    throw new Error('defineTingWidget requires a non-empty widget id.');
  }
  const declaredCapabilities = definition.capabilities ?? [];
  for (const cap of declaredCapabilities) {
    if (!CAPABILITY_SET.has(cap)) {
      throw new Error(`Invalid widget capability "${cap}".`);
    }
  }

  function connectPort(port: MessagePortLike, options?: WidgetRpcClientOptions) {
    const rpc = createWidgetRpcClient(port, {
      ...options,
      declaredCapabilities: options?.declaredCapabilities ?? declaredCapabilities,
    });
    let currentCtx: TingWidgetContext | null = null;

    const onHostMessage = (event: { data: unknown }) => {
      const msg = event?.data as Record<string, unknown> | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'init') {
        const initPayload = (msg.payload ?? msg) as WidgetInitPayload;
        currentCtx = { rpc, init: initPayload };
        void definition.onInit?.(currentCtx);
      } else if (msg.type === 'mount' && currentCtx) {
        void definition.onMount?.(currentCtx);
      } else if (msg.type === 'update' && currentCtx) {
        const updatePayload = (msg.payload ?? msg) as WidgetUpdatePayload;
        void definition.onUpdate?.(updatePayload, currentCtx);
      } else if (msg.type === 'unmount') {
        if (currentCtx) {
          void definition.onUnmount?.(currentCtx);
        }
        destroy();
      }
    };

    if (typeof port.addEventListener === 'function') {
      port.addEventListener('message', onHostMessage);
      port.start?.();
    } else {
      const prev = port.onmessage;
      port.onmessage = (event) => {
        prev?.(event);
        onHostMessage(event);
      };
    }

    rpc.sendReady(definition.preferredSize);

    function destroy() {
      if (typeof port.removeEventListener === 'function') {
        port.removeEventListener('message', onHostMessage);
      }
      rpc.dispose();
    }

    return { rpc, destroy };
  }

  return {
    schemaVersion: WIDGET_SCHEMA_VERSION,
    protocol: WIDGET_RPC_PROTOCOL,
    definition,
    connectPort,
  };
}
