import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Layers,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  Sparkles,
  Trash2,
  Webhook,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  clearMockServerLogs,
  deleteExpectationById,
  findLinkedCallbacks,
  generateUuid,
  getActiveExpectations,
  getExpectationKind,
  getExpectationSummary,
  getMockServerStatus,
  getRecordedLogs,
  saveExpectation,
  sendMockTestRequest,
  type MockActionKind,
  type MockServerExpectation,
  type MockServerStatus,
  type RecordedLogEntry,
  type TestRequestResult,
} from '../../api/mockServerApi';
import { AppSwitcher, type ActiveApp } from '../AppSwitcher';
import { PaginationBar } from '../PaginationBar';
import { useRuntimeSettings } from '../../settings/runtimeSettings';
import { ExpectationModal } from './ExpectationModal';

type MockSection = 'expectations' | 'logs' | 'tester';

interface MockServerAppProps {
  activeApp: ActiveApp;
  onSelectApp: (app: ActiveApp) => void;
  onOpenSettings: () => void;
  onToast: (kind: 'success' | 'error', text: string) => void;
}

function formatJsonPretty(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value, null, 2);
}

function getMethodBadgeClass(method?: string): string {
  switch ((method ?? 'ANY').toUpperCase()) {
    case 'GET':
      return 'ms-method--get';
    case 'POST':
      return 'ms-method--post';
    case 'PUT':
      return 'ms-method--put';
    case 'PATCH':
      return 'ms-method--patch';
    case 'DELETE':
      return 'ms-method--delete';
    default:
      return 'ms-method--any';
  }
}

export function MockServerApp({
  activeApp,
  onSelectApp,
  onOpenSettings,
  onToast,
}: MockServerAppProps) {
  const { settings } = useRuntimeSettings();
  const mockServerUrl = settings.endpoints.mockServerUrl;

  const [section, setSection] = useState<MockSection>('expectations');
  const [status, setStatus] = useState<MockServerStatus | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expectations, setExpectations] = useState<MockServerExpectation[]>([]);
  const [logs, setLogs] = useState<RecordedLogEntry[]>([]);
  const [expandedLogIdx, setExpandedLogIdx] = useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | MockActionKind>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedCallbacksKey, setExpandedCallbacksKey] = useState<string | null>(null);

  // Expectation Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<MockServerExpectation | null>(null);
  const [modalPrefill, setModalPrefill] = useState<{
    method?: string;
    path?: string;
    kind?: MockActionKind;
  } | null>(null);

  // Built-in HTTP Tester state
  const [testMethod, setTestMethod] = useState('GET');
  const [testPath, setTestPath] = useState('/api/mock-demo');
  const [testHeaders, setTestHeaders] = useState<{ id: string; key: string; value: string }[]>([
    { id: 'h1', key: 'Accept', value: 'application/json' },
  ]);
  const [testBody, setTestBody] = useState('');
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<TestRequestResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [st, active, recorded] = await Promise.all([
        getMockServerStatus(),
        getActiveExpectations(),
        getRecordedLogs(),
      ]);
      setStatus(st);
      setExpectations(active);
      setLogs(recorded);
      setOnline(true);
    } catch (err) {
      setOnline(false);
      setError(
        err instanceof Error
          ? err.message
          : `MockServer недоступен (${mockServerUrl}). Запустите docker-compose.mockserver.yml.`,
      );
    } finally {
      setLoading(false);
    }
  }, [mockServerUrl]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const filteredExpectations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expectations.filter((exp) => {
      if (kindFilter !== 'all' && getExpectationKind(exp) !== kindFilter) {
        return false;
      }
      if (q) {
        const kind = getExpectationKind(exp);
        const kindLabel = kind === 'mock' ? 'мок' : kind;
        const pathMatch = (exp.httpRequest.path ?? '').toLowerCase().includes(q);
        const methodMatch = (exp.httpRequest.method ?? 'ANY').toLowerCase().includes(q);
        const summaryMatch = getExpectationSummary(exp).toLowerCase().includes(q);
        const idMatch = (exp.id ?? '').toLowerCase().includes(q);
        const kindMatch = kind.includes(q) || kindLabel.includes(q);
        if (!pathMatch && !methodMatch && !summaryMatch && !idMatch && !kindMatch) return false;
      }
      return true;
    });
  }, [expectations, kindFilter, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [kindFilter, searchQuery]);

  const paginatedExpectations = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredExpectations.slice(start, start + pageSize);
  }, [filteredExpectations, page, pageSize]);

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      onToast('error', 'Не удалось скопировать ID');
    }
  };

  const counts = useMemo(() => {
    let mock = 0;
    let forward = 0;
    let callback = 0;
    for (const exp of expectations) {
      const k = getExpectationKind(exp);
      if (k === 'mock') mock++;
      else if (k === 'forward') forward++;
      else callback++;
    }
    return { mock, forward, callback };
  }, [expectations]);

  const openCreateModal = (prefill?: { method?: string; path?: string; kind?: MockActionKind }) => {
    setEditingExp(null);
    setModalPrefill(prefill ?? null);
    setModalOpen(true);
  };

  const openEditModal = (exp: MockServerExpectation) => {
    setModalPrefill(null);
    setEditingExp(exp);
    setModalOpen(true);
  };

  const handleSaveExpectation = async (exp: MockServerExpectation) => {
    const previous = editingExp;
    if (previous?.id) {
      await deleteExpectationById(previous.id);
      try {
        await saveExpectation(exp);
      } catch (err) {
        // Restore previous expectation if saving the updated one failed
        try {
          await saveExpectation(previous);
        } catch {
          // ignore restore failure
        }
        throw err;
      }
    } else {
      await saveExpectation(exp);
    }

    await refreshAll();
    onToast(
      'success',
      previous
        ? `Expectation ${exp.httpRequest.path ?? ''} обновлён`
        : `Expectation ${exp.httpRequest.path ?? ''} создан`,
    );
  };

  const handleDuplicate = async (exp: MockServerExpectation) => {
    try {
      const clone = JSON.parse(JSON.stringify(exp)) as MockServerExpectation;
      clone.id = generateUuid();
      if (clone.times && clone.times.unlimited === false && (clone.times.remainingTimes ?? 0) <= 0) {
        clone.times = { unlimited: true };
      }
      delete clone.timeToLive;

      await saveExpectation(clone);
      await refreshAll();
      onToast('success', 'Expectation продублирован');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Ошибка копирования');
    }
  };

  const handleDelete = async (exp: MockServerExpectation) => {
    if (!exp.id) return;
    try {
      await deleteExpectationById(exp.id);
      await refreshAll();
      onToast('success', `Expectation ${exp.httpRequest.path ?? ''} удалён`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Не удалось удалить');
    }
  };

  const handleClearLogs = async () => {
    try {
      await clearMockServerLogs();
      await refreshAll();
      onToast('success', 'Журнал запросов очищен');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Ошибка очистки журнала');
    }
  };

  // Quick 1-click Demo Expectations for all 3 types
  const createDemoPreset = async (kind: MockActionKind) => {
    try {
      if (kind === 'mock') {
        await saveExpectation({
          id: `demo-mock-${Date.now()}`,
          httpRequest: { method: 'GET', path: '/api/demo/users' },
          httpResponse: {
            statusCode: 200,
            headers: { 'Content-Type': ['application/json'] },
            body: JSON.stringify(
              {
                source: 'MCF MockServer (Mock)',
                users: [
                  { id: 1, name: 'Alice', segment: 'B2C' },
                  { id: 2, name: 'Bob', segment: 'C2C' },
                ],
              },
              null,
              2,
            ),
          },
          times: { unlimited: true },
        });
        onToast('success', 'Создан демо Мок: GET /api/demo/users');
      } else if (kind === 'forward') {
        await saveExpectation({
          id: `demo-forward-${Date.now()}`,
          httpRequest: { method: 'GET', path: '/proxy/tags' },
          httpOverrideForwardedRequest: {
            httpRequest: {
              path: '/api/task-tags',
              socketAddress: {
                host: 'host.docker.internal',
                port: 5181,
                scheme: 'HTTP',
              },
            },
          },
          times: { unlimited: true },
        });
        onToast('success', 'Создан демо Forward: GET /proxy/tags → localhost:5181/api/task-tags');
      } else {
        await saveExpectation({
          id: `demo-callback-${Date.now()}`,
          httpRequest: { method: 'GET', path: '/api/demo/callback/.*' },
          httpResponseTemplate: {
            templateType: 'VELOCITY',
            template: `{
  'statusCode': 200,
  'headers': { 'Content-Type': ['application/json'] },
  'body': '{ "callback": "Velocity", "method": "$!request.method", "path": "$!request.path" }'
}`,
          },
          times: { unlimited: true },
        });
        onToast('success', 'Создан демо Callback: GET /api/demo/callback/.* (Velocity)');
      }
      await refreshAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Не удалось создать демо-правило');
    }
  };

  const openInTester = (exp: MockServerExpectation) => {
    const rawPath = (exp.httpRequest.path || '/').replace(/\.\*$/g, 'sample');
    setTestMethod(exp.httpRequest.method || 'GET');
    setTestPath(rawPath);
    setTestResult(null);
    setTestError(null);
    setSection('tester');
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestSending(true);
    setTestError(null);
    try {
      const result = await sendMockTestRequest({
        method: testMethod,
        path: testPath,
        headers: testHeaders,
        body: testBody,
      });
      setTestResult(result);
      // Refresh recorded logs quietly
      getRecordedLogs()
        .then(setLogs)
        .catch(() => {});
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Ошибка выполнения тестового запроса.');
    } finally {
      setTestSending(false);
    }
  };

  return (
    <div className="jira-shell">
      {/* Top Bar */}
      <header className="jira-topbar">
        <div className="jira-topbar__left">
          <AppSwitcher activeApp={activeApp} onSelectApp={onSelectApp} />

          <div className="jira-brand" onClick={() => setSection('expectations')}>
            <span className="ms-brand-icon" aria-hidden="true">
              <Server size={16} />
            </span>
            <span className="jira-brand__name">MCF MockServer</span>
          </div>

          <nav className="jira-topnav" aria-label="Навигация MockServer">
            <button
              type="button"
              className={`jira-topnav__item ${
                section === 'expectations' ? 'jira-topnav__item--active' : ''
              }`}
              onClick={() => setSection('expectations')}
            >
              Моки
            </button>
            <button
              type="button"
              className={`jira-topnav__item ${
                section === 'logs' ? 'jira-topnav__item--active' : ''
              }`}
              onClick={() => setSection('logs')}
            >
              Журнал запросов
            </button>
            <button
              type="button"
              className={`jira-topnav__item ${
                section === 'tester' ? 'jira-topnav__item--active' : ''
              }`}
              onClick={() => setSection('tester')}
            >
              HTTP Тестер
            </button>
          </nav>

          <button
            type="button"
            className="jira-btn jira-btn--primary"
            onClick={() => openCreateModal()}
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>Создать мок</span>
          </button>
        </div>

        <div className="jira-topbar__right">
          {section === 'expectations' && (
            <div className="jira-search-box">
              <Search size={15} className="jira-search-box__icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по ID, пути, методу или типу..."
              />
              {searchQuery && (
                <button
                  type="button"
                  className="jira-search-box__clear"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            className="jira-btn jira-btn--subtle"
            onClick={onOpenSettings}
            title="Настройки приложения"
          >
            <Settings size={15} />
            <span>Настройки</span>
          </button>

          <button
            type="button"
            className={`jira-status-pill ${
              online === true
                ? 'jira-status-pill--online'
                : online === false
                  ? 'jira-status-pill--offline'
                  : ''
            }`}
            onClick={() => void refreshAll()}
            title={`MockServer: ${mockServerUrl}`}
          >
            {online === false ? <WifiOff size={14} /> : <Wifi size={14} />}
            <span>
              {online === true
                ? `MockServer v${status?.version ?? ''}`
                : online === false
                  ? 'MockServer офлайн'
                  : 'Проверка...'}
            </span>
          </button>
        </div>
      </header>

      <div className="jira-layout">
        {/* Left Sidebar */}
        <aside className="jira-sidebar">
          <div className="jira-project-card">
            <div className="jira-project-card__avatar ms-avatar">MS</div>
            <div className="jira-project-card__meta">
              <div className="jira-project-card__name">MockServer</div>
            </div>
          </div>

          <div className="jira-sidebar__group">
            <div className="jira-sidebar__heading">УПРАВЛЕНИЕ</div>
            <button
              type="button"
              className={`jira-nav-item ${
                section === 'expectations' ? 'jira-nav-item--active' : ''
              }`}
              onClick={() => setSection('expectations')}
            >
              <Layers size={17} />
              <span className="jira-nav-item__label">Expectations</span>
              <span className="jira-nav-item__badge">{expectations.length}</span>
            </button>
            <button
              type="button"
              className={`jira-nav-item ${section === 'logs' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('logs')}
            >
              <Activity size={17} />
              <span className="jira-nav-item__label">Журнал запросов</span>
              <span className="jira-nav-item__badge">{logs.length}</span>
            </button>
            <button
              type="button"
              className={`jira-nav-item ${section === 'tester' ? 'jira-nav-item--active' : ''}`}
              onClick={() => setSection('tester')}
            >
              <Play size={17} />
              <span className="jira-nav-item__label">HTTP Тестер</span>
            </button>
          </div>

          <div className="ms-sidebar-stats">
            <div className="ms-stat-row">
              <span>Мок</span>
              <strong>{counts.mock}</strong>
            </div>
            <div className="ms-stat-row">
              <span>Forward</span>
              <strong>{counts.forward}</strong>
            </div>
            <div className="ms-stat-row">
              <span>Callback</span>
              <strong>{counts.callback}</strong>
            </div>
          </div>

          <div className="jira-sidebar__footer">
            <div className="jira-sidebar__endpoint">
              <span className="jira-sidebar__endpoint-label">MockServer URL</span>
              <code>{mockServerUrl}</code>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="jira-main jira-main--wide">
          <div className="jira-breadcrumb">
            <span>MCF Community</span>
            <ChevronRight size={14} />
            <span>MockServer</span>
            <ChevronRight size={14} />
            <span className="jira-breadcrumb__current">
              {section === 'expectations'
                ? 'Моки (Expectations)'
                : section === 'logs'
                  ? 'Журнал запросов'
                  : 'HTTP Тестер'}
            </span>
          </div>

          <div className="jira-page-header">
            <div>
              <h1 className="jira-page-title">
                {section === 'expectations'
                  ? 'Expectations (Мок · Forward · Callback)'
                  : section === 'logs'
                    ? 'Журнал запросов MockServer'
                    : 'HTTP Тестер MockServer'}
              </h1>
              <p className="jira-page-subtitle">
                {section === 'expectations'
                  ? 'Настраивайте статические моки, проксирование Forward и динамические Callback-обработчики.'
                  : section === 'logs'
                    ? 'Все входящие HTTP-запросы и ответы, обработанные контейнером mcf-mockserver.'
                    : `Отправляйте тестовые HTTP-запросы напрямую на ${mockServerUrl}.`}
              </p>
            </div>

            <div className="jira-page-actions">
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void refreshAll()}
                disabled={loading}
              >
                <RefreshCw size={15} className={loading ? 'jira-spin' : ''} />
                <span>Обновить</span>
              </button>

              {section === 'expectations' && (
                <button
                  type="button"
                  className="jira-btn jira-btn--primary"
                  onClick={() => openCreateModal()}
                >
                  <Plus size={16} />
                  <span>Создать мок</span>
                </button>
              )}

              {section === 'logs' && (
                <button
                  type="button"
                  className="jira-btn jira-btn--subtle"
                  onClick={() => void handleClearLogs()}
                  disabled={logs.length === 0}
                >
                  <Trash2 size={15} />
                  <span>Очистить лог</span>
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="jira-alert-banner" role="alert">
              <AlertCircle size={18} />
              <div className="jira-alert-banner__content">
                <strong>Ошибка соединения с MockServer</strong>
                <span>{error}</span>
              </div>
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void refreshAll()}
              >
                Повторить
              </button>
            </div>
          )}

          {/* TAB 1: EXPECTATIONS */}
          {section === 'expectations' && (
            <div className="ms-view-stack">
              {/* Quick Preset Bar */}
              <div className="ms-preset-bar">
                <span className="ms-preset-bar__label">Быстрые примеры:</span>
                <button
                  type="button"
                  className="jira-suggestion-chip"
                  onClick={() => void createDemoPreset('mock')}
                >
                  <Sparkles size={12} /> + Демо Мок (JSON)
                </button>
                <button
                  type="button"
                  className="jira-suggestion-chip"
                  onClick={() => void createDemoPreset('forward')}
                >
                  <ArrowRightLeft size={12} /> + Демо Forward → API тегов
                </button>
                <button
                  type="button"
                  className="jira-suggestion-chip"
                  onClick={() => void createDemoPreset('callback')}
                >
                  <Webhook size={12} /> + Демо Callback (Velocity)
                </button>
              </div>

              {/* Filter Pills */}
              <div className="jira-toolbar">
                <div className="jira-deadline-filters">
                  <button
                    type="button"
                    className={`jira-filter-pill ${
                      kindFilter === 'all' ? 'jira-filter-pill--active' : ''
                    }`}
                    onClick={() => setKindFilter('all')}
                  >
                    Все ({expectations.length})
                  </button>
                  <button
                    type="button"
                    className={`jira-filter-pill ${
                      kindFilter === 'mock' ? 'jira-filter-pill--active' : ''
                    }`}
                    onClick={() => setKindFilter('mock')}
                  >
                    Мок ({counts.mock})
                  </button>
                  <button
                    type="button"
                    className={`jira-filter-pill ${
                      kindFilter === 'forward' ? 'jira-filter-pill--active' : ''
                    }`}
                    onClick={() => setKindFilter('forward')}
                  >
                    Forward ({counts.forward})
                  </button>
                  <button
                    type="button"
                    className={`jira-filter-pill ${
                      kindFilter === 'callback' ? 'jira-filter-pill--active' : ''
                    }`}
                    onClick={() => setKindFilter('callback')}
                  >
                    Callback ({counts.callback})
                  </button>
                </div>
              </div>

              {loading && expectations.length === 0 ? (
                <div className="jira-card jira-empty-state">
                  <RefreshCw size={22} className="jira-spin" />
                  <p>Загрузка активных правил MockServer...</p>
                </div>
              ) : filteredExpectations.length === 0 ? (
                <div className="jira-card jira-empty-state">
                  <Server size={30} className="jira-empty-state__icon" />
                  <h3>Активных моков пока нет</h3>
                  <p>
                    Создайте правило типа <strong>Мок</strong>, <strong>Forward</strong> или{' '}
                    <strong>Callback</strong> — или нажмите один из быстрых примеров выше.
                  </p>
                  <div className="ms-empty-btns">
                    <button
                      type="button"
                      className="jira-btn jira-btn--primary"
                      onClick={() => openCreateModal({ kind: 'mock' })}
                    >
                      <Plus size={15} />
                      <span>Создать Мок</span>
                    </button>
                    <button
                      type="button"
                      className="jira-btn jira-btn--subtle"
                      onClick={() => openCreateModal({ kind: 'forward' })}
                    >
                      <ArrowRightLeft size={15} />
                      <span>Создать Forward</span>
                    </button>
                    <button
                      type="button"
                      className="jira-btn jira-btn--subtle"
                      onClick={() => openCreateModal({ kind: 'callback' })}
                    >
                      <Webhook size={15} />
                      <span>Создать Callback</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="jira-card jira-table-wrap">
                  <table className="jira-table">
                    <thead>
                      <tr>
                        <th style={{ width: '16%' }}>ID</th>
                        <th style={{ width: '8%' }}>Метод</th>
                        <th style={{ width: '24%' }}>Путь (Path)</th>
                        <th style={{ width: '10%' }}>Тип</th>
                        <th style={{ width: '22%' }}>Действие</th>
                        <th style={{ width: '7%' }}>Лимит</th>
                        <th style={{ width: '13%', textAlign: 'right' }}>Действия</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedExpectations.map((exp, idx) => {
                        const rowKey = exp.id ?? `exp-${idx}`;
                        const kind = getExpectationKind(exp);
                        const summary = getExpectationSummary(exp);
                        const linkedCallbacks =
                          kind !== 'callback' ? findLinkedCallbacks(exp, expectations) : [];
                        const isCallbacksExpanded =
                          expandedCallbacksKey === rowKey && linkedCallbacks.length > 0;
                        const timesLabel =
                          exp.times?.unlimited === false && exp.times.remainingTimes !== undefined
                            ? `${exp.times.remainingTimes}×`
                            : '∞';

                        return (
                          <Fragment key={rowKey}>
                            <tr>
                              <td>
                                {exp.id ? (
                                  <div className="jira-id-cell">
                                    <code className="jira-id-code" title={exp.id}>
                                      {exp.id}
                                    </code>
                                    <button
                                      type="button"
                                      className="jira-icon-btn jira-icon-btn--xs"
                                      onClick={() => void handleCopyId(exp.id!)}
                                      title="Скопировать ID"
                                    >
                                      {copiedId === exp.id ? (
                                        <Check size={13} className="jira-success-icon" />
                                      ) : (
                                        <Copy size={13} />
                                      )}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="jira-muted-text">—</span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={`ms-method-badge ${getMethodBadgeClass(
                                    exp.httpRequest.method,
                                  )}`}
                                >
                                  {exp.httpRequest.method || 'ANY'}
                                </span>
                              </td>
                              <td>
                                <div className="ms-path-cell">
                                  <code className="ms-path-code">{exp.httpRequest.path || '/*'}</code>
                                  {exp.priority ? (
                                    <span className="ms-priority-tag">P:{exp.priority}</span>
                                  ) : null}
                                </div>
                              </td>
                              <td>
                                <span className={`ms-kind-pill ms-kind-pill--${kind}`}>
                                  {kind === 'mock'
                                    ? 'МОК'
                                    : kind === 'forward'
                                      ? 'FORWARD'
                                      : 'CALLBACK'}
                                </span>
                              </td>
                              <td>
                                <div className="ms-action-cell">
                                  <span className="ms-summary-text">{summary}</span>
                                  {kind !== 'callback' && (
                                    <div className="ms-linked-cb-bar">
                                      {linkedCallbacks.length > 0 ? (
                                        <button
                                          type="button"
                                          className={`ms-linked-cb-pill ${
                                            isCallbacksExpanded ? 'ms-linked-cb-pill--open' : ''
                                          }`}
                                          onClick={() =>
                                            setExpandedCallbacksKey((prev) =>
                                              prev === rowKey ? null : rowKey,
                                            )
                                          }
                                          title="Показать связанные Callback-правила"
                                        >
                                          <Webhook size={12} />
                                          <span>Колбэки ({linkedCallbacks.length})</span>
                                          {isCallbacksExpanded ? (
                                            <ChevronDown size={12} />
                                          ) : (
                                            <ChevronRight size={12} />
                                          )}
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          className="ms-linked-cb-add"
                                          onClick={() =>
                                            openCreateModal({
                                              kind: 'callback',
                                              method: exp.httpRequest.method || 'ANY',
                                              path: exp.httpRequest.path || '/',
                                            })
                                          }
                                          title="Создать связанный Callback для этого пути"
                                        >
                                          <Plus size={11} />
                                          <span>Колбэк</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span className="jira-issue-key-badge">{timesLabel}</span>
                              </td>
                              <td className="jira-actions-cell">
                                <button
                                  type="button"
                                  className="jira-icon-btn"
                                  onClick={() => openInTester(exp)}
                                  title="Протестировать в HTTP Тестере"
                                >
                                  <Play size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="jira-icon-btn"
                                  onClick={() => openEditModal(exp)}
                                  title="Редактировать"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="jira-icon-btn"
                                  onClick={() => void handleDuplicate(exp)}
                                  title="Дублировать"
                                >
                                  <Copy size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="jira-icon-btn jira-icon-btn--danger"
                                  onClick={() => void handleDelete(exp)}
                                  title="Удалить"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>

                            {isCallbacksExpanded && (
                              <tr className="ms-linked-cb-row">
                                <td colSpan={7}>
                                  <div className="ms-linked-cb-panel">
                                    <div className="ms-linked-cb-panel__head">
                                      <span className="ms-linked-cb-panel__title">
                                        <Webhook size={14} />
                                        <span>
                                          Связанные колбэки для{' '}
                                          <code>{exp.httpRequest.path || '/*'}</code>
                                        </span>
                                      </span>
                                      <button
                                        type="button"
                                        className="jira-btn jira-btn--subtle ms-btn-xs"
                                        onClick={() =>
                                          openCreateModal({
                                            kind: 'callback',
                                            method: exp.httpRequest.method || 'ANY',
                                            path: exp.httpRequest.path || '/',
                                          })
                                        }
                                      >
                                        <Plus size={12} />
                                        <span>Добавить колбэк</span>
                                      </button>
                                    </div>

                                    <div className="ms-linked-cb-list">
                                      {linkedCallbacks.map(({ callback: cb, reason }, cbIdx) => (
                                        <div
                                          key={cb.id ?? `cb-${cbIdx}`}
                                          className="ms-linked-cb-item"
                                        >
                                          <div className="ms-linked-cb-item__main">
                                            <span
                                              className={`ms-method-badge ${getMethodBadgeClass(
                                                cb.httpRequest.method,
                                              )}`}
                                            >
                                              {cb.httpRequest.method || 'ANY'}
                                            </span>
                                            <code className="ms-path-code">
                                              {cb.httpRequest.path || '/*'}
                                            </code>
                                            <span className="ms-linked-cb-reason">{reason}</span>
                                            <span className="ms-summary-text">
                                              {getExpectationSummary(cb)}
                                            </span>
                                          </div>

                                          <div className="ms-linked-cb-item__right">
                                            {cb.id && (
                                              <div className="jira-id-cell">
                                                <code className="jira-id-code" title={cb.id}>
                                                  {cb.id}
                                                </code>
                                                <button
                                                  type="button"
                                                  className="jira-icon-btn jira-icon-btn--xs"
                                                  onClick={() => void handleCopyId(cb.id!)}
                                                  title="Скопировать ID колбэка"
                                                >
                                                  {copiedId === cb.id ? (
                                                    <Check
                                                      size={12}
                                                      className="jira-success-icon"
                                                    />
                                                  ) : (
                                                    <Copy size={12} />
                                                  )}
                                                </button>
                                              </div>
                                            )}
                                            <button
                                              type="button"
                                              className="jira-icon-btn jira-icon-btn--xs"
                                              onClick={() => openInTester(cb)}
                                              title="Протестировать колбэк"
                                            >
                                              <Play size={13} />
                                            </button>
                                            <button
                                              type="button"
                                              className="jira-icon-btn jira-icon-btn--xs"
                                              onClick={() => openEditModal(cb)}
                                              title="Редактировать колбэк"
                                            >
                                              <Pencil size={13} />
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {!loading && filteredExpectations.length > 0 && (
                <PaginationBar
                  page={page}
                  pageSize={pageSize}
                  totalCount={filteredExpectations.length}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                />
              )}
            </div>
          )}

          {/* TAB 2: REQUEST LOGS */}
          {section === 'logs' && (
            <div className="ms-view-stack">
              {logs.length === 0 ? (
                <div className="jira-card jira-empty-state">
                  <Activity size={28} className="jira-empty-state__icon" />
                  <h3>Журнал запросов пуст</h3>
                  <p>Отправьте запрос через вкладку «HTTP Тестер» или любой HTTP-клиент.</p>
                  <button
                    type="button"
                    className="jira-btn jira-btn--primary"
                    onClick={() => setSection('tester')}
                  >
                    <Play size={15} />
                    <span>Открыть HTTP Тестер</span>
                  </button>
                </div>
              ) : (
                <div className="jira-card ms-logs-list">
                  {logs.map((entry, idx) => {
                    const expanded = expandedLogIdx === idx;
                    const req = entry.httpRequest;
                    const res = entry.httpResponse;
                    const resStatus = res?.statusCode ?? 404;

                    return (
                      <div key={idx} className="ms-log-item">
                        <div
                          className="ms-log-item__row"
                          onClick={() => setExpandedLogIdx(expanded ? null : idx)}
                        >
                          <span className="ms-log-chevron">
                            {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </span>
                          <span
                            className={`ms-method-badge ${getMethodBadgeClass(req?.method)}`}
                          >
                            {req?.method || 'GET'}
                          </span>
                          <code className="ms-path-code">{req?.path || '/'}</code>
                          <span
                            className={`ms-http-code ${
                              resStatus >= 500
                                ? 'ms-http-code--5xx'
                                : resStatus >= 400
                                  ? 'ms-http-code--4xx'
                                  : 'ms-http-code--2xx'
                            }`}
                          >
                            {resStatus}
                          </span>
                          <span className="ms-log-time">{entry.timestamp ?? ''}</span>
                          <button
                            type="button"
                            className="jira-btn jira-btn--subtle ms-btn-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateModal({
                                method: req?.method || 'GET',
                                path: req?.path || '/',
                                kind: 'mock',
                              });
                            }}
                          >
                            <Plus size={12} />
                            <span>Создать мок</span>
                          </button>
                        </div>

                        {expanded && (
                          <div className="ms-log-item__details">
                            <div className="ms-log-pane">
                              <div className="ms-log-pane__title">Request</div>
                              <pre>
                                <code>{formatJsonPretty(req)}</code>
                              </pre>
                            </div>
                            <div className="ms-log-pane">
                              <div className="ms-log-pane__title">Response</div>
                              <pre>
                                <code>{formatJsonPretty(res)}</code>
                              </pre>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: BUILT-IN HTTP TESTER */}
          {section === 'tester' && (
            <div className="ms-tester-grid">
              <form className="jira-card ms-tester-card" onSubmit={handleRunTest}>
                <div className="ms-section-box__title">Отправить запрос на {mockServerUrl}</div>

                <div className="ms-request-line">
                  <select
                    className="jira-input jira-select ms-method-select"
                    value={testMethod}
                    onChange={(e) => setTestMethod(e.target.value)}
                  >
                    {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="jira-input"
                    value={testPath}
                    onChange={(e) => setTestPath(e.target.value)}
                    placeholder="/api/demo/users"
                  />
                  <button
                    type="submit"
                    className="jira-btn jira-btn--primary"
                    disabled={testSending}
                  >
                    <Send size={14} />
                    <span>{testSending ? 'Отправка...' : 'Отправить'}</span>
                  </button>
                </div>

                <div className="ms-kv-section">
                  <div className="ms-kv-section__head">
                    <span className="jira-field__label">Заголовки</span>
                    <button
                      type="button"
                      className="jira-btn jira-btn--subtle ms-btn-xs"
                      onClick={() =>
                        setTestHeaders((prev) => [
                          ...prev,
                          { id: `${Date.now()}`, key: '', value: '' },
                        ])
                      }
                    >
                      <Plus size={12} />
                      <span>Заголовок</span>
                    </button>
                  </div>
                  <div className="ms-kv-list">
                    {testHeaders.map((h) => (
                      <div key={h.id} className="ms-kv-row">
                        <input
                          type="text"
                          className="jira-input jira-input--sm"
                          placeholder="Header-Name"
                          value={h.key}
                          onChange={(e) =>
                            setTestHeaders((prev) =>
                              prev.map((x) => (x.id === h.id ? { ...x, key: e.target.value } : x)),
                            )
                          }
                        />
                        <input
                          type="text"
                          className="jira-input jira-input--sm"
                          placeholder="Value"
                          value={h.value}
                          onChange={(e) =>
                            setTestHeaders((prev) =>
                              prev.map((x) =>
                                x.id === h.id ? { ...x, value: e.target.value } : x,
                              ),
                            )
                          }
                        />
                        <button
                          type="button"
                          className="jira-icon-btn jira-icon-btn--danger jira-icon-btn--xs"
                          onClick={() =>
                            setTestHeaders((prev) => prev.filter((x) => x.id !== h.id))
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {!['GET', 'HEAD'].includes(testMethod) && (
                  <label className="jira-field">
                    <span className="jira-field__label">Тело запроса (Body)</span>
                    <textarea
                      className="jira-textarea ms-mono-textarea"
                      rows={5}
                      value={testBody}
                      onChange={(e) => setTestBody(e.target.value)}
                      placeholder='{"name": "test"}'
                    />
                  </label>
                )}
              </form>

              <div className="jira-card ms-tester-card">
                <div className="ms-tester-res-head">
                  <span className="ms-section-box__title">Ответ</span>
                  {testResult && (
                    <div className="ms-tester-meta">
                      <span
                        className={`ms-http-code ${
                          testResult.status >= 500
                            ? 'ms-http-code--5xx'
                            : testResult.status >= 400
                              ? 'ms-http-code--4xx'
                              : 'ms-http-code--2xx'
                        }`}
                      >
                        {testResult.status} {testResult.statusText}
                      </span>
                      <span className="jira-issue-key-badge">{testResult.durationMs} ms</span>
                    </div>
                  )}
                </div>

                {testError && (
                  <div className="jira-alert-banner jira-alert-banner--compact" role="alert">
                    <AlertCircle size={15} />
                    <span>{testError}</span>
                  </div>
                )}

                {testResult ? (
                  <>
                    <div className="ms-res-section">
                      <span className="jira-field__label">Тело ответа</span>
                      <pre className="ms-json-preview">
                        <code>{formatJsonPretty(testResult.body) || '(пустое тело)'}</code>
                      </pre>
                    </div>
                    <div className="ms-res-section">
                      <span className="jira-field__label">
                        Заголовки ответа ({testResult.headers.length})
                      </span>
                      <div className="ms-res-headers">
                        {testResult.headers.map(([k, v]) => (
                          <div key={k} className="ms-res-header-row">
                            <strong>{k}:</strong> <span>{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="ms-tester-placeholder">
                    Нажмите <strong>«Отправить»</strong>, чтобы проверить работу любого Мока,
                    Forward или Callback в реальном времени.
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      <ExpectationModal
        isOpen={modalOpen}
        editing={editingExp}
        prefill={modalPrefill}
        onClose={() => {
          setModalOpen(false);
          setEditingExp(null);
          setModalPrefill(null);
        }}
        onSave={handleSaveExpectation}
      />
    </div>
  );
}
