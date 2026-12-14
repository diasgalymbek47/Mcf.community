import { getApiBaseUrl, getMockServerUrl } from '../settings/runtimeSettings';

const MOCKSERVER_TARGET_HEADER = 'X-MockServer-Target';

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
