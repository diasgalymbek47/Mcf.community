import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { DocPage } from '../api/docsApi';

interface DeleteDocModalProps {
  page: DocPage | null;
  childCount: number;
  onClose: () => void;
  onConfirm: (page: DocPage) => Promise<void>;
}

export function DeleteDocModal({ page, childCount, onClose, onConfirm }: DeleteDocModalProps) {
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!page) return;
    setDeleting(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [page, onClose, deleting]);

  if (!page) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm(page);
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
        aria-labelledby="delete-doc-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="jira-modal__header">
          <div className="jira-modal__danger-title">
            <AlertTriangle size={20} className="jira-danger-icon" />
            <h2 id="delete-doc-title">Удалить страницу?</h2>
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
            {childCount > 0
              ? `Страница и все её вложенные подстраницы (${childCount}) будут навсегда удалены.`
              : 'Страница будет навсегда удалена из пространства документации.'}
          </p>
          <div className="jira-delete-preview">
            <strong>
              {page.icon ? `${page.icon} ` : ''}
              {page.title}
            </strong>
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
