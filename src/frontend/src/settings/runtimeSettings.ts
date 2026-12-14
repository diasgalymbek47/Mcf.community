import { useSyncExternalStore } from 'react';

export type DefaultSectionOption = 'kanban' | 'tasks' | 'docs' | 'tags' | 'settings';

export interface AppSettings {
  projectName: string;
  projectSubtitle: string;
  defaultSection: DefaultSectionOption;
  toastDurationMs: number;
  autoRefreshIntervalSec: number;
}

export interface EndpointSettings {
  apiBaseUrl: string;
  mockServerUrl: string;
}

export interface FrontendSettings {
  endpoints: EndpointSettings;
  app: AppSettings;
}

export interface StorageSettings {
  attachmentsPath: string;
  maxAttachmentSizeMb: number;
}

export interface DatabaseSettings {
  connectionString: string;
}

export interface CorsSettings {
  allowedOrigins: string[];
}

export interface BackendSettings {
  storage: StorageSettings;
  database: DatabaseSettings;
  cors: CorsSettings;
}

export interface RuntimeSettings {
  app: AppSettings;
  endpoints: EndpointSettings;
  storage: StorageSettings;
  database: DatabaseSettings;
  cors: CorsSettings;
}

export interface RuntimeSettingsMeta {
  frontendConfigSource: 'config.json' | 'local-override' | 'defaults';
  frontendLoadedAtUtc: string | null;
  backendFilePath: string | null;
  backendLastLoadedAtUtc: string | null;
  syncedWithBackend: boolean;
}

export interface RuntimeSettingsState {
  frontend: FrontendSettings;
  backend: BackendSettings;
  settings: RuntimeSettings;
  meta: RuntimeSettingsMeta;
}

const FRONTEND_OVERRIDE_KEY = 'mcf_frontend_settings_override_v2';

function normalizeUrl(url: string | undefined, fallback: string): string {
  const trimmed = url?.trim().replace(/\/+$/, '');
  return trimmed || fallback;
}

export function createDefaultFrontendSettings(): FrontendSettings {
  return {
    endpoints: {
      apiBaseUrl: normalizeUrl(import.meta.env.VITE_API_URL as string | undefined, 'http://localhost:5181'),
      mockServerUrl: normalizeUrl(import.meta.env.VITE_MOCKSERVER_URL as string | undefined, 'http://localhost:1080'),
    },
    app: {
      projectName: 'MCF Community',
      projectSubtitle: 'Software project',
      defaultSection: 'kanban',
      toastDurationMs: 3600,
      autoRefreshIntervalSec: 0,
    },
  };
}

export function createDefaultBackendSettings(): BackendSettings {
  return {
    storage: {
      attachmentsPath: '%USERPROFILE%/Desktop/DB/Attachments',
      maxAttachmentSizeMb: 25,
    },
    database: {
      connectionString: 'Data Source=%USERPROFILE%/Desktop/DB/McfCommunityDb.db',
    },
    cors: {
      allowedOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000'],
    },
  };
}

function mergeFrontendSettings(
  base: FrontendSettings,
  partial: Partial<FrontendSettings> | null | undefined,
): FrontendSettings {
  if (!partial) return base;
  return {
    endpoints: {
      apiBaseUrl: normalizeUrl(partial.endpoints?.apiBaseUrl, base.endpoints.apiBaseUrl),
      mockServerUrl: normalizeUrl(partial.endpoints?.mockServerUrl, base.endpoints.mockServerUrl),
    },
    app: {
      ...base.app,
      ...(partial.app ?? {}),
    },
  };
}

function mergeBackendSettings(
  partial: Partial<BackendSettings> | null | undefined,
): BackendSettings {
  const defaults = createDefaultBackendSettings();
  if (!partial) return defaults;
  return {
    storage: {
      ...defaults.storage,
      ...(partial.storage ?? {}),
    },
    database: {
      ...defaults.database,
      ...(partial.database ?? {}),
    },
    cors: {
      allowedOrigins: Array.isArray(partial.cors?.allowedOrigins)
        ? partial.cors.allowedOrigins
        : defaults.cors.allowedOrigins,
    },
  };
}

function loadFrontendOverride(): Partial<FrontendSettings> | null {
  try {
    const raw = window.localStorage.getItem(FRONTEND_OVERRIDE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<FrontendSettings>;
  } catch {
    return null;
  }
}

function saveFrontendOverride(settings: FrontendSettings | null): void {
  try {
    if (settings === null) {
      window.localStorage.removeItem(FRONTEND_OVERRIDE_KEY);
    } else {
      window.localStorage.setItem(FRONTEND_OVERRIDE_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function combine(frontend: FrontendSettings, backend: BackendSettings): RuntimeSettings {
  return {
    app: frontend.app,
    endpoints: frontend.endpoints,
    storage: backend.storage,
    database: backend.database,
    cors: backend.cors,
  };
}

const initialFrontend =
  typeof window !== 'undefined'
    ? mergeFrontendSettings(createDefaultFrontendSettings(), loadFrontendOverride())
    : createDefaultFrontendSettings();
const initialBackend = createDefaultBackendSettings();

let state: RuntimeSettingsState = {
  frontend: initialFrontend,
  backend: initialBackend,
  settings: combine(initialFrontend, initialBackend),
  meta: {
    frontendConfigSource:
      typeof window !== 'undefined' && loadFrontendOverride() ? 'local-override' : 'defaults',
    frontendLoadedAtUtc: null,
    backendFilePath: null,
    backendLastLoadedAtUtc: null,
    syncedWithBackend: false,
  },
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export async function loadFrontendConfigFromFile(options?: {
  ignoreLocalOverride?: boolean;
}): Promise<FrontendSettings> {
  let fileConfig: Partial<FrontendSettings> | null = null;

  try {
    const response = await fetch(`/config.json?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (response.ok) {
      fileConfig = (await response.json()) as Partial<FrontendSettings>;
    }
  } catch {
    // config.json may be unavailable in tests or offline mode
  }

  const fromFile = mergeFrontendSettings(createDefaultFrontendSettings(), fileConfig);

  if (options?.ignoreLocalOverride) {
    saveFrontendOverride(null);
  }

  const localOverride = options?.ignoreLocalOverride ? null : loadFrontendOverride();
  const effective = localOverride ? mergeFrontendSettings(fromFile, localOverride) : fromFile;

  state = {
    ...state,
    frontend: effective,
    settings: combine(effective, state.backend),
    meta: {
      ...state.meta,
      frontendConfigSource: localOverride
        ? 'local-override'
        : fileConfig
          ? 'config.json'
          : 'defaults',
      frontendLoadedAtUtc: new Date().toISOString(),
    },
  };

  emit();
  return effective;
}

export function applyFrontendSettings(next: Partial<FrontendSettings>): FrontendSettings {
  const merged = mergeFrontendSettings(state.frontend, next);
  saveFrontendOverride(merged);

  state = {
    ...state,
    frontend: merged,
    settings: combine(merged, state.backend),
    meta: {
      ...state.meta,
      frontendConfigSource: 'local-override',
      frontendLoadedAtUtc: new Date().toISOString(),
    },
  };

  emit();
  return merged;
}

export function applyBackendSettings(
  next: Partial<BackendSettings>,
  metaUpdate?: {
    filePath?: string | null;
    lastLoadedAtUtc?: string | null;
    syncedWithBackend?: boolean;
  },
): BackendSettings {
  const merged = mergeBackendSettings(next);

  state = {
    ...state,
    backend: merged,
    settings: combine(state.frontend, merged),
    meta: {
      ...state.meta,
      backendFilePath: metaUpdate?.filePath ?? state.meta.backendFilePath,
      backendLastLoadedAtUtc: metaUpdate?.lastLoadedAtUtc ?? state.meta.backendLastLoadedAtUtc,
      syncedWithBackend: metaUpdate?.syncedWithBackend ?? state.meta.syncedWithBackend,
    },
  };

  emit();
  return merged;
}

export function getRuntimeSettingsState(): RuntimeSettingsState {
  return state;
}

export function getRuntimeSettings(): RuntimeSettings {
  return state.settings;
}

export function getApiBaseUrl(): string {
  return state.frontend.endpoints.apiBaseUrl;
}

export function getMockServerUrl(): string {
  return state.frontend.endpoints.mockServerUrl;
}

export function subscribeRuntimeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRuntimeSettings(): RuntimeSettingsState {
  return useSyncExternalStore(
    subscribeRuntimeSettings,
    getRuntimeSettingsState,
    getRuntimeSettingsState,
  );
}
