import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Code2,
  Plus,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import {
  generateUuid,
  getExpectationKind,
  type MockActionKind,
  type MockDelay,
  type MockServerExpectation,
} from '../../api/mockServerApi';

interface KeyValueItem {
  id: string;
  key: string;
  value: string;
}

type BodyMatchMode = 'none' | 'STRING' | 'JSON' | 'REGEX' | 'SUBSTRING';
type MockSubMode = 'response' | 'error';
type ForwardSubMode = 'simple' | 'override';
type CallbackSubMode = 'template' | 'object' | 'class';
type CallbackTarget = 'response' | 'forward';

interface ExpectationModalProps {
  isOpen: boolean;
  editing: MockServerExpectation | null;
  prefill?: { method?: string; path?: string; kind?: MockActionKind } | null;
  onClose: () => void;
  onSave: (expectation: MockServerExpectation) => Promise<void>;
}

const HTTP_METHODS = ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'];
const STATUS_PRESETS = [200, 201, 204, 400, 401, 403, 404, 409, 500, 503];

const VELOCITY_ECHO_TEMPLATE = `{
  'statusCode': 200,
  'headers': {
    'Content-Type': ['application/json']
  },
  'body': '{ "callback": "velocity", "method": "$!request.method", "path": "$!request.path" }'
}`;

const MUSTACHE_ECHO_TEMPLATE = `{
  "statusCode": 200,
  "headers": {
    "Content-Type": ["application/json"]
  },
  "body": "{ \\"callback\\": \\"mustache\\", \\"method\\": \\"{{ request.method }}\\", \\"path\\": \\"{{ request.path }}\\" }"
}`;

const VELOCITY_FORWARD_TEMPLATE = `{
  'path': '$!request.path',
  'socketAddress': {
    'host': 'host.docker.internal',
    'port': 5181,
    'scheme': 'HTTP'
  }
}`;

function recordToKv(map?: unknown): KeyValueItem[] {
  if (!map) return [];
  const items: KeyValueItem[] = [];

  if (Array.isArray(map)) {
    for (const entry of map) {
      if (entry && typeof entry === 'object' && 'name' in entry) {
        const name = String((entry as { name: unknown }).name ?? '');
        const rawVals = (entry as { values?: unknown }).values;
        const vals = Array.isArray(rawVals) ? rawVals : rawVals !== undefined ? [rawVals] : [''];
        for (const v of vals) {
          items.push({ id: `${name}-${Math.random().toString(36).slice(2)}`, key: name, value: String(v ?? '') });
        }
      }
    }
    return items;
  }

  if (typeof map === 'object') {
    for (const [key, rawValues] of Object.entries(map as Record<string, unknown>)) {
      const values = Array.isArray(rawValues)
        ? rawValues
        : rawValues !== undefined && rawValues !== null
          ? [rawValues]
          : [];
      for (const value of values) {
        items.push({
          id: `${key}-${Math.random().toString(36).slice(2)}`,
          key,
          value: String(value ?? ''),
        });
      }
    }
  }

  return items;
}

function kvToRecord(items: KeyValueItem[]): Record<string, string[]> | undefined {
  const map: Record<string, string[]> = {};
  for (const item of items) {
    const k = item.key.trim();
    if (!k) continue;
    if (!map[k]) map[k] = [];
    map[k].push(item.value);
  }
  return Object.keys(map).length > 0 ? map : undefined;
}

function stringifyBody(body: unknown): string {
  if (body === undefined || body === null) return '';
  if (typeof body === 'string') return body;
  if (typeof body === 'object' && 'json' in (body as Record<string, unknown>)) {
    const j = (body as { json: unknown }).json;
    return typeof j === 'string' ? j : JSON.stringify(j, null, 2);
  }
  if (typeof body === 'object' && 'string' in (body as Record<string, unknown>)) {
    return String((body as { string: unknown }).string ?? '');
  }
  return JSON.stringify(body, null, 2);
}

export function ExpectationModal({
  isOpen,
  editing,
  prefill,
  onClose,
  onSave,
}: ExpectationModalProps) {
  const [expId, setExpId] = useState('');
  const [priority, setPriority] = useState(0);
  const [unlimitedTimes, setUnlimitedTimes] = useState(true);
  const [remainingTimes, setRemainingTimes] = useState(1);

  // Request matcher
  const [method, setMethod] = useState('GET');
  const [path, setPath] = useState('/api/demo');
  const [queryParams, setQueryParams] = useState<KeyValueItem[]>([]);
  const [reqHeaders, setReqHeaders] = useState<KeyValueItem[]>([]);
  const [bodyMatchMode, setBodyMatchMode] = useState<BodyMatchMode>('none');
  const [bodyMatchValue, setBodyMatchValue] = useState('');
  const [jsonMatchType, setJsonMatchType] = useState<'ONLY_MATCHING_FIELDS' | 'STRICT'>(
    'ONLY_MATCHING_FIELDS',
  );

  // Action kind
  const [actionKind, setActionKind] = useState<MockActionKind>('mock');

  // Mock action
  const [mockSubMode, setMockSubMode] = useState<MockSubMode>('response');
  const [statusCode, setStatusCode] = useState(200);
  const [resHeaders, setResHeaders] = useState<KeyValueItem[]>([]);
  const [resBody, setResBody] = useState('{\n  "message": "Hello from MockServer"\n}');
  const [dropConnection, setDropConnection] = useState(true);

  // Forward action
  const [forwardSubMode, setForwardSubMode] = useState<ForwardSubMode>('simple');
  const [forwardHost, setForwardHost] = useState('host.docker.internal');
  const [forwardPort, setForwardPort] = useState(5181);
  const [forwardScheme, setForwardScheme] = useState<'HTTP' | 'HTTPS'>('HTTP');
  const [overrideReqPath, setOverrideReqPath] = useState('');
  const [overrideReqHeaders, setOverrideReqHeaders] = useState<KeyValueItem[]>([]);
  const [overrideResStatus, setOverrideResStatus] = useState('');
  const [overrideResBody, setOverrideResBody] = useState('');

  // Callback action
  const [callbackSubMode, setCallbackSubMode] = useState<CallbackSubMode>('template');
  const [callbackTarget, setCallbackTarget] = useState<CallbackTarget>('response');
  const [templateType, setTemplateType] = useState<'VELOCITY' | 'MUSTACHE'>('VELOCITY');
  const [templateCode, setTemplateCode] = useState(VELOCITY_ECHO_TEMPLATE);
  const [callbackClientId, setCallbackClientId] = useState('mcf-ws-client');
  const [callbackClass, setCallbackClass] = useState(
    'org.mockserver.mock.action.ExpectationResponseCallback',
  );

  // Common delay
  const [delayMs, setDelayMs] = useState(0);

  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSaving(false);
    setShowJsonPreview(false);

    if (editing) {
      setExpId(editing.id ?? generateUuid());
      setPriority(editing.priority ?? 0);
      const isUnlimited = editing.times?.unlimited ?? editing.times?.remainingTimes === undefined;
      setUnlimitedTimes(isUnlimited);
      setRemainingTimes(editing.times?.remainingTimes ?? 1);

      setMethod(editing.httpRequest.method || 'ANY');
      setPath(editing.httpRequest.path || '/');
      setQueryParams(recordToKv(editing.httpRequest.queryStringParameters));
      setReqHeaders(recordToKv(editing.httpRequest.headers));

      const rawReqBody = editing.httpRequest.body;
      if (!rawReqBody) {
        setBodyMatchMode('none');
        setBodyMatchValue('');
      } else if (typeof rawReqBody === 'string') {
        setBodyMatchMode('STRING');
        setBodyMatchValue(rawReqBody);
      } else if (typeof rawReqBody === 'object') {
        const b = rawReqBody as Record<string, unknown>;
        if (b.type === 'JSON') {
          setBodyMatchMode('JSON');
          setBodyMatchValue(stringifyBody(b.json));
          setJsonMatchType(
            b.matchType === 'STRICT' ? 'STRICT' : 'ONLY_MATCHING_FIELDS',
          );
        } else if (b.type === 'REGEX') {
          setBodyMatchMode('REGEX');
          setBodyMatchValue(String(b.regex ?? ''));
        } else if (b.type === 'STRING') {
          setBodyMatchMode(b.subString ? 'SUBSTRING' : 'STRING');
          setBodyMatchValue(String(b.string ?? ''));
        } else {
          setBodyMatchMode('STRING');
          setBodyMatchValue(stringifyBody(rawReqBody));
        }
      }

      const kind = getExpectationKind(editing);
      setActionKind(kind);

      const actionDelay =
        editing.httpResponse?.delay ??
        editing.httpError?.delay ??
        editing.httpForward?.delay ??
        editing.httpOverrideForwardedRequest?.delay ??
        editing.httpResponseTemplate?.delay ??
        editing.httpForwardTemplate?.delay ??
        editing.httpResponseObjectCallback?.delay ??
        editing.httpForwardObjectCallback?.delay ??
        editing.httpResponseClassCallback?.delay ??
        editing.httpForwardClassCallback?.delay;

      setDelayMs(
        actionDelay
          ? actionDelay.timeUnit === 'SECONDS'
            ? actionDelay.value * 1000
            : actionDelay.value
          : 0,
      );

      if (editing.httpResponse) {
        setMockSubMode('response');
        setStatusCode(editing.httpResponse.statusCode ?? 200);
        setResHeaders(recordToKv(editing.httpResponse.headers));
        setResBody(stringifyBody(editing.httpResponse.body));
      } else if (editing.httpError) {
        setMockSubMode('error');
        setDropConnection(editing.httpError.dropConnection ?? true);
      }

      if (editing.httpForward) {
        setForwardSubMode('simple');
        setForwardHost(editing.httpForward.host);
        setForwardPort(editing.httpForward.port);
        setForwardScheme(editing.httpForward.scheme);
      } else if (editing.httpOverrideForwardedRequest) {
        setForwardSubMode('override');
        const addr = editing.httpOverrideForwardedRequest.httpRequest?.socketAddress;
        setForwardHost(addr?.host ?? 'host.docker.internal');
        setForwardPort(addr?.port ?? 5181);
        setForwardScheme(addr?.scheme ?? 'HTTP');
        setOverrideReqPath(editing.httpOverrideForwardedRequest.httpRequest?.path ?? '');
        setOverrideReqHeaders(recordToKv(editing.httpOverrideForwardedRequest.httpRequest?.headers));
        setOverrideResStatus(
          editing.httpOverrideForwardedRequest.httpResponse?.statusCode
            ? String(editing.httpOverrideForwardedRequest.httpResponse.statusCode)
            : '',
        );
        setOverrideResBody(stringifyBody(editing.httpOverrideForwardedRequest.httpResponse?.body));
      }

      if (editing.httpResponseTemplate || editing.httpForwardTemplate) {
        setCallbackSubMode('template');
        const tpl = editing.httpResponseTemplate ?? editing.httpForwardTemplate!;
        setCallbackTarget(editing.httpResponseTemplate ? 'response' : 'forward');
        setTemplateType(tpl.templateType);
        setTemplateCode(tpl.template);
      } else if (editing.httpResponseObjectCallback || editing.httpForwardObjectCallback) {
        setCallbackSubMode('object');
        const cb = editing.httpResponseObjectCallback ?? editing.httpForwardObjectCallback!;
        setCallbackTarget(editing.httpResponseObjectCallback ? 'response' : 'forward');
        setCallbackClientId(cb.clientId);
      } else if (editing.httpResponseClassCallback || editing.httpForwardClassCallback) {
        setCallbackSubMode('class');
        const cb = editing.httpResponseClassCallback ?? editing.httpForwardClassCallback!;
        setCallbackTarget(editing.httpResponseClassCallback ? 'response' : 'forward');
        setCallbackClass(cb.callbackClass);
      }
    } else {
      setExpId(generateUuid());
      setPriority(0);
      setUnlimitedTimes(true);
      setRemainingTimes(1);

      setMethod(prefill?.method || 'GET');
      setPath(prefill?.path || '/api/mock-demo');
      setQueryParams([]);
      setReqHeaders([]);
      setBodyMatchMode('none');
      setBodyMatchValue('');
      setJsonMatchType('ONLY_MATCHING_FIELDS');

      setActionKind(prefill?.kind || 'mock');
      setMockSubMode('response');
      setStatusCode(200);
      setResHeaders([{ id: 'ct-1', key: 'Content-Type', value: 'application/json' }]);
      setResBody('{\n  "status": "ok",\n  "source": "MCF MockServer"\n}');
      setDropConnection(true);

      setForwardSubMode('simple');
      setForwardHost('host.docker.internal');
      setForwardPort(5181);
      setForwardScheme('HTTP');
      setOverrideReqPath('');
      setOverrideReqHeaders([]);
      setOverrideResStatus('');
      setOverrideResBody('');

      setCallbackSubMode('template');
      setCallbackTarget('response');
      setTemplateType('VELOCITY');
      setTemplateCode(VELOCITY_ECHO_TEMPLATE);
      setCallbackClientId('mcf-ws-client');
      setCallbackClass('org.mockserver.mock.action.ExpectationResponseCallback');
      setDelayMs(0);
    }
  }, [isOpen, editing, prefill]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  const builtExpectation = useMemo<MockServerExpectation>(() => {
    const httpRequest: MockServerExpectation['httpRequest'] = {};
    if (method && method !== 'ANY') httpRequest.method = method;
    if (path.trim()) httpRequest.path = path.trim();

    const qs = kvToRecord(queryParams);
    if (qs) httpRequest.queryStringParameters = qs;

    const rh = kvToRecord(reqHeaders);
    if (rh) httpRequest.headers = rh;

    if (bodyMatchMode !== 'none' && bodyMatchValue.trim()) {
      if (bodyMatchMode === 'JSON') {
        httpRequest.body = {
          type: 'JSON',
          json: bodyMatchValue,
          matchType: jsonMatchType,
        };
      } else if (bodyMatchMode === 'REGEX') {
        httpRequest.body = { type: 'REGEX', regex: bodyMatchValue };
      } else if (bodyMatchMode === 'SUBSTRING') {
        httpRequest.body = { type: 'STRING', string: bodyMatchValue, subString: true };
      } else {
        httpRequest.body = { type: 'STRING', string: bodyMatchValue };
      }
    }

    const delay: MockDelay | undefined =
      delayMs > 0 ? { timeUnit: 'MILLISECONDS', value: delayMs } : undefined;

    const exp: MockServerExpectation = {
      id: expId.trim() || undefined,
      priority,
      httpRequest,
      times: unlimitedTimes
        ? { unlimited: true }
        : { remainingTimes: Math.max(1, remainingTimes), unlimited: false },
    };

    if (actionKind === 'mock') {
      if (mockSubMode === 'error') {
        exp.httpError = {
          dropConnection,
          ...(delay ? { delay } : {}),
        };
      } else {
        const headers = kvToRecord(resHeaders);
        exp.httpResponse = {
          statusCode,
          ...(headers ? { headers } : {}),
          ...(resBody !== '' ? { body: resBody } : {}),
          ...(delay ? { delay } : {}),
        };
      }
    } else if (actionKind === 'forward') {
      if (forwardSubMode === 'simple') {
        exp.httpForward = {
          host: forwardHost.trim() || 'host.docker.internal',
          port: Number(forwardPort) || 80,
          scheme: forwardScheme,
          ...(delay ? { delay } : {}),
        };
      } else {
        const ovHeaders = kvToRecord(overrideReqHeaders);
        const ovRes: NonNullable<MockServerExpectation['httpOverrideForwardedRequest']>['httpResponse'] =
          {};
        if (overrideResStatus.trim()) ovRes.statusCode = Number(overrideResStatus);
        if (overrideResBody.trim()) ovRes.body = overrideResBody;

        exp.httpOverrideForwardedRequest = {
          httpRequest: {
            ...(overrideReqPath.trim() ? { path: overrideReqPath.trim() } : {}),
            ...(ovHeaders ? { headers: ovHeaders } : {}),
            socketAddress: {
              host: forwardHost.trim() || 'host.docker.internal',
              port: Number(forwardPort) || 80,
              scheme: forwardScheme,
            },
          },
          ...(Object.keys(ovRes).length > 0 ? { httpResponse: ovRes } : {}),
          ...(delay ? { delay } : {}),
        };
      }
    } else {
      // Callback
      if (callbackSubMode === 'template') {
        const tpl = {
          templateType,
          template: templateCode,
          ...(delay ? { delay } : {}),
        };
        if (callbackTarget === 'response') exp.httpResponseTemplate = tpl;
        else exp.httpForwardTemplate = tpl;
      } else if (callbackSubMode === 'object') {
        const obj = {
          clientId: callbackClientId.trim() || 'mcf-ws-client',
          ...(delay ? { delay } : {}),
        };
        if (callbackTarget === 'response') exp.httpResponseObjectCallback = obj;
        else exp.httpForwardObjectCallback = obj;
      } else {
        const cls = {
          callbackClass: callbackClass.trim(),
          ...(delay ? { delay } : {}),
        };
        if (callbackTarget === 'response') exp.httpResponseClassCallback = cls;
        else exp.httpForwardClassCallback = cls;
      }
    }

    return exp;
  }, [
    expId,
    priority,
    unlimitedTimes,
    remainingTimes,
    method,
    path,
    queryParams,
    reqHeaders,
    bodyMatchMode,
    bodyMatchValue,
    jsonMatchType,
    delayMs,
    actionKind,
    mockSubMode,
    statusCode,
    resHeaders,
    resBody,
    dropConnection,
    forwardSubMode,
    forwardHost,
    forwardPort,
    forwardScheme,
    overrideReqPath,
    overrideReqHeaders,
    overrideResStatus,
    overrideResBody,
    callbackSubMode,
    callbackTarget,
    templateType,
    templateCode,
    callbackClientId,
    callbackClass,
  ]);

  if (!isOpen) return null;

  const formatResponseJson = () => {
    try {
      setResBody(JSON.stringify(JSON.parse(resBody), null, 2));
      setError(null);
    } catch {
      setError('Тело ответа не является валидным JSON.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!path.trim()) {
      setError('Укажите путь запроса (например, /api/users).');
      return;
    }

    if (actionKind === 'forward' && !forwardHost.trim()) {
      setError('Укажите целевой host для Forward.');
      return;
    }

    if (actionKind === 'callback') {
      if (callbackSubMode === 'template' && !templateCode.trim()) {
        setError('Введите шаблон Callback.');
        return;
      }
      if (callbackSubMode === 'object' && !callbackClientId.trim()) {
        setError('Укажите clientId для Object Callback.');
        return;
      }
      if (callbackSubMode === 'class' && !callbackClass.trim()) {
        setError('Укажите имя Java-класса для Class Callback.');
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(builtExpectation);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить expectation.');
    } finally {
      setSaving(false);
    }
  };

  const renderKvEditor = (
    label: string,
    items: KeyValueItem[],
    setter: React.Dispatch<React.SetStateAction<KeyValueItem[]>>,
    keyPlaceholder: string,
    valPlaceholder: string,
  ) => (
    <div className="ms-kv-section">
      <div className="ms-kv-section__head">
        <span className="jira-field__label">{label}</span>
        <button
          type="button"
          className="jira-btn jira-btn--subtle ms-btn-xs"
          onClick={() =>
            setter((prev) => [
              ...prev,
              { id: `${Date.now()}-${Math.random()}`, key: '', value: '' },
            ])
          }
        >
          <Plus size={13} />
          <span>Добавить</span>
        </button>
      </div>
      {items.length > 0 && (
        <div className="ms-kv-list">
          {items.map((item) => (
            <div key={item.id} className="ms-kv-row">
              <input
                type="text"
                className="jira-input jira-input--sm"
                placeholder={keyPlaceholder}
                value={item.key}
                onChange={(e) =>
                  setter((prev) =>
                    prev.map((x) => (x.id === item.id ? { ...x, key: e.target.value } : x)),
                  )
                }
              />
              <input
                type="text"
                className="jira-input jira-input--sm"
                placeholder={valPlaceholder}
                value={item.value}
                onChange={(e) =>
                  setter((prev) =>
                    prev.map((x) => (x.id === item.id ? { ...x, value: e.target.value } : x)),
                  )
                }
              />
              <button
                type="button"
                className="jira-icon-btn jira-icon-btn--danger jira-icon-btn--xs"
                onClick={() => setter((prev) => prev.filter((x) => x.id !== item.id))}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="jira-modal-backdrop" onMouseDown={() => !saving && onClose()}>
      <div
        className="jira-modal jira-modal--xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ms-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="jira-modal__header">
          <h2 id="ms-modal-title">
            {editing ? 'Редактировать Expectation' : 'Создать Expectation в MockServer'}
          </h2>
          <div className="ms-modal-header-right">
            <button
              type="button"
              className={`jira-btn jira-btn--subtle ${showJsonPreview ? 'ms-btn-active' : ''}`}
              onClick={() => setShowJsonPreview((v) => !v)}
            >
              <Code2 size={14} />
              <span>JSON</span>
            </button>
            <button
              type="button"
              className="jira-icon-btn"
              onClick={onClose}
              disabled={saving}
              aria-label="Закрыть"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="jira-task-form">
          <div className="jira-modal__body jira-modal__body--scroll">
            {error && (
              <div className="jira-alert-banner jira-alert-banner--compact" role="alert">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Request Matcher */}
            <section className="ms-section-box">
              <div className="ms-section-box__title">1. Условие совпадения запроса (httpRequest)</div>

              <div className="ms-request-line">
                <select
                  className="jira-input jira-select ms-method-select"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {HTTP_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  className="jira-input"
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                  placeholder="/api/users/.*"
                />
              </div>

              <div className="ms-meta-grid">
                <label className="jira-field">
                  <span className="jira-field__label">ID правила</span>
                  <input
                    type="text"
                    className="jira-input jira-input--sm"
                    value={expId}
                    onChange={(e) => setExpId(e.target.value)}
                  />
                </label>

                <label className="jira-field">
                  <span className="jira-field__label">Приоритет</span>
                  <input
                    type="number"
                    className="jira-input jira-input--sm"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                  />
                </label>

                <div className="jira-field">
                  <span className="jira-field__label">Срабатываний</span>
                  <div className="ms-times-row">
                    <label className="ms-checkbox">
                      <input
                        type="checkbox"
                        checked={unlimitedTimes}
                        onChange={(e) => setUnlimitedTimes(e.target.checked)}
                      />
                      <span>Без лимита</span>
                    </label>
                    {!unlimitedTimes && (
                      <input
                        type="number"
                        min={1}
                        className="jira-input jira-input--sm ms-times-input"
                        value={remainingTimes}
                        onChange={(e) => setRemainingTimes(Number(e.target.value))}
                      />
                    )}
                  </div>
                </div>
              </div>

              {renderKvEditor(
                'Query-параметры',
                queryParams,
                setQueryParams,
                'page',
                '1',
              )}

              {renderKvEditor(
                'Заголовки запроса',
                reqHeaders,
                setReqHeaders,
                'Authorization',
                'Bearer .*',
              )}

              <div className="ms-body-matcher">
                <div className="ms-kv-section__head">
                  <span className="jira-field__label">Проверка тела запроса (Body Matcher)</span>
                  <select
                    className="jira-input jira-input--sm jira-select ms-body-mode-select"
                    value={bodyMatchMode}
                    onChange={(e) => setBodyMatchMode(e.target.value as BodyMatchMode)}
                  >
                    <option value="none">Не проверять</option>
                    <option value="JSON">JSON</option>
                    <option value="STRING">Точное совпадение (String)</option>
                    <option value="SUBSTRING">Содержит подстроку</option>
                    <option value="REGEX">Регулярное выражение (Regex)</option>
                  </select>
                </div>

                {bodyMatchMode !== 'none' && (
                  <div className="ms-body-matcher__inputs">
                    {bodyMatchMode === 'JSON' && (
                      <select
                        className="jira-input jira-input--sm jira-select"
                        value={jsonMatchType}
                        onChange={(e) =>
                          setJsonMatchType(
                            e.target.value as 'ONLY_MATCHING_FIELDS' | 'STRICT',
                          )
                        }
                      >
                        <option value="ONLY_MATCHING_FIELDS">
                          ONLY_MATCHING_FIELDS (частичное совпадение JSON)
                        </option>
                        <option value="STRICT">STRICT (строгое совпадение JSON)</option>
                      </select>
                    )}
                    <textarea
                      className="jira-textarea ms-mono-textarea"
                      rows={3}
                      value={bodyMatchValue}
                      onChange={(e) => setBodyMatchValue(e.target.value)}
                      placeholder={
                        bodyMatchMode === 'JSON' ? '{"role": "admin"}' : 'Ожидаемое тело запроса'
                      }
                    />
                  </div>
                )}
              </div>
            </section>

            {/* 2. Action Type Selector: Mock | Forward | Callback */}
            <section className="ms-section-box">
              <div className="ms-section-box__title">2. Действие MockServer</div>

              <div className="ms-kind-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={actionKind === 'mock'}
                  className={`ms-kind-tab ${actionKind === 'mock' ? 'ms-kind-tab--active' : ''}`}
                  onClick={() => setActionKind('mock')}
                >
                  <Sparkles size={15} />
                  <span>Мок (Response / Error)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={actionKind === 'forward'}
                  className={`ms-kind-tab ${actionKind === 'forward' ? 'ms-kind-tab--active' : ''}`}
                  onClick={() => setActionKind('forward')}
                >
                  <ArrowRightLeft size={15} />
                  <span>Forward (Прокси)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={actionKind === 'callback'}
                  className={`ms-kind-tab ${actionKind === 'callback' ? 'ms-kind-tab--active' : ''}`}
                  onClick={() => setActionKind('callback')}
                >
                  <Webhook size={15} />
                  <span>Callback (Динамический)</span>
                </button>
              </div>

              {/* MOCK TAB */}
              {actionKind === 'mock' && (
                <div className="ms-action-panel">
                  <div className="ms-submode-row">
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        mockSubMode === 'response' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setMockSubMode('response')}
                    >
                      HTTP Response (httpResponse)
                    </button>
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        mockSubMode === 'error' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setMockSubMode('error')}
                    >
                      Симуляция обрыва (httpError)
                    </button>
                  </div>

                  {mockSubMode === 'response' ? (
                    <>
                      <div className="ms-status-row">
                        <label className="jira-field ms-status-input">
                          <span className="jira-field__label">HTTP Status Code</span>
                          <input
                            type="number"
                            className="jira-input jira-input--sm"
                            value={statusCode}
                            onChange={(e) => setStatusCode(Number(e.target.value))}
                          />
                        </label>
                        <div className="ms-status-presets">
                          {STATUS_PRESETS.map((code) => (
                            <button
                              key={code}
                              type="button"
                              className={`ms-code-chip ${
                                statusCode === code ? 'ms-code-chip--active' : ''
                              }`}
                              onClick={() => setStatusCode(code)}
                            >
                              {code}
                            </button>
                          ))}
                        </div>
                      </div>

                      {renderKvEditor(
                        'Заголовки ответа',
                        resHeaders,
                        setResHeaders,
                        'Content-Type',
                        'application/json',
                      )}

                      <div className="jira-field">
                        <div className="ms-kv-section__head">
                          <span className="jira-field__label">Тело ответа (Body)</span>
                          <button
                            type="button"
                            className="jira-btn jira-btn--subtle ms-btn-xs"
                            onClick={formatResponseJson}
                          >
                            Форматировать JSON
                          </button>
                        </div>
                        <textarea
                          className="jira-textarea ms-mono-textarea"
                          rows={6}
                          value={resBody}
                          onChange={(e) => setResBody(e.target.value)}
                          placeholder='{"ok": true}'
                        />
                      </div>
                    </>
                  ) : (
                    <label className="ms-checkbox">
                      <input
                        type="checkbox"
                        checked={dropConnection}
                        onChange={(e) => setDropConnection(e.target.checked)}
                      />
                      <span>Разорвать TCP-соединение без ответа (dropConnection: true)</span>
                    </label>
                  )}
                </div>
              )}

              {/* FORWARD TAB */}
              {actionKind === 'forward' && (
                <div className="ms-action-panel">
                  <div className="ms-submode-row">
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        forwardSubMode === 'simple' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setForwardSubMode('simple')}
                    >
                      Прямой Forward (httpForward)
                    </button>
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        forwardSubMode === 'override' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setForwardSubMode('override')}
                    >
                      Forward с подменой (httpOverrideForwardedRequest)
                    </button>
                  </div>

                  <div className="ms-forward-grid">
                    <label className="jira-field">
                      <span className="jira-field__label">Scheme</span>
                      <select
                        className="jira-input jira-input--sm jira-select"
                        value={forwardScheme}
                        onChange={(e) => setForwardScheme(e.target.value as 'HTTP' | 'HTTPS')}
                      >
                        <option value="HTTP">HTTP</option>
                        <option value="HTTPS">HTTPS</option>
                      </select>
                    </label>

                    <label className="jira-field">
                      <span className="jira-field__label">Target Host *</span>
                      <input
                        type="text"
                        className="jira-input jira-input--sm"
                        value={forwardHost}
                        onChange={(e) => setForwardHost(e.target.value)}
                        placeholder="host.docker.internal"
                      />
                    </label>

                    <label className="jira-field">
                      <span className="jira-field__label">Port *</span>
                      <input
                        type="number"
                        className="jira-input jira-input--sm"
                        value={forwardPort}
                        onChange={(e) => setForwardPort(Number(e.target.value))}
                      />
                    </label>
                  </div>

                  <div className="ms-hint-strip">
                    <span>
                      Подсказка: <code>host.docker.internal:5181</code> перенаправляет запросы на
                      ваш локальный .NET backend.
                    </span>
                    <button
                      type="button"
                      className="jira-suggestion-chip"
                      onClick={() => {
                        setForwardScheme('HTTP');
                        setForwardHost('host.docker.internal');
                        setForwardPort(5181);
                      }}
                    >
                      Подставить локальный API
                    </button>
                  </div>

                  {forwardSubMode === 'override' && (
                    <div className="ms-override-box">
                      <label className="jira-field">
                        <span className="jira-field__label">
                          Перезаписать Path (опционально)
                        </span>
                        <input
                          type="text"
                          className="jira-input jira-input--sm"
                          value={overrideReqPath}
                          onChange={(e) => setOverrideReqPath(e.target.value)}
                          placeholder="/api/task-tags"
                        />
                      </label>

                      {renderKvEditor(
                        'Добавить/перезаписать заголовки запроса',
                        overrideReqHeaders,
                        setOverrideReqHeaders,
                        'X-Forwarded-By',
                        'MCF-MockServer',
                      )}

                      <div className="ms-override-res-grid">
                        <label className="jira-field">
                          <span className="jira-field__label">
                            Перезаписать статус ответа (опц.)
                          </span>
                          <input
                            type="number"
                            className="jira-input jira-input--sm"
                            value={overrideResStatus}
                            onChange={(e) => setOverrideResStatus(e.target.value)}
                            placeholder="200"
                          />
                        </label>
                        <label className="jira-field">
                          <span className="jira-field__label">
                            Перезаписать тело ответа (опц.)
                          </span>
                          <input
                            type="text"
                            className="jira-input jira-input--sm"
                            value={overrideResBody}
                            onChange={(e) => setOverrideResBody(e.target.value)}
                            placeholder='{"overridden": true}'
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CALLBACK TAB */}
              {actionKind === 'callback' && (
                <div className="ms-action-panel">
                  <div className="ms-submode-row">
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        callbackSubMode === 'template' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setCallbackSubMode('template')}
                    >
                      Template Callback (Velocity / Mustache)
                    </button>
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        callbackSubMode === 'object' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setCallbackSubMode('object')}
                    >
                      Object Callback (WebSocket)
                    </button>
                    <button
                      type="button"
                      className={`jira-filter-pill ${
                        callbackSubMode === 'class' ? 'jira-filter-pill--active' : ''
                      }`}
                      onClick={() => setCallbackSubMode('class')}
                    >
                      Class Callback (Java)
                    </button>
                  </div>

                  <div className="ms-meta-grid">
                    <label className="jira-field">
                      <span className="jira-field__label">Тип Callback</span>
                      <select
                        className="jira-input jira-input--sm jira-select"
                        value={callbackTarget}
                        onChange={(e) => setCallbackTarget(e.target.value as CallbackTarget)}
                      >
                        <option value="response">Response Callback (формирует ответ)</option>
                        <option value="forward">Forward Callback (формирует пересылку)</option>
                      </select>
                    </label>

                    {callbackSubMode === 'template' && (
                      <label className="jira-field">
                        <span className="jira-field__label">Движок шаблонов</span>
                        <select
                          className="jira-input jira-input--sm jira-select"
                          value={templateType}
                          onChange={(e) =>
                            setTemplateType(e.target.value as 'VELOCITY' | 'MUSTACHE')
                          }
                        >
                          <option value="VELOCITY">VELOCITY</option>
                          <option value="MUSTACHE">MUSTACHE</option>
                        </select>
                      </label>
                    )}
                  </div>

                  {callbackSubMode === 'template' && (
                    <div className="jira-field">
                      <div className="ms-kv-section__head">
                        <span className="jira-field__label">Код шаблона Callback</span>
                        <div className="ms-preset-chips">
                          <button
                            type="button"
                            className="jira-suggestion-chip"
                            onClick={() => {
                              setCallbackTarget('response');
                              setTemplateType('VELOCITY');
                              setTemplateCode(VELOCITY_ECHO_TEMPLATE);
                            }}
                          >
                            Echo (Velocity)
                          </button>
                          <button
                            type="button"
                            className="jira-suggestion-chip"
                            onClick={() => {
                              setCallbackTarget('response');
                              setTemplateType('MUSTACHE');
                              setTemplateCode(MUSTACHE_ECHO_TEMPLATE);
                            }}
                          >
                            Echo (Mustache)
                          </button>
                          <button
                            type="button"
                            className="jira-suggestion-chip"
                            onClick={() => {
                              setCallbackTarget('forward');
                              setTemplateType('VELOCITY');
                              setTemplateCode(VELOCITY_FORWARD_TEMPLATE);
                            }}
                          >
                            Forward (Velocity)
                          </button>
                        </div>
                      </div>
                      <textarea
                        className="jira-textarea ms-mono-textarea"
                        rows={7}
                        value={templateCode}
                        onChange={(e) => setTemplateCode(e.target.value)}
                      />
                    </div>
                  )}

                  {callbackSubMode === 'object' && (
                    <label className="jira-field">
                      <span className="jira-field__label">
                        WebSocket Client ID (clientId) *
                      </span>
                      <input
                        type="text"
                        className="jira-input jira-input--sm"
                        value={callbackClientId}
                        onChange={(e) => setCallbackClientId(e.target.value)}
                        placeholder="mcf-ws-client"
                      />
                      <span className="jira-muted-text">
                        MockServer перешлёт совпавший запрос подключённому WebSocket-клиенту с этим
                        clientId (<code>httpResponseObjectCallback</code> /{' '}
                        <code>httpForwardObjectCallback</code>).
                      </span>
                    </label>
                  )}

                  {callbackSubMode === 'class' && (
                    <label className="jira-field">
                      <span className="jira-field__label">
                        Java Callback Class (callbackClass) *
                      </span>
                      <input
                        type="text"
                        className="jira-input jira-input--sm"
                        value={callbackClass}
                        onChange={(e) => setCallbackClass(e.target.value)}
                        placeholder="com.example.CustomExpectationCallback"
                      />
                      <span className="jira-muted-text">
                        Полное имя класса в classpath контейнера MockServer (реализует{' '}
                        <code>ExpectationResponseCallback</code> или{' '}
                        <code>ExpectationForwardCallback</code>).
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* Common Delay */}
              <div className="ms-delay-row">
                <label className="jira-field ms-delay-input">
                  <span className="jira-field__label">Задержка ответа (мс)</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    className="jira-input jira-input--sm"
                    value={delayMs}
                    onChange={(e) => setDelayMs(Math.max(0, Number(e.target.value)))}
                  />
                </label>
              </div>
            </section>

            {/* Optional Live JSON Preview */}
            {showJsonPreview && (
              <section className="ms-section-box">
                <div className="ms-section-box__title">JSON Payload → PUT /mockserver/expectation</div>
                <pre className="ms-json-preview">
                  <code>{JSON.stringify(builtExpectation, null, 2)}</code>
                </pre>
              </section>
            )}
          </div>

          <div className="jira-modal__footer jira-modal__footer--bordered">
            <button
              type="button"
              className="jira-btn jira-btn--subtle"
              onClick={onClose}
              disabled={saving}
            >
              Отмена
            </button>
            <button type="submit" className="jira-btn jira-btn--primary" disabled={saving}>
              {saving
                ? 'Сохранение...'
                : editing
                  ? 'Обновить Expectation'
                  : 'Создать Expectation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
