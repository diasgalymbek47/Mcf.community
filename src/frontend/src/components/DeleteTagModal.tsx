import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { TaskTag } from '../api/taskTagsApi';
import { TagBadge } from './TagBadge';

interface DeleteTagModalProps {
  tag: TaskTag | null;
  onClose: () => void;
  onConfirm: (tag: TaskTag) => Promise<void>;
}

export function DeleteTagModal({ tag, onClose, onConfirm }: DeleteTagModalProps) {
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!tag) return;
    setDeleting(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tag, onClose, deleting]);

  if (!tag) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm(tag);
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
        aria-labelledby="delete-tag-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="jira-modal__header">
          <div className="jira-modal__danger-title">
            <AlertTriangle size={20} className="jira-danger-icon" />
            <h2 id="delete-tag-title">Удалить тег?</h2>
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
            Вы собираетесь навсегда удалить тег из базы данных. Это действие нельзя отменить.
          </p>
          <div className="jira-delete-preview">
            <TagBadge name={tag.name} />
            <code className="jira-id-code">{tag.id}</code>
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
