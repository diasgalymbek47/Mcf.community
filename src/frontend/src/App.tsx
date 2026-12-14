import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Copy,
  KanbanSquare,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Tag,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  createDocPage,
  deleteDocPage,
  getAllDocPages,
  updateDocPage,
  type DocPage,
  type SaveDocPagePayload,
} from './api/docsApi';
import {
  ApiError,
  createTaskTag,
  deleteTaskTag,
  getAllTaskTags,
  updateTaskTag,
  type TaskTag,
} from './api/taskTagsApi';
import { fetchBackendSettings } from './api/settingsApi';
import {
  createTask,
  deleteTask,
  deleteTaskAttachment,
  getAllTasks,
  getTaskById,
  moveTask,
  updateTask,
  uploadTaskAttachment,
  type SaveTaskPayload,
  type TaskAttachment,
  type TaskItem,
} from './api/tasksApi';
import { AppSwitcher, type ActiveApp } from './components/AppSwitcher';
import { CreateTagModal } from './components/CreateTagModal';
import { DeleteDocModal } from './components/DeleteDocModal';
import { DeleteTagModal } from './components/DeleteTagModal';
import { DeleteTaskModal } from './components/DeleteTaskModal';
import { DocsView } from './components/DocsView';
import { KanbanBoard } from './components/KanbanBoard';
import { MockServerApp } from './components/mockserver/MockServerApp';
import { PaginationBar } from './components/PaginationBar';
import { SettingsView } from './components/SettingsView';
import { TagBadge } from './components/TagBadge';
import { TaskDetailModal } from './components/TaskDetailModal';
import { TaskFormModal } from './components/TaskFormModal';
import { TasksView } from './components/TasksView';
import { useRuntimeSettings } from './settings/runtimeSettings';
import { getStatusMeta, type TaskStatus } from './utils/taskStatuses';

type ActiveSection = 'kanban' | 'tasks' | 'docs' | 'tags' | 'settings';
type TagViewMode = 'table' | 'grid';

interface ToastItem {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

function applyOptimisticMove(
  list: TaskItem[],
  taskId: string,
  targetStatus: TaskStatus,
  targetIndex: number,
): TaskItem[] {
  const moving = list.find((t) => t.id === taskId);
  if (!moving) return list;

  const previousStatus = moving.status;
  const targetSiblings = list
    .filter((t) => t.status === targetStatus && t.id !== taskId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const clamped = Math.max(0, Math.min(targetIndex, targetSiblings.length));
  const updatedMoving: TaskItem = { ...moving, status: targetStatus, sortOrder: clamped };
  targetSiblings.splice(clamped, 0, updatedMoving);

  const nextOrderMap = new Map<string, { status: TaskStatus; sortOrder: number }>();
  targetSiblings.forEach((t, idx) => {
    nextOrderMap.set(t.id, { status: targetStatus, sortOrder: idx });
  });

  if (previousStatus !== targetStatus) {
    const oldSiblings = list
      .filter((t) => t.status === previousStatus && t.id !== taskId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    oldSiblings.forEach((t, idx) => {
      nextOrderMap.set(t.id, { status: previousStatus, sortOrder: idx });
    });
  }

  return list.map((item) => {
    const update = nextOrderMap.get(item.id);
    return update ? { ...item, status: update.status, sortOrder: update.sortOrder } : item;
  });
}

export function App() {
  const { settings } = useRuntimeSettings();
  const apiBaseUrl = settings.endpoints.apiBaseUrl;
  const toastDurationMs = settings.app.toastDurationMs;
  const autoRefreshIntervalSec = settings.app.autoRefreshIntervalSec;

  const [activeApp, setActiveApp] = useState<ActiveApp>(() =>
    window.location.hash === '#mockserver' ? 'mockserver' : 'tracker',
  );
  const [section, setSection] = useState<ActiveSection>(
    () => (settings.app.defaultSection as ActiveSection) || 'kanban',
  );

  const handleSelectApp = useCallback((app: ActiveApp) => {
    setActiveApp(app);
    window.history.replaceState(null, '', app === 'mockserver' ? '#mockserver' : '#tracker');
  }, []);

  const handleOpenSettingsFromOtherApp = useCallback(() => {
    setActiveApp('tracker');
    setSection('settings');
    window.history.replaceState(null, '', '#tracker');
  }, []);
  const [tagViewMode, setTagViewMode] = useState<TagViewMode>('table');
  const [tagsPage, setTagsPage] = useState(1);
  const [tagsPageSize, setTagsPageSize] = useState(20);

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [tags, setTags] = useState<TaskTag[]>([]);
  const [docs, setDocs] = useState<DocPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');

  // Tag states
  const [quickTagName, setQuickTagName] = useState('');
  const [quickTagError, setQuickTagError] = useState<string | null>(null);
  const [quickTagCreating, setQuickTagCreating] = useState(false);
  const [isCreateTagOpen, setIsCreateTagOpen] = useState(false);
  const [tagToDelete, setTagToDelete] = useState<TaskTag | null>(null);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState('');
  const [editingTagError, setEditingTagError] = useState<string | null>(null);
  const [savingTagEdit, setSavingTagEdit] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Task modal states
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [createDefaultStatus, setCreateDefaultStatus] = useState<TaskStatus>('Todo');
  const [viewingTaskId, setViewingTaskId] = useState<string | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<TaskItem | null>(null);
  const [docToDelete, setDocToDelete] = useState<{ page: DocPage; childCount: number } | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const editTagInputRef = useRef<HTMLInputElement>(null);
  const toastCounter = useRef(0);

  const viewingTask = useMemo(
    () => (viewingTaskId ? tasks.find((t) => t.id === viewingTaskId) ?? null : null),
    [tasks, viewingTaskId],
  );

  const pushToast = useCallback(
    (kind: 'success' | 'error', text: string) => {
      const id = ++toastCounter.current;
      setToasts((prev) => [...prev, { id, kind, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, toastDurationMs);
    },
    [toastDurationMs],
  );

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [tasksData, tagsData, docsData] = await Promise.all([
        getAllTasks(),
        getAllTaskTags(),
        getAllDocPages(),
      ]);
      setTasks(tasksData);
      setTags(tagsData);
      setDocs(docsData);
      setApiOnline(true);
    } catch (err) {
      setApiOnline(false);
      setLoadError(
        err instanceof ApiError
          ? err.message
          : `Не удалось подключиться к API (${apiBaseUrl}). Убедитесь, что бэкенд запущен.`,
      );
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    void fetchBackendSettings(apiBaseUrl).catch(() => {
      // Backend might be offline; keep local settings
    });
    void fetchAll();
  }, [apiBaseUrl, fetchAll]);

  useEffect(() => {
    if (!autoRefreshIntervalSec || autoRefreshIntervalSec <= 0) return;
    const timer = window.setInterval(() => {
      void fetchAll();
    }, autoRefreshIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshIntervalSec, fetchAll]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (editingTagId) {
      editTagInputRef.current?.focus();
      editTagInputRef.current?.select();
    }
  }, [editingTagId]);

  const filteredTags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter(
      (t) => t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q),
    );
  }, [tags, searchQuery]);

  useEffect(() => {
    setTagsPage(1);
  }, [searchQuery]);

  const paginatedTags = useMemo(() => {
    const start = (tagsPage - 1) * tagsPageSize;
    return filteredTags.slice(start, start + tagsPageSize);
  }, [filteredTags, tagsPage, tagsPageSize]);

  // --- Tag CRUD ---
  const handleCreateTag = async (name: string): Promise<TaskTag> => {
    const created = await createTaskTag(name);
    setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    setApiOnline(true);
    pushToast('success', `Тег «${created.name}» создан`);
    return created;
  };

  const handleQuickCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTagName.trim();
    if (!trimmed) {
      setQuickTagError('Введите название тега.');
      return;
    }

    setQuickTagError(null);
    setQuickTagCreating(true);
    try {
      await handleCreateTag(trimmed);
      setQuickTagName('');
    } catch (err) {
      setQuickTagError(err instanceof Error ? err.message : 'Ошибка создания тега.');
    } finally {
      setQuickTagCreating(false);
    }
  };

  const startEditingTag = (tag: TaskTag) => {
    setEditingTagId(tag.id);
    setEditingTagName(tag.name);
    setEditingTagError(null);
  };

  const cancelEditingTag = () => {
    setEditingTagId(null);
    setEditingTagName('');
    setEditingTagError(null);
  };

  const saveTagEdit = async (tag: TaskTag) => {
    const trimmed = editingTagName.trim();
    if (!trimmed) {
      setEditingTagError('Название не может быть пустым.');
      return;
    }
    if (trimmed === tag.name) {
      cancelEditingTag();
      return;
    }

    setSavingTagEdit(true);
    setEditingTagError(null);
    try {
      const updated = await updateTaskTag(tag.id, trimmed);
      setTags((prev) =>
        prev
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setTasks((prev) =>
        prev.map((task) => ({
          ...task,
          tags: task.tags.map((t) => (t.id === updated.id ? updated : t)),
        })),
      );
      pushToast('success', `Тег обновлён: «${updated.name}»`);
      cancelEditingTag();
    } catch (err) {
      setEditingTagError(err instanceof Error ? err.message : 'Ошибка обновления тега.');
    } finally {
      setSavingTagEdit(false);
    }
  };

  const handleDeleteTagConfirm = async (tag: TaskTag) => {
    try {
      await deleteTaskTag(tag.id);
      setTags((prev) => prev.filter((item) => item.id !== tag.id));
      setTasks((prev) =>
        prev.map((task) => ({
          ...task,
          tags: task.tags.filter((t) => t.id !== tag.id),
        })),
      );
      if (editingTagId === tag.id) cancelEditingTag();
      pushToast('success', `Тег «${tag.name}» удалён`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Не удалось удалить тег.');
      throw err;
    }
  };

  // --- Task CRUD, Kanban Move & Attachments ---
  const openCreateTask = (defaultStatus: TaskStatus = 'Todo') => {
    setEditingTask(null);
    setCreateDefaultStatus(defaultStatus);
    setIsTaskFormOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setViewingTaskId(null);
    setEditingTask(task);
    setIsTaskFormOpen(true);
  };

  const handleSaveTask = async (
    payload: SaveTaskPayload,
    newFiles: File[],
    removedAttachmentIds: string[],
    editingId?: string,
  ) => {
    let saved = editingId
      ? await updateTask(editingId, payload)
      : await createTask(payload);

    for (const attachmentId of removedAttachmentIds) {
      await deleteTaskAttachment(saved.id, attachmentId);
    }

    for (const file of newFiles) {
      await uploadTaskAttachment(saved.id, file);
    }

    if (newFiles.length > 0 || removedAttachmentIds.length > 0) {
      saved = await getTaskById(saved.id);
    }

    setTasks((prev) => {
      const exists = prev.some((t) => t.id === saved.id);
      if (exists) {
        return prev.map((t) => (t.id === saved.id ? saved : t));
      }
      return [...prev, saved];
    });

    setApiOnline(true);
    pushToast(
      'success',
      editingId ? `Задача «${saved.title}» обновлена` : `Задача «${saved.title}» создана`,
    );
  };

  const handleMoveTask = async (
    taskId: string,
    targetStatus: TaskStatus,
    targetIndex: number,
  ) => {
    const previousSnapshot = tasks;
    const movingTask = tasks.find((t) => t.id === taskId);
    const statusChanged = movingTask && movingTask.status !== targetStatus;

    setTasks((prev) => applyOptimisticMove(prev, taskId, targetStatus, targetIndex));

    try {
      await moveTask(taskId, targetStatus, targetIndex);
      if (statusChanged) {
        pushToast('success', `Статус изменён на «${getStatusMeta(targetStatus).label}»`);
      }
    } catch (err) {
      setTasks(previousSnapshot);
      pushToast('error', err instanceof Error ? err.message : 'Не удалось переместить задачу.');
    }
  };

  const handleChangeStatusInDetail = async (taskId: string, targetStatus: TaskStatus) => {
    const countInTarget = tasks.filter((t) => t.status === targetStatus && t.id !== taskId).length;
    await handleMoveTask(taskId, targetStatus, countInTarget);
  };

  const handleDeleteTaskConfirm = async (task: TaskItem) => {
    try {
      await deleteTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      if (viewingTaskId === task.id) setViewingTaskId(null);
      pushToast('success', `Задача «${task.title}» удалена`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Не удалось удалить задачу.');
      throw err;
    }
  };

  const handleUploadAttachmentsInDetail = async (taskId: string, files: File[]) => {
    try {
      for (const file of files) {
        await uploadTaskAttachment(taskId, file);
      }
      const refreshed = await getTaskById(taskId);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
      pushToast(
        'success',
        files.length === 1
          ? `Файл «${files[0].name}» прикреплён`
          : `Прикреплено файлов: ${files.length}`,
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Ошибка загрузки вложения.');
    }
  };

  const handleDeleteAttachmentInDetail = async (taskId: string, attachment: TaskAttachment) => {
    try {
      await deleteTaskAttachment(taskId, attachment.id);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, attachments: t.attachments.filter((a) => a.id !== attachment.id) }
            : t,
        ),
      );
      pushToast('success', `Вложение «${attachment.fileName}» удалено`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Не удалось удалить вложение.');
    }
  };

  // --- Docs CRUD ---
  const handleCreateDocPage = async (payload: SaveDocPagePayload): Promise<DocPage> => {
    const created = await createDocPage(payload);
    setDocs((prev) => [...prev, created]);
    setApiOnline(true);
    pushToast('success', `Страница «${created.title}» опубликована`);
    return created;
  };

  const handleUpdateDocPage = async (id: string, payload: SaveDocPagePayload): Promise<DocPage> => {
    const updated = await updateDocPage(id, payload);
    setDocs((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    pushToast('success', `Страница «${updated.title}» обновлена`);
    return updated;
  };

  const handleDeleteDocConfirm = async (page: DocPage) => {
    try {
      await deleteDocPage(page.id);
      const refreshed = await getAllDocPages();
      setDocs(refreshed);
      pushToast('success', `Страница «${page.title}» удалена`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Не удалось удалить страницу.');
      throw err;
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      pushToast('error', 'Не удалось скопировать ID');
    }
  };

  const sectionMeta = {
    kanban: {
      crumb: 'Канбан-доска',
      title: 'Канбан-доска',
      subtitle: 'Перетаскивайте задачи между колонками и меняйте порядок приоритета.',
    },
    tasks: {
      crumb: 'Список задач',
      title: 'Список задач',
      subtitle: 'Все задачи проекта с фильтрацией по тегам, дедлайнам и статусам.',
    },
    docs: {
      crumb: 'Документация',
      title: 'Документация',
      subtitle: 'База знаний проекта в стиле Atlassian Confluence: дерево страниц, Markdown и панели.',
    },
    tags: {
      crumb: 'Теги задач',
      title: 'Теги задач',
      subtitle: 'Создавайте и управляйте уникальными тегами (Feature, Bug, B2C, C2C и др.).',
    },
    settings: {
      crumb: 'Настройки',
      title: 'Настройки приложения',
      subtitle: 'Раздельные конфигурации для фронтенда (config.json) и бэкенда (backend-settings.json) с применением на лету.',
    },
  }[section];

  if (activeApp === 'mockserver') {
    return (
      <>
        <MockServerApp
          activeApp={activeApp}
          onSelectApp={handleSelectApp}
          onOpenSettings={handleOpenSettingsFromOtherApp}
          onToast={pushToast}
        />
        <div className="jira-toasts" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`jira-toast jira-toast--${toast.kind}`}>
              {toast.kind === 'success' ? (
                <CheckCircle2 size={17} className="jira-toast__icon--success" />
              ) : (
                <AlertCircle size={17} className="jira-toast__icon--error" />
              )}
              <span>{toast.text}</span>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="jira-shell">
      {/* Top Jira Navigation */}
      <header className="jira-topbar">
        <div className="jira-topbar__left">
          <AppSwitcher activeApp={activeApp} onSelectApp={handleSelectApp} />

          <div className="jira-brand" onClick={() => setSection('kanban')}>
            <span className="jira-brand__logo" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M11.53 2L4.29 9.24a1 1 0 0 0 0 1.42l4.46 4.46 5.66-5.66L11.53 2Z"
                  fill="#2684FF"
                />
                <path
                  d="M19.71 10.18L15.25 5.72l-5.66 5.66 2.88 7.46 7.24-7.24a1 1 0 0 0 0-1.42Z"
                  fill="#0052CC"
                />
              </svg>
            </span>
            <span className="jira-brand__name">{settings.app.projectName}</span>
          </div>

          <nav className="jira-topnav" aria-label="Основная навигация">
            <button
              type="button"
              className={`jira-topnav__item ${section === 'kanban' ? 'jira-topnav__item--active' : ''}`}
              onClick={() => setSection('kanban')}
            >
              Канбан
            </button>
            <button
              type="button"
              className={`jira-topnav__item ${section === 'tasks' ? 'jira-topnav__item--active' : ''}`}
              onClick={() => setSection('tasks')}
            >
              Задачи
            </button>
            <button
              type="button"
              className={`jira-topnav__item ${section === 'docs' ? 'jira-topnav__item--active' : ''}`}
              onClick={() => setSection('docs')}
            >
              Документация
            </button>
            <button
              type="button"
              className={`jira-topnav__item ${section === 'tags' ? 'jira-topnav__item--active' : ''}`}
              onClick={() => setSection('tags')}
            >
              Теги задач
            </button>
            <button
              type="button"
              className={`jira-topnav__item ${section === 'settings' ? 'jira-topnav__item--active' : ''}`}
              onClick={() => setSection('settings')}
            >
              Настройки
            </button>
          </nav>

          <button
            type="button"
            className="jira-btn jira-btn--primary"
            onClick={() => openCreateTask('Todo')}
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>Создать задачу</span>
          </button>
        </div>

        <div className="jira-topbar__right">
          <div className="jira-search-box">
            <Search size={15} className="jira-search-box__icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                section === 'tags'
                  ? 'Поиск тегов...'
                  : section === 'docs'
                    ? 'Поиск по документации...'
                    : 'Поиск задач...'
              }
              aria-label="Поиск"
            />
            {searchQuery ? (
              <button
                type="button"
                className="jira-search-box__clear"
                onClick={() => setSearchQuery('')}
                aria-label="Очистить поиск"
              >
                <X size={13} />
              </button>
            ) : (
              <kbd className="jira-kbd">/</kbd>
            )}
          </div>

          <button
            type="button"
            className={`jira-status-pill ${
              apiOnline === true
                ? 'jira-status-pill--online'
                : apiOnline === false
                  ? 'jira-status-pill--offline'
                  : ''
            }`}
            onClick={() => void fetchAll()}
            title={`API: ${apiBaseUrl} (нажмите для обновления)`}
          >
            {apiOnline === false ? <WifiOff size={14} /> : <Wifi size={14} />}
            <span>
              {apiOnline === true
                ? 'API подключен'
                : apiOnline === false
                  ? 'API офлайн'
                  : 'Проверка...'}
            </span>
          </button>
        </div>
      </header>

      <div className="jira-layout">
        {/* Left Jira Sidebar */}
        <aside className="jira-sidebar">
          <div className="jira-project-card">
            <div className="jira-project-card__avatar">
              {settings.app.projectName.slice(0, 2).toUpperCase() || 'MC'}
            </div>
            <div className="jira-project-card__meta">
              <div className="jira-project-card__name">{settings.app.projectName}</div>
              <div className="jira-project-card__type">{settings.app.projectSubtitle}</div>
            </div>
          </div>

          <div className="jira-sidebar__group">
            <div className="jira-sidebar__heading">ПЛАНИРОВАНИЕ</div>
            <button
              type="button"
              className={`jira-nav-item ${section === 'kanban' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('kanban')}
            >
              <KanbanSquare size={17} />
              <span className="jira-nav-item__label">Канбан-доска</span>
              <span className="jira-nav-item__badge">{tasks.length}</span>
            </button>
            <button
              type="button"
              className={`jira-nav-item ${section === 'tasks' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('tasks')}
            >
              <CheckSquare size={17} />
              <span className="jira-nav-item__label">Список задач</span>
            </button>
            <button
              type="button"
              className={`jira-nav-item ${section === 'docs' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('docs')}
            >
              <BookOpen size={17} />
              <span className="jira-nav-item__label">Документация</span>
              <span className="jira-nav-item__badge">{docs.length}</span>
            </button>
            <button
              type="button"
              className={`jira-nav-item ${section === 'tags' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('tags')}
            >
              <Tag size={17} />
              <span className="jira-nav-item__label">Теги задач</span>
              <span className="jira-nav-item__badge">{tags.length}</span>
            </button>
          </div>

          <div className="jira-sidebar__group">
            <div className="jira-sidebar__heading">СИСТЕМА</div>
            <button
              type="button"
              className={`jira-nav-item ${section === 'settings' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('settings')}
            >
              <Settings size={17} />
              <span className="jira-nav-item__label">Настройки</span>
            </button>
          </div>

          <div className="jira-sidebar__footer">
            <div className="jira-sidebar__endpoint">
              <span className="jira-sidebar__endpoint-label">Backend API</span>
              <code>{apiBaseUrl}</code>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <main
          className={`jira-main ${
            section === 'kanban' || section === 'docs' || section === 'settings'
              ? 'jira-main--wide'
              : ''
          }`}
        >
          <div className="jira-breadcrumb">
            <span>Проекты</span>
            <ChevronRight size={14} />
            <span>{settings.app.projectName}</span>
            <ChevronRight size={14} />
            <span className="jira-breadcrumb__current">{sectionMeta.crumb}</span>
          </div>

          <div className="jira-page-header">
            <div>
              <h1 className="jira-page-title">{sectionMeta.title}</h1>
              <p className="jira-page-subtitle">{sectionMeta.subtitle}</p>
            </div>

            {section !== 'settings' && (
              <div className="jira-page-actions">
                <button
                  type="button"
                  className="jira-btn jira-btn--subtle"
                  onClick={() => void fetchAll()}
                  disabled={loading}
                >
                  <RefreshCw size={15} className={loading ? 'jira-spin' : ''} />
                  <span>Обновить</span>
                </button>
                {section === 'tags' ? (
                  <button
                    type="button"
                    className="jira-btn jira-btn--primary"
                    onClick={() => setIsCreateTagOpen(true)}
                  >
                    <Plus size={16} />
                    <span>Создать тег</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="jira-btn jira-btn--primary"
                    onClick={() => openCreateTask('Todo')}
                  >
                    <Plus size={16} />
                    <span>Создать задачу</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {loadError && (
            <div className="jira-alert-banner" role="alert">
              <AlertCircle size={18} />
              <div className="jira-alert-banner__content">
                <strong>Ошибка загрузки данных</strong>
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void fetchAll()}
              >
                Повторить
              </button>
            </div>
          )}

          {section === 'kanban' ? (
            <KanbanBoard
              tasks={tasks}
              tags={tags}
              loading={loading}
              searchQuery={searchQuery}
              onResetSearch={() => setSearchQuery('')}
              onCreateInColumn={(status) => openCreateTask(status)}
              onViewTask={(task) => setViewingTaskId(task.id)}
              onEditTask={openEditTask}
              onMoveTask={handleMoveTask}
            />
          ) : section === 'tasks' ? (
            <TasksView
              tasks={tasks}
              tags={tags}
              loading={loading}
              searchQuery={searchQuery}
              onResetSearch={() => setSearchQuery('')}
              onCreateClick={() => openCreateTask('Todo')}
              onViewTask={(task) => setViewingTaskId(task.id)}
              onEditTask={openEditTask}
              onDeleteTask={(task) => setTaskToDelete(task)}
            />
          ) : section === 'docs' ? (
            <DocsView
              pages={docs}
              loading={loading}
              searchQuery={searchQuery}
              onCreatePage={handleCreateDocPage}
              onUpdatePage={handleUpdateDocPage}
              onRequestDelete={(page, childCount) => setDocToDelete({ page, childCount })}
            />
          ) : section === 'settings' ? (
            <SettingsView
              onToast={pushToast}
              onSettingsApplied={() => void fetchAll()}
            />
          ) : (
            <>
              {/* Quick Inline Create Tag Bar */}
              <form className="jira-quick-create" onSubmit={handleQuickCreateTag}>
                <div className="jira-quick-create__row">
                  <input
                    type="text"
                    className={`jira-input jira-quick-create__input ${
                      quickTagError ? 'jira-input--error' : ''
                    }`}
                    value={quickTagName}
                    onChange={(e) => {
                      setQuickTagName(e.target.value);
                      if (quickTagError) setQuickTagError(null);
                    }}
                    placeholder="Быстро добавить тег — введите название (например, B2C, C2C) и нажмите Enter"
                    maxLength={100}
                    disabled={quickTagCreating}
                  />
                  <button
                    type="submit"
                    className="jira-btn jira-btn--primary"
                    disabled={quickTagCreating || !quickTagName.trim()}
                  >
                    <Plus size={16} />
                    <span>{quickTagCreating ? 'Добавление...' : 'Добавить'}</span>
                  </button>
                </div>
                {quickTagError && (
                  <div className="jira-inline-error" role="alert">
                    <AlertCircle size={15} />
                    <span>{quickTagError}</span>
                  </div>
                )}
              </form>

              <div className="jira-toolbar">
                <div className="jira-toolbar__count">
                  {searchQuery.trim()
                    ? `Найдено ${filteredTags.length} из ${tags.length}`
                    : `Всего тегов: ${tags.length}`}
                </div>

                <div className="jira-view-switch" role="group" aria-label="Режим отображения">
                  <button
                    type="button"
                    className={`jira-view-switch__btn ${
                      tagViewMode === 'table' ? 'jira-view-switch__btn--active' : ''
                    }`}
                    onClick={() => setTagViewMode('table')}
                  >
                    <List size={15} />
                    <span>Таблица</span>
                  </button>
                  <button
                    type="button"
                    className={`jira-view-switch__btn ${
                      tagViewMode === 'grid' ? 'jira-view-switch__btn--active' : ''
                    }`}
                    onClick={() => setTagViewMode('grid')}
                  >
                    <LayoutGrid size={15} />
                    <span>Карточки</span>
                  </button>
                </div>
              </div>

              {loading && tags.length === 0 ? (
                <div className="jira-card jira-empty-state">
                  <RefreshCw size={22} className="jira-spin" />
                  <p>Загрузка тегов...</p>
                </div>
              ) : filteredTags.length === 0 ? (
                <div className="jira-card jira-empty-state">
                  <Tag size={28} className="jira-empty-state__icon" />
                  <h3>{searchQuery.trim() ? 'Ничего не найдено' : 'Тегов пока нет'}</h3>
                  <p>
                    {searchQuery.trim()
                      ? `По запросу «${searchQuery}» теги не найдены.`
                      : 'Создайте первый тег, чтобы помечать задачи в проекте.'}
                  </p>
                  {searchQuery.trim() ? (
                    <button
                      type="button"
                      className="jira-btn jira-btn--subtle"
                      onClick={() => setSearchQuery('')}
                    >
                      Сбросить поиск
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="jira-btn jira-btn--primary"
                      onClick={() => setIsCreateTagOpen(true)}
                    >
                      <Plus size={16} />
                      <span>Создать тег</span>
                    </button>
                  )}
                </div>
              ) : tagViewMode === 'table' ? (
                <div className="jira-card jira-table-wrap">
                  <table className="jira-table">
                    <thead>
                      <tr>
                        <th style={{ width: '42%' }}>Тег</th>
                        <th style={{ width: '38%' }}>Идентификатор</th>
                        <th style={{ width: '20%', textAlign: 'right' }}>Действия</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedTags.map((tag) => {
                        const isEditing = editingTagId === tag.id;
                        return (
                          <tr key={tag.id} className={isEditing ? 'jira-row--editing' : ''}>
                            <td>
                              {isEditing ? (
                                <div className="jira-inline-edit">
                                  <div className="jira-inline-edit__controls">
                                    <input
                                      ref={editTagInputRef}
                                      type="text"
                                      className={`jira-input jira-input--sm ${
                                        editingTagError ? 'jira-input--error' : ''
                                      }`}
                                      value={editingTagName}
                                      onChange={(e) => {
                                        setEditingTagName(e.target.value);
                                        if (editingTagError) setEditingTagError(null);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          void saveTagEdit(tag);
                                        } else if (e.key === 'Escape') {
                                          cancelEditingTag();
                                        }
                                      }}
                                      maxLength={100}
                                      disabled={savingTagEdit}
                                    />
                                    <button
                                      type="button"
                                      className="jira-icon-btn jira-icon-btn--primary"
                                      onClick={() => void saveTagEdit(tag)}
                                      disabled={savingTagEdit}
                                      title="Сохранить (Enter)"
                                    >
                                      <Check size={16} />
                                    </button>
                                    <button
                                      type="button"
                                      className="jira-icon-btn"
                                      onClick={cancelEditingTag}
                                      disabled={savingTagEdit}
                                      title="Отмена (Esc)"
                                    >
                                      <X size={16} />
                                    </button>
                                  </div>
                                  {editingTagError && (
                                    <div className="jira-inline-error" role="alert">
                                      <AlertCircle size={14} />
                                      <span>{editingTagError}</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <TagBadge name={tag.name} />
                              )}
                            </td>

                            <td>
                              <div className="jira-id-cell">
                                <code className="jira-id-code">{tag.id}</code>
                                <button
                                  type="button"
                                  className="jira-icon-btn jira-icon-btn--xs"
                                  onClick={() => void handleCopyId(tag.id)}
                                  title="Скопировать ID"
                                >
                                  {copiedId === tag.id ? (
                                    <Check size={13} className="jira-success-icon" />
                                  ) : (
                                    <Copy size={13} />
                                  )}
                                </button>
                              </div>
                            </td>

                            <td className="jira-actions-cell">
                              {!isEditing && (
                                <>
                                  <button
                                    type="button"
                                    className="jira-icon-btn"
                                    onClick={() => startEditingTag(tag)}
                                    title="Переименовать"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    className="jira-icon-btn jira-icon-btn--danger"
                                    onClick={() => setTagToDelete(tag)}
                                    title="Удалить"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="jira-tag-grid">
                  {paginatedTags.map((tag) => {
                    const isEditing = editingTagId === tag.id;
                    return (
                      <div key={tag.id} className="jira-tag-card">
                        <div className="jira-tag-card__top">
                          {isEditing ? (
                            <div className="jira-inline-edit">
                              <div className="jira-inline-edit__controls">
                                <input
                                  ref={editTagInputRef}
                                  type="text"
                                  className={`jira-input jira-input--sm ${
                                    editingTagError ? 'jira-input--error' : ''
                                  }`}
                                  value={editingTagName}
                                  onChange={(e) => {
                                    setEditingTagName(e.target.value);
                                    if (editingTagError) setEditingTagError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void saveTagEdit(tag);
                                    } else if (e.key === 'Escape') {
                                      cancelEditingTag();
                                    }
                                  }}
                                  maxLength={100}
                                  disabled={savingTagEdit}
                                />
                                <button
                                  type="button"
                                  className="jira-icon-btn jira-icon-btn--primary"
                                  onClick={() => void saveTagEdit(tag)}
                                  disabled={savingTagEdit}
                                >
                                  <Check size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="jira-icon-btn"
                                  onClick={cancelEditingTag}
                                  disabled={savingTagEdit}
                                >
                                  <X size={15} />
                                </button>
                              </div>
                              {editingTagError && (
                                <div className="jira-inline-error" role="alert">
                                  <AlertCircle size={14} />
                                  <span>{editingTagError}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <>
                              <TagBadge name={tag.name} />
                              <div className="jira-tag-card__actions">
                                <button
                                  type="button"
                                  className="jira-icon-btn"
                                  onClick={() => startEditingTag(tag)}
                                  title="Переименовать"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="jira-icon-btn jira-icon-btn--danger"
                                  onClick={() => setTagToDelete(tag)}
                                  title="Удалить"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                        <div className="jira-tag-card__footer">
                          <code className="jira-id-code">{tag.id}</code>
                          <button
                            type="button"
                            className="jira-icon-btn jira-icon-btn--xs"
                            onClick={() => void handleCopyId(tag.id)}
                            title="Скопировать ID"
                          >
                            {copiedId === tag.id ? (
                              <Check size={13} className="jira-success-icon" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!loading && filteredTags.length > 0 && (
                <PaginationBar
                  page={tagsPage}
                  pageSize={tagsPageSize}
                  totalCount={filteredTags.length}
                  onPageChange={setTagsPage}
                  onPageSizeChange={setTagsPageSize}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Task Modals */}
      <TaskFormModal
        isOpen={isTaskFormOpen}
        editingTask={editingTask}
        defaultStatus={createDefaultStatus}
        availableTags={tags}
        onClose={() => {
          setIsTaskFormOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTask}
        onQuickCreateTag={handleCreateTag}
      />

      <TaskDetailModal
        task={viewingTask}
        onClose={() => setViewingTaskId(null)}
        onEdit={openEditTask}
        onDelete={(task) => setTaskToDelete(task)}
        onChangeStatus={handleChangeStatusInDetail}
        onUploadFiles={handleUploadAttachmentsInDetail}
        onDeleteAttachment={handleDeleteAttachmentInDetail}
      />

      <DeleteTaskModal
        task={taskToDelete}
        onClose={() => setTaskToDelete(null)}
        onConfirm={handleDeleteTaskConfirm}
      />

      {/* Tag Modals */}
      <CreateTagModal
        isOpen={isCreateTagOpen}
        onClose={() => setIsCreateTagOpen(false)}
        onSubmit={async (name) => {
          await handleCreateTag(name);
        }}
        existingNames={tags.map((t) => t.name)}
      />

      <DeleteTagModal
        tag={tagToDelete}
        onClose={() => setTagToDelete(null)}
        onConfirm={handleDeleteTagConfirm}
      />

      <DeleteDocModal
        page={docToDelete?.page ?? null}
        childCount={docToDelete?.childCount ?? 0}
        onClose={() => setDocToDelete(null)}
        onConfirm={handleDeleteDocConfirm}
      />

      {/* Jira-style Bottom-Left Flag Toasts */}
      <div className="jira-toasts" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`jira-toast jira-toast--${toast.kind}`}>
            {toast.kind === 'success' ? (
              <CheckCircle2 size={17} className="jira-toast__icon--success" />
            ) : (
              <AlertCircle size={17} className="jira-toast__icon--error" />
            )}
            <span>{toast.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
