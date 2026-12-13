import { API_BASE_URL, ApiError } from './taskTagsApi';

export interface DocPage {
  id: string;
  title: string;
  content: string;
  icon: string | null;
  parentId: string | null;
  sortOrder: number;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SaveDocPagePayload {
  title: string;
  content: string;
  icon: string | null;
  parentId: string | null;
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
    if (response.status === 404) {
      message = 'Страница документации не найдена.';
    }
  }

  return new ApiError(response.status, message, fieldErrors);
}

export async function getAllDocPages(search?: string): Promise<DocPage[]> {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  const response = await fetch(`${API_BASE_URL}/api/docs${qs}`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as DocPage[];
}

export async function createDocPage(payload: SaveDocPagePayload): Promise<DocPage> {
  const response = await fetch(`${API_BASE_URL}/api/docs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as DocPage;
}

export async function updateDocPage(id: string, payload: SaveDocPagePayload): Promise<DocPage> {
  const response = await fetch(`${API_BASE_URL}/api/docs/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as DocPage;
}

export async function deleteDocPage(id: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/docs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (!response.ok) throw await parseError(response);
}
