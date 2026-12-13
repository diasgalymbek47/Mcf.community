export type TaskStatus = 'Todo' | 'InProgress' | 'InReview' | 'Done';

export interface KanbanColumnMeta {
  status: TaskStatus;
  label: string;
  shortLabel: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export const KANBAN_COLUMNS: KanbanColumnMeta[] = [
  {
    status: 'Todo',
    label: 'К выполнению',
    shortLabel: 'К ВЫПОЛНЕНИЮ',
    accent: '#626F86',
    badgeBg: '#F1F2F4',
    badgeText: '#44546F',
    badgeBorder: '#DFE1E6',
  },
  {
    status: 'InProgress',
    label: 'В работе',
    shortLabel: 'В РАБОТЕ',
    accent: '#0C66E4',
    badgeBg: '#E9F2FF',
    badgeText: '#0055CC',
    badgeBorder: '#CCE0FF',
  },
  {
    status: 'InReview',
    label: 'На проверке',
    shortLabel: 'НА ПРОВЕРКЕ',
    accent: '#6E5DC6',
    badgeBg: '#F3F0FF',
    badgeText: '#5E4DB2',
    badgeBorder: '#DFD8FD',
  },
  {
    status: 'Done',
    label: 'Готово',
    shortLabel: 'ГОТОВО',
    accent: '#22A06B',
    badgeBg: '#DCFFF1',
    badgeText: '#216E4E',
    badgeBorder: '#BAF3DB',
  },
];

export function getStatusMeta(status: string): KanbanColumnMeta {
  return KANBAN_COLUMNS.find((c) => c.status === status) ?? KANBAN_COLUMNS[0];
}
