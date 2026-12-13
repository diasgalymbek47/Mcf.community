import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { TaskTag } from '../api/taskTagsApi';
import { getAttachmentFullUrl, type TaskItem } from '../api/tasksApi';
import {
  formatDeadline,
  formatTaskKey,
  getDeadlineStatus,
  isImageAttachment,
} from '../utils/formatters';
import { KANBAN_COLUMNS, type TaskStatus } from '../utils/taskStatuses';
import { TagBadge } from './TagBadge';

interface KanbanBoardProps {
  tasks: TaskItem[];
  tags: TaskTag[];
  loading: boolean;
  searchQuery: string;
  onResetSearch: () => void;
  onCreateInColumn: (status: TaskStatus) => void;
  onViewTask: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onMoveTask: (taskId: string, targetStatus: TaskStatus, targetIndex: number) => Promise<void>;
}

type DeadlineFilter = 'all' | 'with-deadline' | 'overdue';

export function KanbanBoard({
  tasks,
  tags,
  loading,
  searchQuery,
  onResetSearch,
  onCreateInColumn,
  onViewTask,
  onEditTask,
  onMoveTask,
}: KanbanBoardProps) {
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('all');

  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<TaskStatus | null>(null);
  const [dropBeforeTaskId, setDropBeforeTaskId] = useState<string | null>(null);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return tasks.filter((task) => {
      if (selectedTagId && !task.tags.some((t) => t.id === selectedTagId)) {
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
  }, [tasks, selectedTagId, deadlineFilter, searchQuery]);

  const tasksByColumn = useMemo(() => {
    const grouped: Record<TaskStatus, TaskItem[]> = {
      Todo: [],
      InProgress: [],
      InReview: [],
      Done: [],
    };

    for (const task of filteredTasks) {
      const col = grouped[task.status] ?? grouped.Todo;
      col.push(task);
    }

    for (const key of Object.keys(grouped) as TaskStatus[]) {
      grouped[key].sort((a, b) => a.sortOrder - b.sortOrder);
    }

    return grouped;
  }, [filteredTasks]);

  const clearDragState = () => {
    setDraggingTaskId(null);
    setDropColumn(null);
    setDropBeforeTaskId(null);
  };

  const handleDropOnColumn = async (targetStatus: TaskStatus, beforeTaskId: string | null) => {
    const draggedId = draggingTaskId;
    clearDragState();
    if (!draggedId) return;

    const allInTarget = tasks
      .filter((t) => t.status === targetStatus && t.id !== draggedId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    let targetIndex = allInTarget.length;
    if (beforeTaskId) {
      const idx = allInTarget.findIndex((t) => t.id === beforeTaskId);
      if (idx !== -1) {
        targetIndex = idx;
      }
    }

    const draggedTask = tasks.find((t) => t.id === draggedId);
    if (!draggedTask) return;

    if (draggedTask.status === targetStatus && draggedTask.sortOrder === targetIndex) {
      return;
    }

    await onMoveTask(draggedId, targetStatus, targetIndex);
  };

  const handleStepStatus = async (task: TaskItem, delta: -1 | 1) => {
    const currentIdx = KANBAN_COLUMNS.findIndex((c) => c.status === task.status);
    const nextIdx = currentIdx + delta;
    if (nextIdx < 0 || nextIdx >= KANBAN_COLUMNS.length) return;

    const nextStatus = KANBAN_COLUMNS[nextIdx].status;
    const countInTarget = tasks.filter((t) => t.status === nextStatus).length;
    await onMoveTask(task.id, nextStatus, countInTarget);
  };

  const hasFilters =
    selectedTagId !== null || deadlineFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="jira-kanban-wrap">
      {/* Filter Bar */}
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
            </div>

            {hasFilters && (
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => {
                  setSelectedTagId(null);
                  setDeadlineFilter('all');
                  onResetSearch();
                }}
              >
                Сбросить фильтры
              </button>
            )}
          </div>

          <span className="jira-toolbar__count">
            {hasFilters
              ? `На доске ${filteredTasks.length} из ${tasks.length}`
              : `Всего на доске: ${tasks.length}`}
          </span>
        </div>
      </div>

      {/* Kanban Columns */}
      {loading && tasks.length === 0 ? (
        <div className="jira-card jira-empty-state">
          <RefreshCw size={22} className="jira-spin" />
          <p>Загрузка доски...</p>
        </div>
      ) : (
        <div className="jira-kanban-board">
          {KANBAN_COLUMNS.map((col, colIndex) => {
            const colTasks = tasksByColumn[col.status];
            const isOverColumn = dropColumn === col.status;

            return (
              <section
                key={col.status}
                className={`jira-kanban-col ${isOverColumn ? 'jira-kanban-col--drop' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dropColumn !== col.status) {
                    setDropColumn(col.status);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDropColumn((prev) => (prev === col.status ? null : prev));
                    setDropBeforeTaskId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleDropOnColumn(col.status, dropBeforeTaskId);
                }}
              >
                <div
                  className="jira-kanban-col__accent"
                  style={{ backgroundColor: col.accent }}
                />

                <header className="jira-kanban-col__header">
                  <div className="jira-kanban-col__title-wrap">
                    <span className="jira-kanban-col__title">{col.shortLabel}</span>
                    <span className="jira-kanban-col__count">{colTasks.length}</span>
                  </div>
                  <button
                    type="button"
                    className="jira-icon-btn jira-icon-btn--xs"
                    onClick={() => onCreateInColumn(col.status)}
                    title={`Создать задачу в «${col.label}»`}
                  >
                    <Plus size={15} />
                  </button>
                </header>

                <div className="jira-kanban-col__cards">
                  {colTasks.length === 0 ? (
                    <div className="jira-kanban-col__empty">
                      Перетащите задачу сюда или создайте новую
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const deadlineStatus = getDeadlineStatus(task.deadline);
                      const coverImg = task.attachments.find((a) =>
                        isImageAttachment(a.contentType, a.fileName),
                      );
                      const isDragging = draggingTaskId === task.id;
                      const isDropTargetBefore =
                        dropColumn === col.status &&
                        dropBeforeTaskId === task.id &&
                        draggingTaskId !== task.id;

                      return (
                        <article
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingTaskId(task.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', task.id);
                          }}
                          onDragEnd={clearDragState}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dropColumn !== col.status) setDropColumn(col.status);
                            if (dropBeforeTaskId !== task.id) setDropBeforeTaskId(task.id);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            void handleDropOnColumn(col.status, task.id);
                          }}
                          onClick={() => onViewTask(task)}
                          className={`jira-kcard ${isDragging ? 'jira-kcard--dragging' : ''} ${
                            isDropTargetBefore ? 'jira-kcard--drop-before' : ''
                          }`}
                        >
                          {coverImg && (
                            <div className="jira-kcard__cover">
                              <img
                                src={getAttachmentFullUrl(coverImg.url)}
                                alt={coverImg.fileName}
                                draggable={false}
                              />
                            </div>
                          )}

                          <div className="jira-kcard__body">
                            <div className="jira-kcard__top">
                              <span className="jira-kcard__title">{task.title}</span>
                              <span className="jira-kcard__grip" aria-hidden="true">
                                <GripVertical size={14} />
                              </span>
                            </div>

                            {task.tags.length > 0 && (
                              <div className="jira-cell-tags">
                                {task.tags.map((tag) => (
                                  <TagBadge key={tag.id} name={tag.name} size="sm" />
                                ))}
                              </div>
                            )}

                            {task.deadline && (
                              <div>
                                <span
                                  className={`jira-deadline-pill jira-deadline-pill--${
                                    deadlineStatus ?? 'normal'
                                  }`}
                                >
                                  <Calendar size={11} />
                                  <span>{formatDeadline(task.deadline)}</span>
                                </span>
                              </div>
                            )}

                            <div className="jira-kcard__footer">
                              <div className="jira-kcard__meta">
                                <span className="jira-issue-key">{formatTaskKey(task.id)}</span>
                                {task.attachments.length > 0 && (
                                  <span className="jira-kcard__attach">
                                    <Paperclip size={12} />
                                    <span>{task.attachments.length}</span>
                                  </span>
                                )}
                              </div>

                              <div
                                className="jira-kcard__quick-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {colIndex > 0 && (
                                  <button
                                    type="button"
                                    className="jira-icon-btn jira-icon-btn--xs"
                                    onClick={() => void handleStepStatus(task, -1)}
                                    title={`В «${KANBAN_COLUMNS[colIndex - 1].label}»`}
                                  >
                                    <ChevronLeft size={14} />
                                  </button>
                                )}
                                {colIndex < KANBAN_COLUMNS.length - 1 && (
                                  <button
                                    type="button"
                                    className="jira-icon-btn jira-icon-btn--xs"
                                    onClick={() => void handleStepStatus(task, 1)}
                                    title={`В «${KANBAN_COLUMNS[colIndex + 1].label}»`}
                                  >
                                    <ChevronRight size={14} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="jira-icon-btn jira-icon-btn--xs"
                                  onClick={() => onEditTask(task)}
                                  title="Редактировать"
                                >
                                  <Pencil size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  className="jira-kanban-col__add-btn"
                  onClick={() => onCreateInColumn(col.status)}
                >
                  <Plus size={15} />
                  <span>Создать задачу</span>
                </button>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
