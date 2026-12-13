export interface TaskTag {
  id: string;
  name: string;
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

export const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:5181';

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

export async function getAllTaskTags(): Promise<TaskTag[]> {
  const response = await fetch(`${API_BASE_URL}/api/task-tags`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as TaskTag[];
}

export async function createTaskTag(name: string): Promise<TaskTag> {
  const response = await fetch(`${API_BASE_URL}/api/task-tags`, {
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
  const response = await fetch(`${API_BASE_URL}/api/task-tags/${encodeURIComponent(id)}`, {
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
  const response = await fetch(`${API_BASE_URL}/api/task-tags/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw await parseError(response);
  }
}
