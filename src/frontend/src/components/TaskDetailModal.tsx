import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { getAttachmentFullUrl, type TaskAttachment, type TaskItem } from '../api/tasksApi';
import {
  formatDateTime,
  formatDeadline,
  formatFileSize,
  formatTaskKey,
  getDeadlineStatus,
  isImageAttachment,
} from '../utils/formatters';
import { getStatusMeta, KANBAN_COLUMNS, type TaskStatus } from '../utils/taskStatuses';
import { TagBadge } from './TagBadge';

interface TaskDetailModalProps {
  task: TaskItem | null;
  onClose: () => void;
  onEdit: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
  onChangeStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  onUploadFiles: (taskId: string, files: File[]) => Promise<void>;
  onDeleteAttachment: (taskId: string, attachment: TaskAttachment) => Promise<void>;
}

export function TaskDetailModal({
  task,
  onClose,
  onEdit,
  onDelete,
  onChangeStatus,
  onUploadFiles,
  onDeleteAttachment,
}: TaskDetailModalProps) {
  const [uploading, setUploading] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<string | null>(null);
  const [lightboxAttachment, setLightboxAttachment] = useState<TaskAttachment | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | File[]) => {
    if (!task) return;
    const list = Array.from(files).map((raw) =>
      raw.name === 'image.png'
        ? new File([raw], `screenshot-${Date.now()}.png`, { type: raw.type })
        : raw,
    );
    if (list.length === 0) return;

    setUploading(true);
    try {
      await onUploadFiles(task.id, list);
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    if (!task) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxAttachment) {
          setLightboxAttachment(null);
        } else {
          onClose();
        }
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) pasted.push(f);
        }
      }
      if (pasted.length > 0) {
        void handleFiles(pasted);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [task, lightboxAttachment, onClose]);

  if (!task) return null;

  const deadlineStatus = getDeadlineStatus(task.deadline);
  const images = task.attachments.filter((a) => isImageAttachment(a.contentType, a.fileName));
  const files = task.attachments.filter((a) => !isImageAttachment(a.contentType, a.fileName));

  const handleCopyId = async () => {
    await navigator.clipboard.writeText(task.id);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleRemoveAttachment = async (att: TaskAttachment) => {
    setDeletingAttachmentId(att.id);
    try {
      await onDeleteAttachment(task.id, att);
      if (lightboxAttachment?.id === att.id) {
        setLightboxAttachment(null);
      }
    } finally {
      setDeletingAttachmentId(null);
    }
  };

  return (
    <>
      <div className="jira-modal-backdrop" onMouseDown={onClose}>
        <div
          className="jira-modal jira-modal--xl"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-detail-title"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="jira-detail-header">
            <div className="jira-detail-header__key">
              <span className="jira-issue-key-badge">{formatTaskKey(task.id)}</span>
            </div>
            <div className="jira-detail-header__actions">
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => onEdit(task)}
              >
                <Pencil size={14} />
                <span>Редактировать</span>
              </button>
              <button
                type="button"
                className="jira-icon-btn jira-icon-btn--danger"
                onClick={() => onDelete(task)}
                title="Удалить задачу"
              >
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                className="jira-icon-btn"
                onClick={onClose}
                aria-label="Закрыть"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="jira-detail-body">
            {/* Left Content */}
            <div className="jira-detail-main">
              <h2 id="task-detail-title" className="jira-detail-title">
                {task.title}
              </h2>

              <section className="jira-detail-section">
                <h3 className="jira-detail-section__title">Описание</h3>
                {task.description ? (
                  <p className="jira-detail-description">{task.description}</p>
                ) : (
                  <p className="jira-muted-text">Описание не добавлено.</p>
                )}
              </section>

              <section className="jira-detail-section">
                <div className="jira-detail-section__head">
                  <h3 className="jira-detail-section__title">
                    <Paperclip size={15} />
                    <span>Вложения ({task.attachments.length})</span>
                  </h3>
                  <button
                    type="button"
                    className="jira-btn jira-btn--subtle"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    <Upload size={14} />
                    <span>{uploading ? 'Загрузка...' : 'Добавить файл'}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files) void handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>

                <div
                  className={`jira-dropzone jira-dropzone--compact ${
                    dragActive ? 'jira-dropzone--active' : ''
                  }`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    if (e.dataTransfer.files.length > 0) {
                      void handleFiles(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} />
                  <span>
                    Перетащите файл / фото сюда или нажмите <kbd className="jira-kbd-inline">Ctrl+V</kbd>{' '}
                    для вставки скриншота
                  </span>
                </div>

                {images.length > 0 && (
                  <div className="jira-image-gallery">
                    {images.map((img) => (
                      <div key={img.id} className="jira-image-card">
                        <div
                          className="jira-image-card__preview"
                          onClick={() => setLightboxAttachment(img)}
                        >
                          <img src={getAttachmentFullUrl(img.url)} alt={img.fileName} />
                          <span className="jira-image-card__zoom">
                            <ZoomIn size={16} />
                          </span>
                        </div>
                        <div className="jira-image-card__footer">
                          <div className="jira-image-card__meta">
                            <span className="jira-image-card__name" title={img.fileName}>
                              {img.fileName}
                            </span>
                            <span className="jira-image-card__size">
                              {formatFileSize(img.sizeBytes)}
                            </span>
                          </div>
                          <div className="jira-image-card__btns">
                            <a
                              href={getAttachmentFullUrl(img.url, true)}
                              download={img.fileName}
                              className="jira-icon-btn jira-icon-btn--xs"
                              title="Скачать"
                            >
                              <Download size={13} />
                            </a>
                            <button
                              type="button"
                              className="jira-icon-btn jira-icon-btn--danger jira-icon-btn--xs"
                              onClick={() => void handleRemoveAttachment(img)}
                              disabled={deletingAttachmentId === img.id}
                              title="Удалить"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {files.length > 0 && (
                  <div className="jira-file-list">
                    {files.map((file) => (
                      <div key={file.id} className="jira-file-row">
                        <span className="jira-file-row__icon">
                          <FileText size={16} />
                        </span>
                        <div className="jira-file-row__meta">
                          <span className="jira-file-row__name">{file.fileName}</span>
                          <span className="jira-file-row__sub">
                            {formatFileSize(file.sizeBytes)} · {formatDateTime(file.uploadedAtUtc)}
                          </span>
                        </div>
                        <div className="jira-file-row__actions">
                          <a
                            href={getAttachmentFullUrl(file.url, true)}
                            download={file.fileName}
                            className="jira-icon-btn"
                            title="Скачать"
                          >
                            <Download size={15} />
                          </a>
                          <button
                            type="button"
                            className="jira-icon-btn jira-icon-btn--danger"
                            onClick={() => void handleRemoveAttachment(file)}
                            disabled={deletingAttachmentId === file.id}
                            title="Удалить"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right Details Sidebar */}
            <aside className="jira-detail-aside">
              <div className="jira-detail-panel">
                <div className="jira-detail-panel__header">Сведения</div>

                <div className="jira-detail-field">
                  <span className="jira-detail-field__label">Статус</span>
                  <select
                    className="jira-status-select"
                    value={task.status}
                    style={{
                      backgroundColor: getStatusMeta(task.status).badgeBg,
                      color: getStatusMeta(task.status).badgeText,
                      borderColor: getStatusMeta(task.status).badgeBorder,
                    }}
                    onChange={(e) => void onChangeStatus(task.id, e.target.value as TaskStatus)}
                  >
                    {KANBAN_COLUMNS.map((col) => (
                      <option key={col.status} value={col.status}>
                        {col.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="jira-detail-field">
                  <span className="jira-detail-field__label">Дедлайн</span>
                  <div className="jira-detail-field__value">
                    {task.deadline ? (
                      <span
                        className={`jira-deadline-pill jira-deadline-pill--${deadlineStatus ?? 'normal'}`}
                      >
                        <Calendar size={13} />
                        <span>{formatDeadline(task.deadline)}</span>
                        {deadlineStatus === 'overdue' && <strong>· Просрочено</strong>}
                      </span>
                    ) : (
                      <span className="jira-muted-text">Не задан</span>
                    )}
                  </div>
                </div>

                <div className="jira-detail-field">
                  <span className="jira-detail-field__label">Тэги</span>
                  <div className="jira-detail-field__tags">
                    {task.tags.length > 0 ? (
                      task.tags.map((tag) => <TagBadge key={tag.id} name={tag.name} size="sm" />)
                    ) : (
                      <span className="jira-muted-text">Нет тегов</span>
                    )}
                  </div>
                </div>

                <div className="jira-detail-field">
                  <span className="jira-detail-field__label">Создана</span>
                  <span className="jira-detail-field__meta">
                    <Clock size={12} /> {formatDateTime(task.createdAtUtc)}
                  </span>
                </div>

                <div className="jira-detail-field">
                  <span className="jira-detail-field__label">Обновлена</span>
                  <span className="jira-detail-field__meta">
                    <Clock size={12} /> {formatDateTime(task.updatedAtUtc)}
                  </span>
                </div>

                <div className="jira-detail-field">
                  <span className="jira-detail-field__label">UUID</span>
                  <div className="jira-id-cell">
                    <code className="jira-id-code jira-id-code--truncate">{task.id}</code>
                    <button
                      type="button"
                      className="jira-icon-btn jira-icon-btn--xs"
                      onClick={() => void handleCopyId()}
                      title="Скопировать ID"
                    >
                      {copied ? <Check size={13} className="jira-success-icon" /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Lightbox for Images & Screenshots */}
      {lightboxAttachment && (
        <div
          className="jira-lightbox-backdrop"
          onMouseDown={() => setLightboxAttachment(null)}
        >
          <div className="jira-lightbox" onMouseDown={(e) => e.stopPropagation()}>
            <div className="jira-lightbox__bar">
              <span>{lightboxAttachment.fileName}</span>
              <div className="jira-lightbox__actions">
                <a
                  href={getAttachmentFullUrl(lightboxAttachment.url, true)}
                  download={lightboxAttachment.fileName}
                  className="jira-btn jira-btn--subtle"
                >
                  <Download size={14} />
                  <span>Скачать</span>
                </a>
                <button
                  type="button"
                  className="jira-icon-btn jira-lightbox__close"
                  onClick={() => setLightboxAttachment(null)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <img
              src={getAttachmentFullUrl(lightboxAttachment.url)}
              alt={lightboxAttachment.fileName}
              className="jira-lightbox__img"
            />
          </div>
        </div>
      )}
    </>
  );
}
