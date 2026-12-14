import { getApiBaseUrl } from '../settings/runtimeSettings';
import type { PagedResponse } from './pagination';

export interface TaskTag {
  id: string;
  name: string;
}

export interface TaskTagQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  nameStartsWith?: string;
  onlyUsed?: boolean;
  sortBy?: 'name' | 'id';
  sortDir?: 'asc' | 'desc';
}

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function getCurrentApiBaseUrl(): string {
  return getApiBaseUrl();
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
      if (firstError) {
        message = firstError;
      }
    } else if (body.message) {
      message = body.message;
    }
  } catch {
    if (response.status === 404) {
      message = 'Тег не найден.';
    } else if (response.status === 409) {
      message = 'Тег с таким названием уже существует.';
    }
  }

  return new ApiError(response.status, message, fieldErrors);
}

export async function getTaskTagsPaged(
  params?: TaskTagQueryParams,
): Promise<PagedResponse<TaskTag>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.nameStartsWith?.trim()) query.set('nameStartsWith', params.nameStartsWith.trim());
  if (params?.onlyUsed !== undefined) query.set('onlyUsed', String(params.onlyUsed));
  if (params?.sortBy) query.set('sortBy', params.sortBy);
  if (params?.sortDir) query.set('sortDir', params.sortDir);

  const qs = query.toString();
  const response = await fetch(`${getApiBaseUrl()}/api/task-tags${qs ? `?${qs}` : ''}`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as PagedResponse<TaskTag>;
}

export async function getAllTaskTags(params?: TaskTagQueryParams): Promise<TaskTag[]> {
  const paged = await getTaskTagsPaged({ page: 1, pageSize: 500, ...params });
  return paged.items;
}

export async function createTaskTag(name: string): Promise<TaskTag> {
  const response = await fetch(`${getApiBaseUrl()}/api/task-tags`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ name }),
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as TaskTag;
}

export async function updateTaskTag(id: string, name: string): Promise<TaskTag> {
  const response = await fetch(`${getApiBaseUrl()}/api/task-tags/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ name }),
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as TaskTag;
}

export async function deleteTaskTag(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/api/task-tags/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw await parseError(response);
  }
}
