import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Eye,
  LayoutGrid,
  List,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { TaskTag } from '../api/taskTagsApi';
import { getAttachmentFullUrl, type TaskItem } from '../api/tasksApi';
import {
  formatDeadline,
  formatTaskKey,
  getDeadlineStatus,
  isImageAttachment,
} from '../utils/formatters';
import { getStatusMeta, KANBAN_COLUMNS, type TaskStatus } from '../utils/taskStatuses';
import { PaginationBar } from './PaginationBar';
import { TagBadge } from './TagBadge';

interface TasksViewProps {
  tasks: TaskItem[];
  tags: TaskTag[];
  loading: boolean;
  searchQuery: string;
  onResetSearch: () => void;
  onCreateClick: () => void;
  onViewTask: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onDeleteTask: (task: TaskItem) => void;
}

type DeadlineFilter = 'all' | 'with-deadline' | 'overdue';
type TaskViewMode = 'list' | 'cards';

export function TasksView({
  tasks,
  tags,
  loading,
  searchQuery,
  onResetSearch,
  onCreateClick,
  onViewTask,
  onEditTask,
  onDeleteTask,
}: TasksViewProps) {
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<TaskStatus | 'all'>('all');
  const [onlyWithAttachments, setOnlyWithAttachments] = useState(false);
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('all');
  const [viewMode, setViewMode] = useState<TaskViewMode>('list');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return tasks.filter((task) => {
      if (selectedStatus !== 'all' && task.status !== selectedStatus) {
        return false;
      }

      if (selectedTagId && !task.tags.some((t) => t.id === selectedTagId)) {
        return false;
      }

      if (onlyWithAttachments && task.attachments.length === 0) {
        return false;
      }

      if (deadlineFilter === 'with-deadline' && !task.deadline) {
        return false;
      }

      if (deadlineFilter === 'overdue' && getDeadlineStatus(task.deadline) !== 'overdue') {
        return false;
      }

      if (q) {
        const inTitle = task.title.toLowerCase().includes(q);
        const inDesc = task.description?.toLowerCase().includes(q) ?? false;
        const inTags = task.tags.some((t) => t.name.toLowerCase().includes(q));
        const inKey = formatTaskKey(task.id).toLowerCase().includes(q);
        if (!inTitle && !inDesc && !inTags && !inKey) return false;
      }

      return true;
    });
  }, [tasks, selectedStatus, selectedTagId, onlyWithAttachments, deadlineFilter, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [selectedStatus, selectedTagId, onlyWithAttachments, deadlineFilter, searchQuery]);

  const paginatedTasks = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredTasks.slice(start, start + pageSize);
  }, [filteredTasks, page, pageSize]);

  const hasActiveFilters =
    selectedStatus !== 'all' ||
    selectedTagId !== null ||
    onlyWithAttachments ||
    deadlineFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <div className="jira-tasks-view">
      {/* Filters Bar */}
      <div className="jira-filters-bar">
        <div className="jira-board-filters">
          <span className="jira-board-filters__label">Тэги:</span>
          <button
            type="button"
            className={`jira-filter-pill ${selectedTagId === null ? 'jira-filter-pill--active' : ''}`}
            onClick={() => setSelectedTagId(null)}
          >
            Все
          </button>
          {tags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className={`jira-filter-pill ${selectedTagId === tag.id ? 'jira-filter-pill--active' : ''}`}
              onClick={() => setSelectedTagId(selectedTagId === tag.id ? null : tag.id)}
            >
              <TagBadge name={tag.name} size="sm" />
            </button>
          ))}
        </div>

        <div className="jira-toolbar">
          <div className="jira-toolbar__left">
            <select
              className="jira-input jira-select"
              style={{ width: 'auto', minWidth: 140 }}
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as TaskStatus | 'all')}
              aria-label="Фильтр по статусу"
            >
              <option value="all">Все статусы</option>
              {KANBAN_COLUMNS.map((col) => (
                <option key={col.status} value={col.status}>
                  {col.label}
                </option>
              ))}
            </select>

            <div className="jira-deadline-filters">
              <button
                type="button"
                className={`jira-filter-pill ${deadlineFilter === 'all' ? 'jira-filter-pill--active' : ''}`}
                onClick={() => setDeadlineFilter('all')}
              >
                Любой срок
              </button>
              <button
                type="button"
                className={`jira-filter-pill ${
                  deadlineFilter === 'with-deadline' ? 'jira-filter-pill--active' : ''
                }`}
                onClick={() => setDeadlineFilter('with-deadline')}
              >
                С дедлайном
              </button>
              <button
                type="button"
                className={`jira-filter-pill ${
                  deadlineFilter === 'overdue' ? 'jira-filter-pill--active' : ''
                }`}
                onClick={() => setDeadlineFilter('overdue')}
              >
                Просроченные
              </button>
              <button
                type="button"
                className={`jira-filter-pill ${
                  onlyWithAttachments ? 'jira-filter-pill--active' : ''
                }`}
                onClick={() => setOnlyWithAttachments((v) => !v)}
              >
                <Paperclip size={13} />
                <span>С файлами</span>
              </button>
            </div>
            <span className="jira-toolbar__count">
              {hasActiveFilters
                ? `Показано ${filteredTasks.length} из ${tasks.length}`
                : `Всего задач: ${tasks.length}`}
            </span>
          </div>

          <div className="jira-view-switch" role="group" aria-label="Режим отображения">
            <button
              type="button"
              className={`jira-view-switch__btn ${
                viewMode === 'list' ? 'jira-view-switch__btn--active' : ''
              }`}
              onClick={() => setViewMode('list')}
            >
              <List size={15} />
              <span>Список</span>
            </button>
            <button
              type="button"
              className={`jira-view-switch__btn ${
                viewMode === 'cards' ? 'jira-view-switch__btn--active' : ''
              }`}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGrid size={15} />
              <span>Карточки</span>
            </button>
          </div>
        </div>
      </div>

      {/* Task List / Cards */}
      {loading && tasks.length === 0 ? (
        <div className="jira-card jira-empty-state">
          <RefreshCw size={22} className="jira-spin" />
          <p>Загрузка задач...</p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="jira-card jira-empty-state">
          <h3>{hasActiveFilters ? 'Задачи не найдены' : 'Задач пока нет'}</h3>
          <p>
            {hasActiveFilters
              ? 'Попробуйте изменить фильтры или поисковый запрос.'
              : 'Создайте первую задачу с описанием, тегами, дедлайном и вложениями.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="jira-btn jira-btn--subtle"
              onClick={() => {
                setSelectedStatus('all');
                setSelectedTagId(null);
                setOnlyWithAttachments(false);
                setDeadlineFilter('all');
                onResetSearch();
              }}
            >
              Сбросить фильтры
            </button>
          ) : (
            <button type="button" className="jira-btn jira-btn--primary" onClick={onCreateClick}>
              <Plus size={16} />
              <span>Создать задачу</span>
            </button>
          )}
        </div>
      ) : viewMode === 'list' ? (
        <div className="jira-card jira-table-wrap">
          <table className="jira-table jira-table--tasks">
            <thead>
              <tr>
                <th style={{ width: '10%' }}>Ключ</th>
                <th style={{ width: '31%' }}>Задача</th>
                <th style={{ width: '13%' }}>Статус</th>
                <th style={{ width: '18%' }}>Тэги</th>
                <th style={{ width: '14%' }}>Дедлайн</th>
                <th style={{ width: '6%' }}>Файлы</th>
                <th style={{ width: '8%', textAlign: 'right' }}>Действия</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTasks.map((task) => {
                const deadlineStatus = getDeadlineStatus(task.deadline);
                const statusMeta = getStatusMeta(task.status);
                const previewImages = task.attachments
                  .filter((a) => isImageAttachment(a.contentType, a.fileName))
                  .slice(0, 3);

                return (
                  <tr
                    key={task.id}
                    className="jira-task-row"
                    onClick={() => onViewTask(task)}
                  >
                    <td>
                      <span className="jira-issue-key-badge">{formatTaskKey(task.id)}</span>
                    </td>

                    <td>
                      <div className="jira-task-cell">
                        <span className="jira-task-cell__title">{task.title}</span>
                        {task.description && (
                          <span className="jira-task-cell__desc">{task.description}</span>
                        )}
                        {previewImages.length > 0 && (
                          <div className="jira-mini-thumbs">
                            {previewImages.map((img) => (
                              <img
                                key={img.id}
                                src={getAttachmentFullUrl(img.url)}
                                alt={img.fileName}
                                className="jira-mini-thumb"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </td>

                    <td>
                      <span
                        className="jira-status-badge"
                        style={{
                          backgroundColor: statusMeta.badgeBg,
                          color: statusMeta.badgeText,
                          borderColor: statusMeta.badgeBorder,
                        }}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    <td>
                      <div className="jira-cell-tags">
                        {task.tags.length > 0 ? (
                          task.tags.map((tag) => <TagBadge key={tag.id} name={tag.name} size="sm" />)
                        ) : (
                          <span className="jira-muted-text">—</span>
                        )}
                      </div>
                    </td>

                    <td>
                      {task.deadline ? (
                        <span
                          className={`jira-deadline-pill jira-deadline-pill--${deadlineStatus ?? 'normal'}`}
                        >
                          <Calendar size={12} />
                          <span>{formatDeadline(task.deadline)}</span>
                        </span>
                      ) : (
                        <span className="jira-muted-text">—</span>
                      )}
                    </td>

                    <td>
                      {task.attachments.length > 0 ? (
                        <span className="jira-attach-count">
                          <Paperclip size={13} />
                          <span>{task.attachments.length}</span>
                        </span>
                      ) : (
                        <span className="jira-muted-text">0</span>
                      )}
                    </td>

                    <td
                      className="jira-actions-cell"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="jira-icon-btn"
                        onClick={() => onViewTask(task)}
                        title="Открыть"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        type="button"
                        className="jira-icon-btn"
                        onClick={() => onEditTask(task)}
                        title="Редактировать"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="jira-icon-btn jira-icon-btn--danger"
                        onClick={() => onDeleteTask(task)}
                        title="Удалить"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="jira-tasks-grid">
          {paginatedTasks.map((task) => {
            const deadlineStatus = getDeadlineStatus(task.deadline);
            const statusMeta = getStatusMeta(task.status);
            const coverImage = task.attachments.find((a) =>
              isImageAttachment(a.contentType, a.fileName),
            );

            return (
              <article
                key={task.id}
                className="jira-task-card"
                onClick={() => onViewTask(task)}
              >
                {coverImage && (
                  <div className="jira-task-card__cover">
                    <img src={getAttachmentFullUrl(coverImage.url)} alt={coverImage.fileName} />
                  </div>
                )}

                <div className="jira-task-card__body">
                  <div className="jira-task-card__top">
                    <div className="jira-kcard__meta">
                      <span className="jira-issue-key-badge">{formatTaskKey(task.id)}</span>
                      <span
                        className="jira-status-badge"
                        style={{
                          backgroundColor: statusMeta.badgeBg,
                          color: statusMeta.badgeText,
                          borderColor: statusMeta.badgeBorder,
                        }}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                    <div
                      className="jira-tag-card__actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="jira-icon-btn"
                        onClick={() => onEditTask(task)}
                        title="Редактировать"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="jira-icon-btn jira-icon-btn--danger"
                        onClick={() => onDeleteTask(task)}
                        title="Удалить"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <h3 className="jira-task-card__title">{task.title}</h3>
                  {task.description && (
                    <p className="jira-task-card__desc">{task.description}</p>
                  )}

                  {task.tags.length > 0 && (
                    <div className="jira-cell-tags">
                      {task.tags.map((tag) => (
                        <TagBadge key={tag.id} name={tag.name} size="sm" />
                      ))}
                    </div>
                  )}

                  <div className="jira-task-card__footer">
                    {task.deadline ? (
                      <span
                        className={`jira-deadline-pill jira-deadline-pill--${deadlineStatus ?? 'normal'}`}
                      >
                        <Calendar size={12} />
                        <span>{formatDeadline(task.deadline)}</span>
                      </span>
                    ) : (
                      <span className="jira-muted-text">Без дедлайна</span>
                    )}

                    {task.attachments.length > 0 && (
                      <span className="jira-attach-count">
                        <Paperclip size={13} />
                        <span>{task.attachments.length}</span>
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && filteredTasks.length > 0 && (
        <PaginationBar
          page={page}
          pageSize={pageSize}
          totalCount={filteredTasks.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      )}
    </div>
  );
}
