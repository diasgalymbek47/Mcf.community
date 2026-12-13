import { API_BASE_URL, ApiError, type TaskTag } from './taskTagsApi';
import type { TaskStatus } from '../utils/taskStatuses';

export interface TaskAttachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAtUtc: string;
  url: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  sortOrder: number;
  deadline: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  tags: TaskTag[];
  attachments: TaskAttachment[];
}

export interface SaveTaskPayload {
  title: string;
  description: string | null;
  status: TaskStatus;
  deadline: string | null;
  tagIds: string[];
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
      message = 'Задача или вложение не найдены.';
    }
  }

  return new ApiError(response.status, message, fieldErrors);
}

export function getAttachmentFullUrl(relativeUrl: string, download = false): string {
  const base = relativeUrl.startsWith('http') ? relativeUrl : `${API_BASE_URL}${relativeUrl}`;
  return download ? `${base}?download=true` : base;
}

export async function getAllTasks(params?: {
  tagId?: string;
  search?: string;
  status?: TaskStatus;
}): Promise<TaskItem[]> {
  const query = new URLSearchParams();
  if (params?.tagId) query.set('tagId', params.tagId);
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.status) query.set('status', params.status);

  const qs = query.toString();
  const response = await fetch(`${API_BASE_URL}/api/tasks${qs ? `?${qs}` : ''}`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as TaskItem[];
}

export async function getTaskById(id: string): Promise<TaskItem> {
  const response = await fetch(`${API_BASE_URL}/api/tasks/${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as TaskItem;
}

export async function createTask(payload: SaveTaskPayload): Promise<TaskItem> {
  const response = await fetch(`${API_BASE_URL}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as TaskItem;
}

export async function updateTask(id: string, payload: SaveTaskPayload): Promise<TaskItem> {
  const response = await fetch(`${API_BASE_URL}/api/tasks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as TaskItem;
}

export async function moveTask(
  id: string,
  status: TaskStatus,
  sortOrder: number,
): Promise<TaskItem> {
  const response = await fetch(`${API_BASE_URL}/api/tasks/${encodeURIComponent(id)}/move`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ status, sortOrder }),
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as TaskItem;
}

export async function deleteTask(id: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (!response.ok) throw await parseError(response);
}

export async function uploadTaskAttachment(taskId: string, file: File): Promise<TaskAttachment> {
  const formData = new FormData();
  formData.append('file', file, file.name);

  const response = await fetch(
    `${API_BASE_URL}/api/tasks/${encodeURIComponent(taskId)}/attachments`,
    {
      method: 'POST',
      body: formData,
    },
  );

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as TaskAttachment;
}

export async function deleteTaskAttachment(taskId: string, attachmentId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/tasks/${encodeURIComponent(taskId)}/attachments/${encodeURIComponent(attachmentId)}`,
    {
      method: 'DELETE',
    },
  );

  if (!response.ok) throw await parseError(response);
}
