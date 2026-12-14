import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Database,
  Download,
  FileJson,
  FolderOpen,
  Globe,
  HardDrive,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  Sliders,
  X,
} from 'lucide-react';
import {
  fetchBackendSettings,
  reloadBackendSettings,
  resetBackendSettings,
  saveBackendSettings,
} from '../api/settingsApi';
import {
  applyFrontendSettings,
  loadFrontendConfigFromFile,
  useRuntimeSettings,
  type BackendSettings,
  type DefaultSectionOption,
  type FrontendSettings,
} from '../settings/runtimeSettings';

interface SettingsViewProps {
  onToast: (kind: 'success' | 'error', text: string) => void;
  onSettingsApplied: () => void;
}

type ConfigTab = 'frontend' | 'backend';
type EditorMode = 'form' | 'json';

function cloneFrontend(s: FrontendSettings): FrontendSettings {
  return {
    endpoints: { ...s.endpoints },
    app: { ...s.app },
  };
}

function cloneBackend(s: BackendSettings): BackendSettings {
  return {
    storage: { ...s.storage },
    database: { ...s.database },
    cors: { allowedOrigins: [...s.cors.allowedOrigins] },
  };
}

export function SettingsView({ onToast, onSettingsApplied }: SettingsViewProps) {
  const { frontend, backend, meta } = useRuntimeSettings();

  const [tab, setTab] = useState<ConfigTab>('frontend');
  const [mode, setMode] = useState<EditorMode>('form');

  // Frontend draft
  const [feDraft, setFeDraft] = useState<FrontendSettings>(() => cloneFrontend(frontend));
  const [feJson, setFeJson] = useState<string>(() => JSON.stringify(frontend, null, 2));
  const [feJsonError, setFeJsonError] = useState<string | null>(null);
  const [feReloading, setFeReloading] = useState(false);

  // Backend draft
  const [beDraft, setBeDraft] = useState<BackendSettings>(() => cloneBackend(backend));
  const [beJson, setBeJson] = useState<string>(() => JSON.stringify(backend, null, 2));
  const [beJsonError, setBeJsonError] = useState<string | null>(null);
  const [newOrigin, setNewOrigin] = useState('');
  const [beSaving, setBeSaving] = useState(false);
  const [beReloading, setBeReloading] = useState(false);
  const [beResetting, setBeResetting] = useState(false);
  const [beError, setBeError] = useState<string | null>(null);

  useEffect(() => {
    setFeDraft(cloneFrontend(frontend));
    setFeJson(JSON.stringify(frontend, null, 2));
    setFeJsonError(null);
  }, [frontend]);

  useEffect(() => {
    setBeDraft(cloneBackend(backend));
    setBeJson(JSON.stringify(backend, null, 2));
    setBeJsonError(null);
  }, [backend]);

  const isFeDirty = useMemo(() => {
    if (mode === 'json') {
      return feJson.trim() !== JSON.stringify(frontend, null, 2).trim();
    }
    return JSON.stringify(feDraft) !== JSON.stringify(frontend);
  }, [feDraft, feJson, frontend, mode]);

  const isBeDirty = useMemo(() => {
    if (mode === 'json') {
      return beJson.trim() !== JSON.stringify(backend, null, 2).trim();
    }
    return JSON.stringify(beDraft) !== JSON.stringify(backend);
  }, [beDraft, beJson, backend, mode]);

  const switchMode = (nextMode: EditorMode) => {
    if (nextMode === mode) return;

    if (nextMode === 'json') {
      setFeJson(JSON.stringify(feDraft, null, 2));
      setBeJson(JSON.stringify(beDraft, null, 2));
      setFeJsonError(null);
      setBeJsonError(null);
      setMode('json');
      return;
    }

    if (tab === 'frontend') {
      try {
        const parsed = JSON.parse(feJson) as FrontendSettings;
        setFeDraft(cloneFrontend(parsed));
        setFeJsonError(null);
        setMode('form');
      } catch (err) {
        setFeJsonError(
          err instanceof Error ? `Некорректный JSON: ${err.message}` : 'Некорректный JSON',
        );
      }
    } else {
      try {
        const parsed = JSON.parse(beJson) as BackendSettings;
        setBeDraft(cloneBackend(parsed));
        setBeJsonError(null);
        setMode('form');
      } catch (err) {
        setBeJsonError(
          err instanceof Error ? `Некорректный JSON: ${err.message}` : 'Некорректный JSON',
        );
      }
    }
  };

  // --- Frontend actions ---
  const resolveFrontendPayload = (): FrontendSettings | null => {
    if (mode === 'form') return feDraft;
    try {
      const parsed = JSON.parse(feJson) as FrontendSettings;
      setFeJsonError(null);
      return parsed;
    } catch (err) {
      setFeJsonError(
        err instanceof Error ? `Некорректный JSON: ${err.message}` : 'Некорректный JSON',
      );
      return null;
    }
  };

  const handleApplyFrontend = () => {
    const payload = resolveFrontendPayload();
    if (!payload) return;

    applyFrontendSettings(payload);
    onToast('success', 'Настройки фронтенда применены на лету');
    onSettingsApplied();
  };

  const handleReloadFrontendConfig = async () => {
    setFeReloading(true);
    try {
      await loadFrontendConfigFromFile({ ignoreLocalOverride: true });
      onToast('success', 'Настройки фронтенда перечитаны из config.json');
      onSettingsApplied();
    } catch {
      onToast('error', 'Не удалось загрузить /config.json');
    } finally {
      setFeReloading(false);
    }
  };

  const handleDownloadFrontendConfig = () => {
    const payload = resolveFrontendPayload();
    if (!payload) return;

    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'config.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast('success', 'Файл config.json скачан — можно заменить в папке сайта IIS');
  };

  // --- Backend actions ---
  const resolveBackendPayload = (): BackendSettings | null => {
    if (mode === 'form') return beDraft;
    try {
      const parsed = JSON.parse(beJson) as BackendSettings;
      setBeJsonError(null);
      return parsed;
    } catch (err) {
      setBeJsonError(
        err instanceof Error ? `Некорректный JSON: ${err.message}` : 'Некорректный JSON',
      );
      return null;
    }
  };

  const handleSaveBackend = async () => {
    const payload = resolveBackendPayload();
    if (!payload) return;

    setBeSaving(true);
    setBeError(null);
    try {
      await saveBackendSettings(payload);
      onToast('success', 'Настройки бэкенда сохранены в backend-settings.json и применены на лету');
      onSettingsApplied();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не удалось сохранить настройки на сервере.';
      setBeError(message);
      onToast('error', message);
    } finally {
      setBeSaving(false);
    }
  };

  const handleReloadBackend = async () => {
    setBeReloading(true);
    setBeError(null);
    try {
      await reloadBackendSettings();
      onToast('success', 'Настройки бэкенда перечитаны из backend-settings.json');
      onSettingsApplied();
    } catch {
      try {
        await fetchBackendSettings();
        onToast('success', 'Настройки бэкенда загружены с сервера');
        onSettingsApplied();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Не удалось загрузить настройки с бэкенда.';
        setBeError(message);
        onToast('error', message);
      }
    } finally {
      setBeReloading(false);
    }
  };

  const handleResetBackend = async () => {
    setBeResetting(true);
    setBeError(null);
    try {
      await resetBackendSettings();
      onToast('success', 'Настройки бэкенда сброшены к значениям по умолчанию');
      onSettingsApplied();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Не удалось сбросить настройки бэкенда.';
      setBeError(message);
      onToast('error', message);
    } finally {
      setBeResetting(false);
    }
  };

  const handleAddOrigin = () => {
    const trimmed = newOrigin.trim().replace(/\/+$/, '');
    if (!trimmed) return;
    if (beDraft.cors.allowedOrigins.some((o) => o.toLowerCase() === trimmed.toLowerCase())) {
      setNewOrigin('');
      return;
    }
    setBeDraft((prev) => ({
      ...prev,
      cors: { allowedOrigins: [...prev.cors.allowedOrigins, trimmed] },
    }));
    setNewOrigin('');
  };

  const handleRemoveOrigin = (origin: string) => {
    setBeDraft((prev) => ({
      ...prev,
      cors: { allowedOrigins: prev.cors.allowedOrigins.filter((o) => o !== origin) },
    }));
  };

  const formattedBackendLoaded = meta.backendLastLoadedAtUtc
    ? new Date(meta.backendLastLoadedAtUtc).toLocaleString('ru-RU')
    : 'Не синхронизировано';

  const formattedFrontendLoaded = meta.frontendLoadedAtUtc
    ? new Date(meta.frontendLoadedAtUtc).toLocaleString('ru-RU')
    : 'По умолчанию';

  return (
    <div className="settings-root">
      {/* Top Tab Switcher: Frontend config.json vs Backend backend-settings.json */}
      <div className="jira-toolbar">
        <div className="jira-deadline-filters" role="tablist" aria-label="Раздел конфигурации">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'frontend'}
            className={`jira-filter-pill ${tab === 'frontend' ? 'jira-filter-pill--active' : ''}`}
            onClick={() => setTab('frontend')}
          >
            <Monitor size={14} />
            <span>Фронтенд (config.json)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backend'}
            className={`jira-filter-pill ${tab === 'backend' ? 'jira-filter-pill--active' : ''}`}
            onClick={() => setTab('backend')}
          >
            <Server size={14} />
            <span>Бэкенд (backend-settings.json)</span>
          </button>
        </div>

        <div className="jira-view-switch" role="group" aria-label="Режим редактирования">
          <button
            type="button"
            className={`jira-view-switch__btn ${
              mode === 'form' ? 'jira-view-switch__btn--active' : ''
            }`}
            onClick={() => switchMode('form')}
          >
            <Sliders size={15} />
            <span>Форма</span>
          </button>
          <button
            type="button"
            className={`jira-view-switch__btn ${
              mode === 'json' ? 'jira-view-switch__btn--active' : ''
            }`}
            onClick={() => switchMode('json')}
          >
            <Code2 size={15} />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* ==================== FRONTEND CONFIG TAB ==================== */}
      {tab === 'frontend' && (
        <>
          <div className="jira-card settings-banner">
            <div className="settings-banner__info">
              <div className="settings-banner__title-row">
                <FileJson size={18} />
                <strong>Конфигурация фронтенда</strong>
                <span
                  className={`settings-sync-badge ${
                    meta.frontendConfigSource === 'config.json'
                      ? 'settings-sync-badge--ok'
                      : 'settings-sync-badge--local'
                  }`}
                >
                  {meta.frontendConfigSource === 'config.json' ? (
                    <>
                      <CheckCircle2 size={13} /> Загружено из /config.json
                    </>
                  ) : meta.frontendConfigSource === 'local-override' ? (
                    <>
                      <AlertCircle size={13} /> Локальное переопределение (браузер)
                    </>
                  ) : (
                    <>
                      <AlertCircle size={13} /> Значения по умолчанию
                    </>
                  )}
                </span>
              </div>
              <div className="settings-banner__meta">
                <span>
                  Файл: <code>/config.json</code> (в IIS: <code>wwwroot\config.json</code>)
                </span>
                <span>·</span>
                <span>Загружено: {formattedFrontendLoaded}</span>
              </div>
              <p className="settings-banner__hint">
                Меняйте параметры на лету для текущей сессии или отредактируйте <code>config.json</code>{' '}
                в папке фронтенда в IIS без пересборки проекта.
              </p>
            </div>

            <div className="settings-banner__actions">
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void handleReloadFrontendConfig()}
                disabled={feReloading}
                title="Сбросить локальные правки и перечитать /config.json"
              >
                <RefreshCw size={15} className={feReloading ? 'jira-spin' : ''} />
                <span>Из config.json</span>
              </button>

              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={handleDownloadFrontendConfig}
                title="Скачать config.json для деплоя в IIS"
              >
                <Download size={15} />
                <span>Скачать JSON</span>
              </button>

              <button
                type="button"
                className="jira-btn jira-btn--primary"
                onClick={handleApplyFrontend}
                disabled={!isFeDirty}
              >
                <Save size={15} />
                <span>Применить на лету</span>
              </button>
            </div>
          </div>

          {mode === 'json' ? (
            <div className="jira-card settings-json-card">
              <div className="settings-section-header">
                <Code2 size={18} />
                <div>
                  <h2>JSON-конфигурация фронтенда (config.json)</h2>
                  <p>Отредактируйте JSON и нажмите «Применить на лету» или «Скачать JSON».</p>
                </div>
              </div>

              <textarea
                className="jira-input settings-json-editor"
                value={feJson}
                onChange={(e) => {
                  setFeJson(e.target.value);
                  if (feJsonError) setFeJsonError(null);
                }}
                spellCheck={false}
              />

              {feJsonError && (
                <div className="jira-inline-error" role="alert">
                  <AlertCircle size={15} />
                  <span>{feJsonError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="settings-grid">
              <section className="jira-card settings-card">
                <div className="settings-section-header">
                  <Globe size={18} />
                  <div>
                    <h2>Подключения (Endpoints)</h2>
                    <p>Адреса сервисов. Переключаются мгновенно без перезагрузки страницы.</p>
                  </div>
                </div>

                <div className="settings-fields">
                  <label className="settings-field">
                    <span className="settings-field__label">Backend API URL</span>
                    <input
                      type="url"
                      className="jira-input"
                      value={feDraft.endpoints.apiBaseUrl}
                      onChange={(e) =>
                        setFeDraft((prev) => ({
                          ...prev,
                          endpoints: { ...prev.endpoints, apiBaseUrl: e.target.value },
                        }))
                      }
                      placeholder="http://localhost:5181"
                    />
                    <span className="settings-field__help">
                      Базовый URL бэкенда для задач, тегов, документации и настроек сервера.
                    </span>
                  </label>

                  <label className="settings-field">
                    <span className="settings-field__label">MockServer URL</span>
                    <input
                      type="url"
                      className="jira-input"
                      value={feDraft.endpoints.mockServerUrl}
                      onChange={(e) =>
                        setFeDraft((prev) => ({
                          ...prev,
                          endpoints: { ...prev.endpoints, mockServerUrl: e.target.value },
                        }))
                      }
                      placeholder="http://localhost:1080"
                    />
                    <span className="settings-field__help">
                      URL запущенного экземпляра MockServer.
                    </span>
                  </label>
                </div>
              </section>

              <section className="jira-card settings-card">
                <div className="settings-section-header">
                  <Sliders size={18} />
                  <div>
                    <h2>Приложение и интерфейс</h2>
                    <p>Название проекта, стартовый раздел и поведение UI.</p>
                  </div>
                </div>

                <div className="settings-fields">
                  <label className="settings-field">
                    <span className="settings-field__label">Название проекта</span>
                    <input
                      type="text"
                      className="jira-input"
                      value={feDraft.app.projectName}
                      onChange={(e) =>
                        setFeDraft((prev) => ({
                          ...prev,
                          app: { ...prev.app, projectName: e.target.value },
                        }))
                      }
                      placeholder="MCF Community"
                    />
                  </label>

                  <label className="settings-field">
                    <span className="settings-field__label">Подзаголовок проекта</span>
                    <input
                      type="text"
                      className="jira-input"
                      value={feDraft.app.projectSubtitle}
                      onChange={(e) =>
                        setFeDraft((prev) => ({
                          ...prev,
                          app: { ...prev.app, projectSubtitle: e.target.value },
                        }))
                      }
                      placeholder="Software project"
                    />
                  </label>

                  <div className="settings-fields-row">
                    <label className="settings-field">
                      <span className="settings-field__label">Стартовый раздел</span>
                      <select
                        className="jira-input jira-select"
                        value={feDraft.app.defaultSection}
                        onChange={(e) =>
                          setFeDraft((prev) => ({
                            ...prev,
                            app: {
                              ...prev.app,
                              defaultSection: e.target.value as DefaultSectionOption,
                            },
                          }))
                        }
                      >
                        <option value="kanban">Канбан-доска</option>
                        <option value="tasks">Список задач</option>
                        <option value="docs">Документация</option>
                        <option value="tags">Теги задач</option>
                      </select>
                    </label>

                    <label className="settings-field">
                      <span className="settings-field__label">Показ уведомлений (мс)</span>
                      <input
                        type="number"
                        min={500}
                        max={30000}
                        step={100}
                        className="jira-input"
                        value={feDraft.app.toastDurationMs}
                        onChange={(e) =>
                          setFeDraft((prev) => ({
                            ...prev,
                            app: { ...prev.app, toastDurationMs: Number(e.target.value) || 3600 },
                          }))
                        }
                      />
                    </label>
                  </div>

                  <label className="settings-field">
                    <span className="settings-field__label">
                      Автообновление данных (секунд, 0 = выкл)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={3600}
                      step={5}
                      className="jira-input"
                      value={feDraft.app.autoRefreshIntervalSec}
                      onChange={(e) =>
                        setFeDraft((prev) => ({
                          ...prev,
                          app: {
                            ...prev.app,
                            autoRefreshIntervalSec: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                    />
                  </label>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {/* ==================== BACKEND CONFIG TAB ==================== */}
      {tab === 'backend' && (
        <>
          <div className="jira-card settings-banner">
            <div className="settings-banner__info">
              <div className="settings-banner__title-row">
                <Server size={18} />
                <strong>Конфигурация бэкенда (Hot-Reload)</strong>
                <span
                  className={`settings-sync-badge ${
                    meta.syncedWithBackend
                      ? 'settings-sync-badge--ok'
                      : 'settings-sync-badge--local'
                  }`}
                >
                  {meta.syncedWithBackend ? (
                    <>
                      <CheckCircle2 size={13} /> Синхронизировано с сервером
                    </>
                  ) : (
                    <>
                      <AlertCircle size={13} /> Нет связи с API
                    </>
                  )}
                </span>
              </div>
              <div className="settings-banner__meta">
                <span>
                  Файл: <code>{meta.backendFilePath ?? 'backend-settings.json'}</code>
                </span>
                <span>·</span>
                <span>Обновлено: {formattedBackendLoaded}</span>
              </div>
              <p className="settings-banner__hint">
                Бэкенд отслеживает <code>backend-settings.json</code> (или путь из{' '}
                <code>MCF_SETTINGS_PATH</code>) и применяет правки мгновенно без перезапуска IIS.
              </p>
            </div>

            <div className="settings-banner__actions">
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void handleReloadBackend()}
                disabled={beReloading}
                title="Перечитать backend-settings.json с диска"
              >
                <RefreshCw size={15} className={beReloading ? 'jira-spin' : ''} />
                <span>Из файла</span>
              </button>

              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void handleResetBackend()}
                disabled={beResetting}
              >
                <RotateCcw size={15} />
                <span>Сбросить</span>
              </button>

              <button
                type="button"
                className="jira-btn jira-btn--primary"
                onClick={() => void handleSaveBackend()}
                disabled={beSaving || !isBeDirty}
              >
                <Save size={15} />
                <span>{beSaving ? 'Сохранение...' : 'Сохранить в файл'}</span>
              </button>
            </div>
          </div>

          {beError && (
            <div className="jira-alert-banner" role="alert">
              <AlertCircle size={18} />
              <div className="jira-alert-banner__content">
                <strong>Ошибка синхронизации с бэкендом</strong>
                <span>{beError}</span>
              </div>
              <button
                type="button"
                className="jira-btn jira-btn--subtle"
                onClick={() => void handleReloadBackend()}
              >
                Повторить
              </button>
            </div>
          )}

          {mode === 'json' ? (
            <div className="jira-card settings-json-card">
              <div className="settings-section-header">
                <Code2 size={18} />
                <div>
                  <h2>JSON-конфигурация бэкенда (backend-settings.json)</h2>
                  <p>Отредактируйте JSON и нажмите «Сохранить в файл».</p>
                </div>
              </div>

              <textarea
                className="jira-input settings-json-editor"
                value={beJson}
                onChange={(e) => {
                  setBeJson(e.target.value);
                  if (beJsonError) setBeJsonError(null);
                }}
                spellCheck={false}
              />

              {beJsonError && (
                <div className="jira-inline-error" role="alert">
                  <AlertCircle size={15} />
                  <span>{beJsonError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="settings-grid">
              <section className="jira-card settings-card">
                <div className="settings-section-header">
                  <HardDrive size={18} />
                  <div>
                    <h2>Хранилище и вложения</h2>
                    <p>Применяется сервером сразу для всех новых загрузок и скачиваний.</p>
                  </div>
                </div>

                <div className="settings-fields">
                  <label className="settings-field">
                    <span className="settings-field__label">
                      <FolderOpen size={14} /> Путь к папке вложений
                    </span>
                    <input
                      type="text"
                      className="jira-input"
                      value={beDraft.storage.attachmentsPath}
                      onChange={(e) =>
                        setBeDraft((prev) => ({
                          ...prev,
                          storage: { ...prev.storage, attachmentsPath: e.target.value },
                        }))
                      }
                      placeholder="%USERPROFILE%/Desktop/DB/Attachments"
                    />
                    <span className="settings-field__help">
                      Абсолютный путь или путь относительно папки с{' '}
                      <code>backend-settings.json</code>.
                    </span>
                  </label>

                  <label className="settings-field">
                    <span className="settings-field__label">Макс. размер вложения (МБ)</span>
                    <input
                      type="number"
                      min={1}
                      max={1024}
                      className="jira-input"
                      value={beDraft.storage.maxAttachmentSizeMb}
                      onChange={(e) =>
                        setBeDraft((prev) => ({
                          ...prev,
                          storage: {
                            ...prev.storage,
                            maxAttachmentSizeMb: Math.max(1, Number(e.target.value) || 25),
                          },
                        }))
                      }
                    />
                  </label>
                </div>
              </section>

              <section className="jira-card settings-card">
                <div className="settings-section-header">
                  <Database size={18} />
                  <div>
                    <h2>База данных (SQLite)</h2>
                    <p>
                      Строка подключения используется на каждый запрос; при смене файла миграции
                      применяются автоматически.
                    </p>
                  </div>
                </div>

                <div className="settings-fields">
                  <label className="settings-field">
                    <span className="settings-field__label">Connection String</span>
                    <input
                      type="text"
                      className="jira-input"
                      value={beDraft.database.connectionString}
                      onChange={(e) =>
                        setBeDraft((prev) => ({
                          ...prev,
                          database: { ...prev.database, connectionString: e.target.value },
                        }))
                      }
                      placeholder="Data Source=%USERPROFILE%/Desktop/DB/McfCommunityDb.db"
                    />
                    <span className="settings-field__help">
                      Поддерживаются переменные окружения и абсолютные пути (для IIS рекомендуем
                      явный путь, например <code>C:/Data/McfCommunity/McfCommunityDb.db</code>).
                    </span>
                  </label>
                </div>
              </section>

              <section className="jira-card settings-card settings-card--full">
                <div className="settings-section-header">
                  <Shield size={18} />
                  <div>
                    <h2>CORS — Разрешённые Origins</h2>
                    <p>
                      Список доменов фронтенда, которым разрешены запросы к API. Применяется
                      мгновенно без перезапуска сервера.
                    </p>
                  </div>
                </div>

                <div className="settings-origins-add">
                  <input
                    type="text"
                    className="jira-input"
                    value={newOrigin}
                    onChange={(e) => setNewOrigin(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddOrigin();
                      }
                    }}
                    placeholder="Например: https://mcf.company.local или *"
                  />
                  <button
                    type="button"
                    className="jira-btn jira-btn--subtle"
                    onClick={handleAddOrigin}
                    disabled={!newOrigin.trim()}
                  >
                    <Plus size={15} />
                    <span>Добавить</span>
                  </button>
                </div>

                <div className="settings-origins-list">
                  {beDraft.cors.allowedOrigins.length === 0 ? (
                    <span className="settings-field__help">Нет разрешённых Origins.</span>
                  ) : (
                    beDraft.cors.allowedOrigins.map((origin) => (
                      <span key={origin} className="settings-origin-chip">
                        <code>{origin}</code>
                        <button
                          type="button"
                          onClick={() => handleRemoveOrigin(origin)}
                          aria-label={`Удалить ${origin}`}
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
