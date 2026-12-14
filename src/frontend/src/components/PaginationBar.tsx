import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  page: number;
  pageSize: number;
  totalCount: number;
  pageSizeOptions?: number[];
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

export function PaginationBar({
  page,
  pageSize,
  totalCount,
  pageSizeOptions = [10, 20, 50, 100],
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(totalCount, safePage * pageSize);

  return (
    <div className="jira-pagination">
      <div className="jira-pagination__info">
        Показано <strong>{from}–{to}</strong> из <strong>{totalCount}</strong>
      </div>

      <div className="jira-pagination__controls">
        <label className="jira-pagination__size">
          <span>На странице:</span>
          <select
            className="jira-input jira-select jira-pagination__select"
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <div className="jira-pagination__pages">
          <button
            type="button"
            className="jira-btn jira-btn--subtle"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Предыдущая страница"
          >
            <ChevronLeft size={15} />
            <span>Назад</span>
          </button>

          <span className="jira-pagination__indicator">
            Стр. {safePage} / {totalPages}
          </span>

          <button
            type="button"
            className="jira-btn jira-btn--subtle"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Следующая страница"
          >
            <span>Вперёд</span>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
