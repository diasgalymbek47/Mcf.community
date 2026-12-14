import { getApiBaseUrl } from '../settings/runtimeSettings';
import type { PagedResponse } from './pagination';
import { ApiError } from './taskTagsApi';

export interface DocPageQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  parentId?: string;
  rootOnly?: boolean;
  icon?: string;
  createdFrom?: string;
  createdTo?: string;
  updatedFrom?: string;
  updatedTo?: string;
  sortBy?: 'sortOrder' | 'title' | 'createdAt' | 'updatedAt';
  sortDir?: 'asc' | 'desc';
}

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

export async function getDocPagesPaged(
  params?: DocPageQueryParams,
): Promise<PagedResponse<DocPage>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.parentId) query.set('parentId', params.parentId);
  if (params?.rootOnly !== undefined) query.set('rootOnly', String(params.rootOnly));
  if (params?.icon?.trim()) query.set('icon', params.icon.trim());
  if (params?.createdFrom) query.set('createdFrom', params.createdFrom);
  if (params?.createdTo) query.set('createdTo', params.createdTo);
  if (params?.updatedFrom) query.set('updatedFrom', params.updatedFrom);
  if (params?.updatedTo) query.set('updatedTo', params.updatedTo);
  if (params?.sortBy) query.set('sortBy', params.sortBy);
  if (params?.sortDir) query.set('sortDir', params.sortDir);

  const qs = query.toString();
  const response = await fetch(`${getApiBaseUrl()}/api/docs${qs ? `?${qs}` : ''}`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as PagedResponse<DocPage>;
}

export async function getAllDocPages(search?: string): Promise<DocPage[]> {
  const paged = await getDocPagesPaged({ page: 1, pageSize: 500, search });
  return paged.items;
}

export async function createDocPage(payload: SaveDocPagePayload): Promise<DocPage> {
  const response = await fetch(`${getApiBaseUrl()}/api/docs`, {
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
  const response = await fetch(`${getApiBaseUrl()}/api/docs/${encodeURIComponent(id)}`, {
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
  const response = await fetch(`${getApiBaseUrl()}/api/docs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (!response.ok) throw await parseError(response);
}
