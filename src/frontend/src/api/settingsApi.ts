import { ApiError } from './taskTagsApi';
import {
  applyBackendSettings,
  getApiBaseUrl,
  type BackendSettings,
} from '../settings/runtimeSettings';

export interface BackendSettingsSnapshotResponse {
  settings: BackendSettings;
  filePath: string;
  lastLoadedAtUtc: string;
}

interface FastEndpointsErrorBody {
  message?: string;
  errors?: Record<string, string[]>;
}

async function parseError(response: Response): Promise<ApiError> {
  let message = `Ошибка сервера (HTTP ${response.status})`;
  let fieldErrors: Record<string, string[]> | undefined;

  try {
    const body = (await response.json()) as FastEndpointsErrorBody;
    if (body.errors && typeof body.errors === 'object') {
      fieldErrors = body.errors;
      const firstError = Object.values(body.errors).flat()[0];
      if (firstError) message = firstError;
    } else if (body.message) {
      message = body.message;
    }
  } catch {
    // fallback message
  }

  return new ApiError(response.status, message, fieldErrors);
}

export async function fetchBackendSettings(
  baseUrlOverride?: string,
): Promise<BackendSettingsSnapshotResponse> {
  const baseUrl = (baseUrlOverride ?? getApiBaseUrl()).replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/settings`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  const snapshot = (await response.json()) as BackendSettingsSnapshotResponse;

  applyBackendSettings(snapshot.settings, {
    filePath: snapshot.filePath,
    lastLoadedAtUtc: snapshot.lastLoadedAtUtc,
    syncedWithBackend: true,
  });

  return snapshot;
}

export async function saveBackendSettings(
  settings: BackendSettings,
): Promise<BackendSettingsSnapshotResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/settings`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(settings),
  });

  if (!response.ok) throw await parseError(response);
  const snapshot = (await response.json()) as BackendSettingsSnapshotResponse;

  applyBackendSettings(snapshot.settings, {
    filePath: snapshot.filePath,
    lastLoadedAtUtc: snapshot.lastLoadedAtUtc,
    syncedWithBackend: true,
  });

  return snapshot;
}

export async function reloadBackendSettings(): Promise<BackendSettingsSnapshotResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/settings/reload`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  const snapshot = (await response.json()) as BackendSettingsSnapshotResponse;

  applyBackendSettings(snapshot.settings, {
    filePath: snapshot.filePath,
    lastLoadedAtUtc: snapshot.lastLoadedAtUtc,
    syncedWithBackend: true,
  });

  return snapshot;
}

export async function resetBackendSettings(): Promise<BackendSettingsSnapshotResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/settings/reset`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  const snapshot = (await response.json()) as BackendSettingsSnapshotResponse;

  applyBackendSettings(snapshot.settings, {
    filePath: snapshot.filePath,
    lastLoadedAtUtc: snapshot.lastLoadedAtUtc,
    syncedWithBackend: true,
  });

  return snapshot;
}
