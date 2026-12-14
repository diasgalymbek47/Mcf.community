import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  FileText,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { TaskTag } from '../api/taskTagsApi';
import {
  getAttachmentFullUrl,
  type SaveTaskPayload,
  type TaskAttachment,
  type TaskItem,
} from '../api/tasksApi';
import {
  formatFileSize,
  fromDateTimeLocalValue,
  isImageAttachment,
  toDateTimeLocalValue,
} from '../utils/formatters';
import { useRuntimeSettings } from '../settings/runtimeSettings';
import { KANBAN_COLUMNS, type TaskStatus } from '../utils/taskStatuses';
import { TagBadge } from './TagBadge';

interface PendingFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

interface TaskFormModalProps {
  isOpen: boolean;
  editingTask: TaskItem | null;
  defaultStatus?: TaskStatus;
  availableTags: TaskTag[];
  onClose: () => void;
  onSave: (
    payload: SaveTaskPayload,
    newFiles: File[],
    removedAttachmentIds: string[],
    editingTaskId?: string,
  ) => Promise<void>;
  onQuickCreateTag: (name: string) => Promise<TaskTag>;
}

export function TaskFormModal({
  isOpen,
  editingTask,
  defaultStatus = 'Todo',
  availableTags,
  onClose,
  onSave,
  onQuickCreateTag,
}: TaskFormModalProps) {
  const { settings } = useRuntimeSettings();
  const maxAttachmentSizeMb = settings.storage.maxAttachmentSizeMb;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('Todo');
  const [deadlineValue, setDeadlineValue] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<TaskAttachment[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);

  const [newTagName, setNewTagName] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef<PendingFile[]>([]);

  useEffect(() => {
    pendingRef.current = pendingFiles;
  }, [pendingFiles]);

  useEffect(() => {
    if (!isOpen) return;

    setTitle(editingTask?.title ?? '');
    setDescription(editingTask?.description ?? '');
    setStatus(editingTask?.status ?? defaultStatus);
    setDeadlineValue(toDateTimeLocalValue(editingTask?.deadline ?? null));
    setSelectedTagIds(editingTask?.tags.map((t) => t.id) ?? []);
    setExistingAttachments(editingTask?.attachments ?? []);
    setRemovedAttachmentIds([]);
    setPendingFiles([]);
    setNewTagName('');
    setTagError(null);
    setError(null);
    setSubmitting(false);

    const timer = window.setTimeout(() => titleInputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(timer);
      pendingRef.current.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
      });
    };
  }, [isOpen, editingTask, defaultStatus]);

  const addFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    const prepared: PendingFile[] = incoming.map((rawFile) => {
      // Name clipboard screenshots cleanly if browser gives generic "image.png"
      const file =
        rawFile.name === 'image.png'
          ? new File([rawFile], `screenshot-${Date.now()}.png`, { type: rawFile.type })
          : rawFile;

      const isImg = isImageAttachment(file.type, file.name);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: isImg ? URL.createObjectURL(file) : null,
      };
    });

    setPendingFiles((prev) => [...prev, ...prepared]);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        addFiles(pastedFiles);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handlePaste);
    };
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleInlineCreateTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    setCreatingTag(true);
    setTagError(null);
    try {
      const created = await onQuickCreateTag(trimmed);
      setSelectedTagIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNewTagName('');
    } catch (err) {
      setTagError(err instanceof Error ? err.message : 'Не удалось создать тег.');
    } finally {
      setCreatingTag(false);
    }
  };

  const removePendingFile = (id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const markExistingRemoved = (attachmentId: string) => {
    setExistingAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
    setRemovedAttachmentIds((prev) => [...prev, attachmentId]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Введите название задачи.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSave(
        {
          title: trimmedTitle,
          description: description.trim() || null,
          status,
          deadline: fromDateTimeLocalValue(deadlineValue),
          tagIds: selectedTagIds,
        },
        pendingFiles.map((p) => p.file),
        removedAttachmentIds,
        editingTask?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить задачу.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="jira-modal-backdrop" onMouseDown={() => !submitting && onClose()}>
      <div
        className="jira-modal jira-modal--lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="jira-modal__header">
          <h2 id="task-form-title">
            {editingTask ? 'Редактировать задачу' : 'Создать задачу'}
          </h2>
          <button
            type="button"
            className="jira-icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="jira-task-form">
          <div className="jira-modal__body jira-modal__body--scroll">
            {error && (
              <div className="jira-alert-banner jira-alert-banner--compact" role="alert">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <label className="jira-field">
              <span className="jira-field__label">
                Название <span className="jira-required">*</span>
              </span>
              <input
                ref={titleInputRef}
                type="text"
                className="jira-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Кратко опишите суть задачи..."
                maxLength={200}
                disabled={submitting}
              />
            </label>

            <label className="jira-field">
              <span className="jira-field__label">Описание</span>
              <textarea
                className="jira-textarea"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Подробности, шаги воспроизведения, критерии приёмки..."
                maxLength={4000}
                disabled={submitting}
              />
            </label>

            <div className="jira-form-grid">
              <label className="jira-field">
                <span className="jira-field__label">Статус</span>
                <select
                  className="jira-input jira-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  disabled={submitting}
                >
                  {KANBAN_COLUMNS.map((col) => (
                    <option key={col.status} value={col.status}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="jira-field">
                <span className="jira-field__label">
                  <Calendar size={13} /> Дедлайн
                </span>
                <div className="jira-deadline-input-row">
                  <input
                    type="datetime-local"
                    className="jira-input"
                    value={deadlineValue}
                    onChange={(e) => setDeadlineValue(e.target.value)}
                    disabled={submitting}
                  />
                  {deadlineValue && (
                    <button
                      type="button"
                      className="jira-btn jira-btn--subtle"
                      onClick={() => setDeadlineValue('')}
                      disabled={submitting}
                    >
                      Очистить
                    </button>
                  )}
                </div>
              </label>
            </div>

            {/* Tag Multi-Select */}
            <div className="jira-field">
              <span className="jira-field__label">Тэги</span>
              <div className="jira-tag-picker">
                {availableTags.length === 0 ? (
                  <span className="jira-muted-text">Тегов пока нет — создайте ниже</span>
                ) : (
                  availableTags.map((tag) => {
                    const selected = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        className={`jira-tag-option ${selected ? 'jira-tag-option--selected' : ''}`}
                        onClick={() => toggleTag(tag.id)}
                        disabled={submitting}
                      >
                        <TagBadge name={tag.name} size="sm" />
                      </button>
                    );
                  })
                )}
              </div>

              <div className="jira-inline-tag-add">
                <input
                  type="text"
                  className="jira-input jira-input--sm"
                  value={newTagName}
                  onChange={(e) => {
                    setNewTagName(e.target.value);
                    if (tagError) setTagError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleInlineCreateTag();
                    }
                  }}
                  placeholder="Новый тег (например, B2C, C2C)..."
                  maxLength={100}
                  disabled={submitting || creatingTag}
                />
                <button
                  type="button"
                  className="jira-btn jira-btn--subtle"
                  onClick={() => void handleInlineCreateTag()}
                  disabled={submitting || creatingTag || !newTagName.trim()}
                >
                  <Plus size={14} />
                  <span>Добавить тег</span>
                </button>
              </div>
              {tagError && (
                <div className="jira-inline-error" role="alert">
                  <AlertCircle size={14} />
                  <span>{tagError}</span>
                </div>
              )}
            </div>

            {/* Attachments Dropzone */}
            <div className="jira-field">
              <span className="jira-field__label">Вложения (файлы, скрины, фото)</span>
              <div
                className={`jira-dropzone ${dragActive ? 'jira-dropzone--active' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files.length > 0) {
                    addFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={20} />
                <div>
                  <strong>Перетащите файлы сюда</strong>, нажмите для выбора или вставьте скрин через{' '}
                  <kbd className="jira-kbd-inline">Ctrl+V</kbd>
                </div>
                <span className="jira-dropzone__sub">
                  Изображения, скриншоты, PDF и любые файлы до {maxAttachmentSizeMb} МБ
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {(existingAttachments.length > 0 || pendingFiles.length > 0) && (
                <div className="jira-attachment-draft-list">
                  {existingAttachments.map((att) => {
                    const isImg = isImageAttachment(att.contentType, att.fileName);
                    return (
                      <div key={att.id} className="jira-attachment-chip">
                        {isImg ? (
                          <img
                            src={getAttachmentFullUrl(att.url)}
                            alt={att.fileName}
                            className="jira-attachment-chip__thumb"
                          />
                        ) : (
                          <span className="jira-attachment-chip__icon">
                            <FileText size={16} />
                          </span>
                        )}
                        <div className="jira-attachment-chip__meta">
                          <span className="jira-attachment-chip__name">{att.fileName}</span>
                          <span className="jira-attachment-chip__size">
                            {formatFileSize(att.sizeBytes)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="jira-icon-btn jira-icon-btn--danger jira-icon-btn--xs"
                          onClick={() => markExistingRemoved(att.id)}
                          title="Удалить вложение"
                          disabled={submitting}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}

                  {pendingFiles.map((item) => (
                    <div
                      key={item.id}
                      className="jira-attachment-chip jira-attachment-chip--pending"
                    >
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="jira-attachment-chip__thumb"
                        />
                      ) : (
                        <span className="jira-attachment-chip__icon">
                          {isImageAttachment(item.file.type, item.file.name) ? (
                            <ImageIcon size={16} />
                          ) : (
                            <FileText size={16} />
                          )}
                        </span>
                      )}
                      <div className="jira-attachment-chip__meta">
                        <span className="jira-attachment-chip__name">{item.file.name}</span>
                        <span className="jira-attachment-chip__size">
                          {formatFileSize(item.file.size)} · новое
                        </span>
                      </div>
                      <button
                        type="button"
                        className="jira-icon-btn jira-icon-btn--danger jira-icon-btn--xs"
                        onClick={() => removePendingFile(item.id)}
                        title="Убрать из очереди"
                        disabled={submitting}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="jira-modal__footer jira-modal__footer--bordered">
            <button
              type="button"
              className="jira-btn jira-btn--subtle"
              onClick={onClose}
              disabled={submitting}
            >
              Отмена
            </button>
            <button
              type="submit"
              className="jira-btn jira-btn--primary"
              disabled={submitting || !title.trim()}
            >
              {submitting
                ? 'Сохранение...'
                : editingTask
                  ? 'Сохранить изменения'
                  : 'Создать задачу'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
