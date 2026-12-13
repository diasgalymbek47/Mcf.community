import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bold,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Code,
  Columns2,
  Eye,
  FilePlus,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Info,
  Italic,
  Link as LinkIcon,
  List,
  Pencil,
  Plus,
  Save,
  Table,
  Trash2,
} from 'lucide-react';
import type { DocPage, SaveDocPagePayload } from '../api/docsApi';
import { formatDateTime } from '../utils/formatters';
import { renderMarkdown } from '../utils/markdownRenderer';

interface DocsViewProps {
  pages: DocPage[];
  loading: boolean;
  searchQuery: string;
  onCreatePage: (payload: SaveDocPagePayload) => Promise<DocPage>;
  onUpdatePage: (id: string, payload: SaveDocPagePayload) => Promise<DocPage>;
  onRequestDelete: (page: DocPage, descendantCount: number) => void;
}

type EditorTab = 'write' | 'split' | 'preview';

const EMOJI_OPTIONS = ['📘', '🚀', '⚙️', '🏗️', '📋', '💡', '🔐', '🎨', '🧪', '📊', '📌', '🧩'];

function collectDescendantIds(pageId: string, pages: DocPage[]): Set<string> {
  const result = new Set<string>();
  const stack = [pageId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const p of pages) {
      if (p.parentId === current && !result.has(p.id)) {
        result.add(p.id);
        stack.push(p.id);
      }
    }
  }
  return result;
}

export function DocsView({
  pages,
  loading,
  searchQuery,
  onCreatePage,
  onUpdatePage,
  onRequestDelete,
}: DocsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const [isEditing, setIsEditing] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('split');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftIcon, setDraftIcon] = useState<string>('📄');
  const [draftParentId, setDraftParentId] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  // Auto-select first page when loaded or when selected page was deleted
  useEffect(() => {
    if (isCreatingNew) return;
    if (selectedId && pages.some((p) => p.id === selectedId)) return;
    if (pages.length > 0) {
      const rootFirst = pages.find((p) => p.parentId === null) ?? pages[0];
      setSelectedId(rootFirst.id);
    } else {
      setSelectedId(null);
    }
  }, [pages, selectedId, isCreatingNew]);

  // Expand parents when pages load
  useEffect(() => {
    const parents = new Set<string>();
    for (const p of pages) {
      if (p.parentId) parents.add(p.parentId);
    }
    if (parents.size > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        parents.forEach((id) => next.add(id));
        return next;
      });
    }
  }, [pages]);

  const selectedPage = useMemo(
    () => (selectedId ? pages.find((p) => p.id === selectedId) ?? null : null),
    [pages, selectedId],
  );

  const pagesById = useMemo(() => {
    const map = new Map<string, DocPage>();
    for (const p of pages) map.set(p.id, p);
    return map;
  }, [pages]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, DocPage[]>();
    for (const p of pages) {
      const key = p.parentId ?? null;
      const arr = map.get(key) ?? [];
      arr.push(p);
      map.set(key, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtUtc.localeCompare(b.createdAtUtc));
    }
    return map;
  }, [pages]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return pages.filter(
      (p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q),
    );
  }, [pages, searchQuery]);

  const breadcrumbs = useMemo(() => {
    if (!selectedPage) return [];
    const chain: DocPage[] = [];
    let current: DocPage | undefined = selectedPage;
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      chain.unshift(current);
      current = current.parentId ? pagesById.get(current.parentId) : undefined;
    }
    return chain;
  }, [selectedPage, pagesById]);

  const availableParents = useMemo(() => {
    if (isCreatingNew || !selectedPage) return pages;
    const forbidden = collectDescendantIds(selectedPage.id, pages);
    forbidden.add(selectedPage.id);
    return pages.filter((p) => !forbidden.has(p.id));
  }, [pages, isCreatingNew, selectedPage]);

  const startCreate = (parentId: string | null = null) => {
    setIsCreatingNew(true);
    setIsEditing(true);
    setDraftTitle('');
    setDraftContent('');
    setDraftIcon(parentId ? '📄' : '📘');
    setDraftParentId(parentId);
    setEditorError(null);
    setShowEmojiPicker(false);
    if (parentId) {
      setExpandedIds((prev) => new Set(prev).add(parentId));
    }
    window.setTimeout(() => titleInputRef.current?.focus(), 20);
  };

  const startEdit = (page: DocPage) => {
    setSelectedId(page.id);
    setIsCreatingNew(false);
    setIsEditing(true);
    setDraftTitle(page.title);
    setDraftContent(page.content);
    setDraftIcon(page.icon || '📄');
    setDraftParentId(page.parentId);
    setEditorError(null);
    setShowEmojiPicker(false);
    window.setTimeout(() => titleInputRef.current?.focus(), 20);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setIsCreatingNew(false);
    setEditorError(null);
    setShowEmojiPicker(false);
  };

  const handleSave = async () => {
    const trimmedTitle = draftTitle.trim();
    if (!trimmedTitle) {
      setEditorError('Введите заголовок страницы.');
      titleInputRef.current?.focus();
      return;
    }

    setSaving(true);
    setEditorError(null);
    try {
      const payload: SaveDocPagePayload = {
        title: trimmedTitle,
        content: draftContent,
        icon: draftIcon || null,
        parentId: draftParentId,
      };

      let saved: DocPage;
      if (isCreatingNew) {
        saved = await onCreatePage(payload);
      } else if (selectedPage) {
        saved = await onUpdatePage(selectedPage.id, payload);
      } else {
        return;
      }

      setSelectedId(saved.id);
      if (saved.parentId) {
        setExpandedIds((prev) => new Set(prev).add(saved.parentId!));
      }
      setIsEditing(false);
      setIsCreatingNew(false);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Не удалось сохранить страницу.');
    } finally {
      setSaving(false);
    }
  };

  // Ctrl+S shortcut in editor
  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!saving) void handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const insertMarkdown = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      setDraftContent((prev) => prev + before + placeholder + after);
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = draftContent.slice(start, end) || placeholder;
    const next =
      draftContent.slice(0, start) + before + selected + after + draftContent.slice(end);
    setDraftContent(next);

    window.setTimeout(() => {
      el.focus();
      const cursorStart = start + before.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    }, 0);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTree = (parentId: string | null, depth = 0) => {
    const nodes = childrenByParent.get(parentId) ?? [];
    return nodes.map((page) => {
      const kids = childrenByParent.get(page.id) ?? [];
      const hasKids = kids.length > 0;
      const isExpanded = expandedIds.has(page.id);
      const isActive = !isCreatingNew && selectedId === page.id;

      return (
        <div key={page.id}>
          <div
            className={`conf-tree-row ${isActive ? 'conf-tree-row--active' : ''}`}
            style={{ paddingLeft: `${10 + depth * 16}px` }}
            onClick={() => {
              if (isEditing && isCreatingNew) setIsCreatingNew(false);
              setIsEditing(false);
              setSelectedId(page.id);
            }}
          >
            <button
              type="button"
              className={`conf-tree-chevron ${!hasKids ? 'conf-tree-chevron--hidden' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                if (hasKids) toggleExpand(page.id);
              }}
              aria-label="Свернуть/развернуть"
            >
              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>

            <span className="conf-tree-icon">{page.icon || '📄'}</span>
            <span className="conf-tree-title" title={page.title}>
              {page.title}
            </span>

            <button
              type="button"
              className="conf-tree-add"
              onClick={(e) => {
                e.stopPropagation();
                startCreate(page.id);
              }}
              title={`Добавить подстраницу в «${page.title}»`}
            >
              <Plus size={13} />
            </button>
          </div>

          {hasKids && isExpanded && renderTree(page.id, depth + 1)}
        </div>
      );
    });
  };

  const childPages = selectedPage ? childrenByParent.get(selectedPage.id) ?? [] : [];

  return (
    <div className="conf-workspace">
      {/* Left Confluence Page Tree */}
      <aside className="conf-tree-panel">
        <div className="conf-tree-panel__header">
          <span className="conf-tree-panel__title">Страницы</span>
          <button
            type="button"
            className="jira-icon-btn jira-icon-btn--xs"
            onClick={() => startCreate(null)}
            title="Создать корневую страницу"
          >
            <Plus size={15} />
          </button>
        </div>

        <div className="conf-tree-panel__body">
          {loading && pages.length === 0 ? (
            <div className="conf-tree-empty">Загрузка страниц...</div>
          ) : searchMatches !== null ? (
            searchMatches.length === 0 ? (
              <div className="conf-tree-empty">По запросу ничего не найдено</div>
            ) : (
              searchMatches.map((page) => (
                <div
                  key={page.id}
                  className={`conf-tree-row ${
                    !isCreatingNew && selectedId === page.id ? 'conf-tree-row--active' : ''
                  }`}
                  style={{ paddingLeft: '12px' }}
                  onClick={() => {
                    setIsCreatingNew(false);
                    setIsEditing(false);
                    setSelectedId(page.id);
                  }}
                >
                  <span className="conf-tree-icon">{page.icon || '📄'}</span>
                  <span className="conf-tree-title">{page.title}</span>
                </div>
              ))
            )
          ) : pages.length === 0 ? (
            <div className="conf-tree-empty">
              <p>Документов пока нет</p>
              <button
                type="button"
                className="jira-btn jira-btn--primary"
                onClick={() => startCreate(null)}
              >
                <Plus size={14} />
                <span>Создать страницу</span>
              </button>
            </div>
          ) : (
            renderTree(null)
          )}
        </div>
      </aside>

      {/* Right Document Canvas / Editor */}
      <section className="conf-canvas">
        {isEditing ? (
          <div className="conf-editor">
            {/* Editor Sticky Top Bar */}
            <div className="conf-editor__topbar">
              <div className="conf-editor__toolbar">
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('# ', '', 'Заголовок')}
                  title="Заголовок 1"
                >
                  <Heading1 size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('## ', '', 'Подзаголовок')}
                  title="Заголовок 2"
                >
                  <Heading2 size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('### ', '', 'Раздел')}
                  title="Заголовок 3"
                >
                  <Heading3 size={15} />
                </button>
                <span className="conf-tool-sep" />
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('**', '**', 'жирный текст')}
                  title="Жирный"
                >
                  <Bold size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('*', '*', 'курсив')}
                  title="Курсив"
                >
                  <Italic size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('`', '`', 'code')}
                  title="Код в строке"
                >
                  <Code size={15} />
                </button>
                <span className="conf-tool-sep" />
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('- ', '', 'Пункт списка')}
                  title="Список"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('- [ ] ', '', 'Задача')}
                  title="Чеклист"
                >
                  <CheckSquare size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('\n> [!INFO] ', '\n', 'Важная информация')}
                  title="Инфо-панель Confluence"
                >
                  <Info size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() =>
                    insertMarkdown(
                      '\n| Колонка 1 | Колонка 2 |\n| --- | --- |\n| Значение 1 | Значение 2 |\n',
                    )
                  }
                  title="Таблица"
                >
                  <Table size={15} />
                </button>
                <button
                  type="button"
                  className="conf-tool-btn"
                  onClick={() => insertMarkdown('[', '](https://example.com)', 'Ссылка')}
                  title="Ссылка"
                >
                  <LinkIcon size={15} />
                </button>
              </div>

              <div className="conf-editor__actions">
                <div className="jira-view-switch" role="group">
                  <button
                    type="button"
                    className={`jira-view-switch__btn ${
                      editorTab === 'write' ? 'jira-view-switch__btn--active' : ''
                    }`}
                    onClick={() => setEditorTab('write')}
                    title="Только редактор"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className={`jira-view-switch__btn ${
                      editorTab === 'split' ? 'jira-view-switch__btn--active' : ''
                    }`}
                    onClick={() => setEditorTab('split')}
                    title="Редактор + Предпросмотр"
                  >
                    <Columns2 size={13} />
                  </button>
                  <button
                    type="button"
                    className={`jira-view-switch__btn ${
                      editorTab === 'preview' ? 'jira-view-switch__btn--active' : ''
                    }`}
                    onClick={() => setEditorTab('preview')}
                    title="Только предпросмотр"
                  >
                    <Eye size={13} />
                  </button>
                </div>

                <button
                  type="button"
                  className="jira-btn jira-btn--subtle"
                  onClick={cancelEdit}
                  disabled={saving}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  className="jira-btn jira-btn--primary"
                  onClick={() => void handleSave()}
                  disabled={saving || !draftTitle.trim()}
                >
                  <Save size={15} />
                  <span>{saving ? 'Публикация...' : 'Опубликовать'}</span>
                </button>
              </div>
            </div>

            {editorError && (
              <div className="jira-alert-banner jira-alert-banner--compact" role="alert">
                <AlertCircle size={16} />
                <span>{editorError}</span>
              </div>
            )}

            {/* Meta Row: Emoji + Parent Page + Title */}
            <div className="conf-editor__header">
              <div className="conf-editor__meta-row">
                <div className="conf-emoji-wrap">
                  <button
                    type="button"
                    className="conf-emoji-btn"
                    onClick={() => setShowEmojiPicker((v) => !v)}
                    title="Выбрать иконку страницы"
                  >
                    {draftIcon || '📄'}
                  </button>
                  {showEmojiPicker && (
                    <div className="conf-emoji-popover">
                      {EMOJI_OPTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="conf-emoji-option"
                          onClick={() => {
                            setDraftIcon(emoji);
                            setShowEmojiPicker(false);
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <label className="conf-parent-select-wrap">
                  <span>Родительская страница:</span>
                  <select
                    className="jira-input jira-input--sm jira-select"
                    value={draftParentId ?? ''}
                    onChange={(e) => setDraftParentId(e.target.value || null)}
                    disabled={saving}
                  >
                    <option value="">Корень пространства</option>
                    {availableParents.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.icon ? `${p.icon} ` : ''}
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <input
                ref={titleInputRef}
                type="text"
                className="conf-title-input"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Заголовок страницы..."
                maxLength={200}
                disabled={saving}
              />
            </div>

            {/* Editor Split Panes */}
            <div className={`conf-editor__panes conf-editor__panes--${editorTab}`}>
              {(editorTab === 'write' || editorTab === 'split') && (
                <textarea
                  ref={textareaRef}
                  className="conf-markdown-input"
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="Начните писать документацию в Markdown...&#10;&#10;Подсказки:&#10;## Заголовок&#10;> [!INFO] Информационная панель&#10;- [ ] Пункт чеклиста&#10;```csharp&#10;Console.WriteLine(&quot;Hello&quot;);&#10;```"
                  disabled={saving}
                />
              )}

              {(editorTab === 'preview' || editorTab === 'split') && (
                <div className="conf-preview-pane">
                  {draftContent.trim() ? (
                    <div className="conf-prose">{renderMarkdown(draftContent)}</div>
                  ) : (
                    <p className="jira-muted-text">Предпросмотр появится здесь…</p>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : selectedPage ? (
          <article className="conf-reader">
            <div className="conf-reader__topbar">
              <div className="conf-reader__crumbs">
                <span>Документация</span>
                {breadcrumbs.map((crumb) => (
                  <span key={crumb.id} className="conf-reader__crumb-item">
                    <ChevronRight size={13} />
                    <button
                      type="button"
                      className={`conf-crumb-btn ${
                        crumb.id === selectedPage.id ? 'conf-crumb-btn--active' : ''
                      }`}
                      onClick={() => setSelectedId(crumb.id)}
                    >
                      {crumb.icon ? `${crumb.icon} ` : ''}
                      {crumb.title}
                    </button>
                  </span>
                ))}
              </div>

              <div className="conf-reader__actions">
                <button
                  type="button"
                  className="jira-btn jira-btn--subtle"
                  onClick={() => startCreate(selectedPage.id)}
                >
                  <FilePlus size={15} />
                  <span>Подстраница</span>
                </button>
                <button
                  type="button"
                  className="jira-btn jira-btn--primary"
                  onClick={() => startEdit(selectedPage)}
                >
                  <Pencil size={14} />
                  <span>Редактировать</span>
                </button>
                <button
                  type="button"
                  className="jira-icon-btn jira-icon-btn--danger"
                  onClick={() =>
                    onRequestDelete(
                      selectedPage,
                      collectDescendantIds(selectedPage.id, pages).size,
                    )
                  }
                  title="Удалить страницу"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            <div className="conf-reader__content">
              <header className="conf-doc-header">
                <h1 className="conf-doc-title">
                  {selectedPage.icon && <span className="conf-doc-icon">{selectedPage.icon}</span>}
                  <span>{selectedPage.title}</span>
                </h1>
                <div className="conf-doc-meta">
                  <span>
                    <Clock size={13} /> Обновлено: {formatDateTime(selectedPage.updatedAtUtc)}
                  </span>
                  {childPages.length > 0 && (
                    <span>
                      <FileText size={13} /> Подстраниц: {childPages.length}
                    </span>
                  )}
                </div>
              </header>

              <div className="conf-prose">
                {selectedPage.content.trim() ? (
                  renderMarkdown(selectedPage.content)
                ) : (
                  <div className="conf-empty-body">
                    <p>Эта страница пока пустая.</p>
                    <button
                      type="button"
                      className="jira-btn jira-btn--subtle"
                      onClick={() => startEdit(selectedPage)}
                    >
                      <Pencil size={14} />
                      <span>Добавить содержимое</span>
                    </button>
                  </div>
                )}
              </div>

              {childPages.length > 0 && (
                <section className="conf-children-section">
                  <h3 className="conf-children-section__title">Дочерние страницы</h3>
                  <div className="conf-children-grid">
                    {childPages.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        className="conf-child-card"
                        onClick={() => setSelectedId(child.id)}
                      >
                        <span className="conf-child-card__icon">{child.icon || '📄'}</span>
                        <div className="conf-child-card__meta">
                          <strong>{child.title}</strong>
                          <span>Обновлено {formatDateTime(child.updatedAtUtc)}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </article>
        ) : (
          <div className="jira-empty-state conf-empty-canvas">
            <BookOpen size={34} className="jira-empty-state__icon" />
            <h3>Пространство документации пусто</h3>
            <p>
              Создайте первую страницу для описания архитектуры, спецификаций, API или инструкций
              команды.
            </p>
            <button
              type="button"
              className="jira-btn jira-btn--primary"
              onClick={() => startCreate(null)}
            >
              <Plus size={16} />
              <span>Создать страницу</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
