import { getApiBaseUrl, getMockServerUrl } from '../settings/runtimeSettings';

const MOCKSERVER_TARGET_HEADER = 'X-MockServer-Target';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function buildProxyUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}/api/mockserver-proxy${normalized}`;
}

function withTargetHeader(headers?: HeadersInit): Headers {
  const result = new Headers(headers);
  result.set(MOCKSERVER_TARGET_HEADER, getMockServerUrl());
  return result;
}

export type MockActionKind = 'mock' | 'forward' | 'callback';

export interface MockDelay {
  timeUnit: 'MILLISECONDS' | 'SECONDS';
  value: number;
}

export interface MockHttpRequest {
  method?: string;
  path?: string;
  queryStringParameters?: Record<string, string[]>;
  headers?: Record<string, string[]>;
  body?: unknown;
}

export interface MockHttpResponse {
  statusCode?: number;
  headers?: Record<string, string[]>;
  body?: unknown;
  delay?: MockDelay;
}

export interface MockHttpError {
  dropConnection?: boolean;
  responseBytes?: string;
  delay?: MockDelay;
}

export interface MockHttpForward {
  host: string;
  port: number;
  scheme: 'HTTP' | 'HTTPS';
  delay?: MockDelay;
}

export interface MockOverrideForwardedRequest {
  httpRequest?: {
    path?: string;
    headers?: Record<string, string[]>;
    body?: unknown;
    socketAddress?: {
      host: string;
      port: number;
      scheme: 'HTTP' | 'HTTPS';
    };
  };
  httpResponse?: {
    statusCode?: number;
    headers?: Record<string, string[]>;
    body?: unknown;
  };
  delay?: MockDelay;
}

export interface MockTemplateAction {
  templateType: 'VELOCITY' | 'MUSTACHE';
  template: string;
  delay?: MockDelay;
}

export interface MockObjectCallbackAction {
  clientId: string;
  delay?: MockDelay;
}

export interface MockClassCallbackAction {
  callbackClass: string;
  delay?: MockDelay;
}

export interface MockServerExpectation {
  id?: string;
  priority?: number;
  httpRequest: MockHttpRequest;
  httpResponse?: MockHttpResponse;
  httpError?: MockHttpError;
  httpForward?: MockHttpForward;
  httpOverrideForwardedRequest?: MockOverrideForwardedRequest;
  httpResponseTemplate?: MockTemplateAction;
  httpForwardTemplate?: MockTemplateAction;
  httpResponseObjectCallback?: MockObjectCallbackAction;
  httpForwardObjectCallback?: MockObjectCallbackAction;
  httpResponseClassCallback?: MockClassCallbackAction;
  httpForwardClassCallback?: MockClassCallbackAction;
  times?: {
    remainingTimes?: number;
    unlimited?: boolean;
  };
  timeToLive?: {
    unlimited?: boolean;
    timeUnit?: string;
    timeToLive?: number;
  };
}

export interface MockServerStatus {
  version: string;
  ports: number[];
  artifactId?: string;
}

export interface RecordedLogEntry {
  timestamp?: string;
  httpRequest?: MockHttpRequest;
  httpResponse?: MockHttpResponse;
}

export interface TestRequestResult {
  status: number;
  statusText: string;
  durationMs: number;
  headers: [string, string][];
  body: string;
  contentType: string;
}

export function getExpectationKind(exp: MockServerExpectation): MockActionKind {
  if (exp.httpForward || exp.httpOverrideForwardedRequest) {
    return 'forward';
  }
  if (
    exp.httpResponseTemplate ||
    exp.httpForwardTemplate ||
    exp.httpResponseObjectCallback ||
    exp.httpForwardObjectCallback ||
    exp.httpResponseClassCallback ||
    exp.httpForwardClassCallback
  ) {
    return 'callback';
  }
  return 'mock';
}

export interface LinkedCallbackMatch {
  callback: MockServerExpectation;
  reason: string;
}

function getBaseRoutePrefix(rawPath?: string): string | null {
  if (!rawPath) return null;
  const cleaned = rawPath.split('?')[0].replace(/\/+$/, '');
  const segments = cleaned
    .split('/')
    .filter((s) => s && !/[.*+?^${}()|[\]\\]/.test(s));
  if (segments.length === 0) return null;
  const take = segments.length >= 2 ? 2 : 1;
  return `/${segments.slice(0, take).join('/')}`.toLowerCase();
}

function matchesAsRegex(pattern: string, candidate: string): boolean {
  if (!pattern || !candidate) return false;
  try {
    return new RegExp(`^(?:${pattern})$`, 'i').test(candidate);
  } catch {
    return false;
  }
}

function extractTextForReference(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

export function findLinkedCallbacks(
  target: MockServerExpectation,
  allExpectations: MockServerExpectation[],
): LinkedCallbackMatch[] {
  if (getExpectationKind(target) === 'callback') return [];

  const targetPath = (target.httpRequest.path ?? '').trim();
  const targetPrefix = getBaseRoutePrefix(targetPath);
  const targetId = (target.id ?? '').trim().toLowerCase();
  const targetBodyText = extractTextForReference(
    target.httpResponse?.body ?? target.httpOverrideForwardedRequest?.httpResponse?.body,
  ).toLowerCase();

  const matches: LinkedCallbackMatch[] = [];

  for (const exp of allExpectations) {
    if (exp === target || (target.id && exp.id && exp.id === target.id)) continue;
    if (getExpectationKind(exp) !== 'callback') continue;

    const cbPath = (exp.httpRequest.path ?? '').trim();
    const cbId = (exp.id ?? '').trim().toLowerCase();
    const cbTemplate = (
      exp.httpResponseTemplate?.template ??
      exp.httpForwardTemplate?.template ??
      ''
    ).toLowerCase();

    if (targetPath && cbPath && targetPath.toLowerCase() === cbPath.toLowerCase()) {
      matches.push({ callback: exp, reason: 'Тот же путь' });
      continue;
    }

    if (
      targetPath &&
      cbPath &&
      (matchesAsRegex(cbPath, targetPath) || matchesAsRegex(targetPath, cbPath))
    ) {
      matches.push({ callback: exp, reason: 'Совпадение по шаблону' });
      continue;
    }

    if (
      (targetId && (cbId.includes(targetId) || cbTemplate.includes(targetId))) ||
      (targetPath && cbTemplate.includes(targetPath.toLowerCase())) ||
      (cbPath && targetBodyText.includes(cbPath.toLowerCase())) ||
      (cbId && targetBodyText.includes(cbId))
    ) {
      matches.push({ callback: exp, reason: 'Ссылка в теле/шаблоне' });
      continue;
    }

    const cbPrefix = getBaseRoutePrefix(cbPath);
    if (targetPrefix && cbPrefix && targetPrefix === cbPrefix) {
      matches.push({ callback: exp, reason: `Общий маршрут (${targetPrefix})` });
    }
  }

  return matches;
}

export function getExpectationSummary(exp: MockServerExpectation): string {
  if (exp.httpResponse) {
    const code = exp.httpResponse.statusCode ?? 200;
    const delay = exp.httpResponse.delay
      ? ` · ${exp.httpResponse.delay.value} ${exp.httpResponse.delay.timeUnit === 'SECONDS' ? 'с' : 'мс'}`
      : '';
    return `HTTP ${code}${delay}`;
  }
  if (exp.httpError) {
    return exp.httpError.dropConnection ? 'Drop Connection' : 'HTTP Error';
  }
  if (exp.httpForward) {
    const scheme = exp.httpForward.scheme.toLowerCase();
    return `→ ${scheme}://${exp.httpForward.host}:${exp.httpForward.port}`;
  }
  if (exp.httpOverrideForwardedRequest) {
    const addr = exp.httpOverrideForwardedRequest.httpRequest?.socketAddress;
    const target = addr ? `${addr.scheme.toLowerCase()}://${addr.host}:${addr.port}` : 'target';
    const overridePath = exp.httpOverrideForwardedRequest.httpRequest?.path;
    return `Override → ${target}${overridePath ?? ''}`;
  }
  if (exp.httpResponseTemplate) {
    return `Response ${exp.httpResponseTemplate.templateType}`;
  }
  if (exp.httpForwardTemplate) {
    return `Forward ${exp.httpForwardTemplate.templateType}`;
  }
  if (exp.httpResponseObjectCallback) {
    return `Object Response (${exp.httpResponseObjectCallback.clientId})`;
  }
  if (exp.httpForwardObjectCallback) {
    return `Object Forward (${exp.httpForwardObjectCallback.clientId})`;
  }
  if (exp.httpResponseClassCallback) {
    return `Class Response (${exp.httpResponseClassCallback.callbackClass})`;
  }
  if (exp.httpForwardClassCallback) {
    return `Class Forward (${exp.httpForwardClassCallback.callbackClass})`;
  }
  return 'Expectation';
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text();
  return text.trim() || `MockServer error (HTTP ${response.status})`;
}

export async function getMockServerStatus(): Promise<MockServerStatus> {
  const response = await fetch(buildProxyUrl('/mockserver/status'), {
    method: 'PUT',
    headers: withTargetHeader({ Accept: 'application/json' }),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
  return (await response.json()) as MockServerStatus;
}

export async function getActiveExpectations(): Promise<MockServerExpectation[]> {
  const response = await fetch(
    buildProxyUrl('/mockserver/retrieve?type=ACTIVE_EXPECTATIONS&format=JSON'),
    {
      method: 'PUT',
      headers: withTargetHeader({ Accept: 'application/json' }),
    },
  );
  if (!response.ok) throw new Error(await readErrorMessage(response));
  const data = (await response.json()) as MockServerExpectation[] | null;
  return Array.isArray(data) ? data : [];
}

export async function getRecordedLogs(): Promise<RecordedLogEntry[]> {
  const response = await fetch(
    buildProxyUrl('/mockserver/retrieve?type=REQUEST_RESPONSES&format=JSON'),
    {
      method: 'PUT',
      headers: withTargetHeader({ Accept: 'application/json' }),
    },
  );
  if (!response.ok) throw new Error(await readErrorMessage(response));
  const data = (await response.json()) as RecordedLogEntry[] | null;
  return Array.isArray(data) ? data.reverse() : [];
}

export async function saveExpectation(expectation: MockServerExpectation): Promise<void> {
  const response = await fetch(buildProxyUrl('/mockserver/expectation'), {
    method: 'PUT',
    headers: withTargetHeader({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify(expectation),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
}

export async function deleteExpectationById(id: string): Promise<void> {
  const response = await fetch(buildProxyUrl('/mockserver/clear?type=EXPECTATIONS'), {
    method: 'PUT',
    headers: withTargetHeader({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ id }),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
}

export async function clearMockServerLogs(): Promise<void> {
  const response = await fetch(buildProxyUrl('/mockserver/clear?type=LOG'), {
    method: 'PUT',
    headers: withTargetHeader(),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
}

export async function resetMockServer(): Promise<void> {
  const response = await fetch(buildProxyUrl('/mockserver/reset'), {
    method: 'PUT',
    headers: withTargetHeader(),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
}

export async function sendMockTestRequest(params: {
  method: string;
  path: string;
  headers: { key: string; value: string }[];
  body?: string;
}): Promise<TestRequestResult> {
  const normalizedPath = params.path.startsWith('/') ? params.path : `/${params.path}`;
  const reqHeaders = withTargetHeader();
  for (const h of params.headers) {
    if (h.key.trim()) {
      reqHeaders.set(h.key.trim(), h.value);
    }
  }

  const canHaveBody = !['GET', 'HEAD'].includes(params.method.toUpperCase());
  const started = performance.now();

  const response = await fetch(buildProxyUrl(normalizedPath), {
    method: params.method.toUpperCase(),
    headers: reqHeaders,
    body: canHaveBody && params.body ? params.body : undefined,
  });

  const durationMs = Math.round(performance.now() - started);
  const rawBody = await response.text();
  const contentType = response.headers.get('content-type') ?? '';
  const headers: [string, string][] = [];
  response.headers.forEach((value, key) => headers.push([key, value]));

  return {
    status: response.status,
    statusText: response.statusText,
    durationMs,
    headers,
    body: rawBody,
    contentType,
  };
}
