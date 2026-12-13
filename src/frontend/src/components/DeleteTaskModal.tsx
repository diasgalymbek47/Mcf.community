import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { TaskItem } from '../api/tasksApi';
import { formatTaskKey } from '../utils/formatters';

interface DeleteTaskModalProps {
  task: TaskItem | null;
  onClose: () => void;
  onConfirm: (task: TaskItem) => Promise<void>;
}

export function DeleteTaskModal({ task, onClose, onConfirm }: DeleteTaskModalProps) {
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!task) return;
    setDeleting(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, onClose, deleting]);

  if (!task) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm(task);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="jira-modal-backdrop" onMouseDown={() => !deleting && onClose()}>
      <div
        className="jira-modal jira-modal--sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-task-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="jira-modal__header">
          <div className="jira-modal__danger-title">
            <AlertTriangle size={20} className="jira-danger-icon" />
            <h2 id="delete-task-title">Удалить задачу?</h2>
          </div>
          <button
            type="button"
            className="jira-icon-btn"
            onClick={onClose}
            disabled={deleting}
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
        </div>

        <div className="jira-modal__body">
          <p className="jira-modal__hint">
            Задача и все её вложения ({task.attachments.length}) будут безвозвратно удалены.
          </p>
          <div className="jira-delete-preview">
            <span className="jira-issue-key-badge">{formatTaskKey(task.id)}</span>
            <strong>{task.title}</strong>
          </div>
        </div>

        <div className="jira-modal__footer">
          <button
            type="button"
            className="jira-btn jira-btn--subtle"
            onClick={onClose}
            disabled={deleting}
          >
            Отмена
          </button>
          <button
            type="button"
            className="jira-btn jira-btn--danger"
            onClick={handleConfirm}
            disabled={deleting}
          >
            {deleting ? 'Удаление...' : 'Удалить'}
          </button>
        </div>
      </div>
    </div>
  );
}
