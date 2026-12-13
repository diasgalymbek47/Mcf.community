import { useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { TagBadge } from './TagBadge';

interface CreateTagModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
  existingNames: string[];
}

const SUGGESTIONS = ['B2C', 'C2C', 'Backend', 'Frontend', 'Tech Debt', 'Urgent'];

export function CreateTagModal({
  isOpen,
  onClose,
  onSubmit,
  existingNames,
}: CreateTagModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setError(null);
      setSubmitting(false);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const existingLower = new Set(existingNames.map((n) => n.toLowerCase()));
  const availableSuggestions = SUGGESTIONS.filter((s) => !existingLower.has(s.toLowerCase()));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Введите название тега.');
      return;
    }
    if (trimmed.length > 100) {
      setError('Название не должно превышать 100 символов.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать тег.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="jira-modal-backdrop" onMouseDown={() => !submitting && onClose()}>
      <div
        className="jira-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-tag-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="jira-modal__header">
          <h2 id="create-tag-title">Создать тег задачи</h2>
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

        <form onSubmit={handleSubmit}>
          <div className="jira-modal__body">
            <p className="jira-modal__hint">
              Тег должен быть уникальным (без учёта регистра). Например: <strong>B2C</strong>,{' '}
              <strong>C2C</strong>, <strong>Feature</strong>, <strong>Bug</strong>.
            </p>

            <label className="jira-field">
              <span className="jira-field__label">
                Название тега <span className="jira-required">*</span>
              </span>
              <input
                ref={inputRef}
                type="text"
                className={`jira-input ${error ? 'jira-input--error' : ''}`}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Например, B2C"
                maxLength={100}
                disabled={submitting}
              />
            </label>

            {error && (
              <div className="jira-inline-error" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            {name.trim() && (
              <div className="jira-preview-row">
                <span className="jira-preview-row__label">Предпросмотр:</span>
                <TagBadge name={name.trim()} />
              </div>
            )}

            {availableSuggestions.length > 0 && (
              <div className="jira-suggestions">
                <span className="jira-suggestions__label">Быстрый выбор:</span>
                <div className="jira-suggestions__list">
                  {availableSuggestions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="jira-suggestion-chip"
                      onClick={() => {
                        setName(item);
                        setError(null);
                        inputRef.current?.focus();
                      }}
                    >
                      + {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="jira-modal__footer">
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
              disabled={submitting || !name.trim()}
            >
              {submitting ? 'Создание...' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
