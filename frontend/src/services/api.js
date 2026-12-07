import { enqueueSync, listSyncQueue, removeSyncItem } from './storage.js';

const SERVER_URL_KEY = 'unipulse_server_url';
let runtimeResolvedUrl = '';
const resolvedListeners = new Set();

export function onServerUrlResolved(cb) {
  resolvedListeners.add(cb);
  return () => resolvedListeners.delete(cb);
}

export function getDefaultServerUrl() {
  if (runtimeResolvedUrl) return runtimeResolvedUrl;
  const saved = localStorage.getItem(SERVER_URL_KEY);
  if (saved) return saved.replace(/\/$/, '');
  if (window.cordova) {
    // Android 模拟器优先 10.0.2.2，若系统代理阻断则自动探测 adb reverse 的 127.0.0.1:3001
    return 'http://10.0.2.2:3001';
  }
  if (window.location.port === '5173') {
    return 'http://localhost:3001';
  }
  return window.location.origin;
}

export function setServerUrl(url) {
  const clean = String(url || '').trim().replace(/\/$/, '');
  if (clean) {
    runtimeResolvedUrl = clean;
    localStorage.setItem(SERVER_URL_KEY, clean);
  }
  return clean;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const reqHeaders = { ...(options.headers || {}) };
    if (options.body && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: reqHeaders,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const err = new Error(errData.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const baseUrl = getDefaultServerUrl();
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`;
  const timeoutMs = options.timeout || 5000;

  try {
    return await fetchWithTimeout(url, options, timeoutMs);
  } catch (err) {
    // 若在 Cordova 模拟器默认 10.0.2.2 受阻，自动探测 127.0.0.1:3001 (adb reverse 直通)
    if (window.cordova && !endpoint.startsWith('http') && baseUrl === 'http://10.0.2.2:3001' && !localStorage.getItem(SERVER_URL_KEY)) {
      try {
        const altUrl = `http://127.0.0.1:3001${endpoint}`;
        const data = await fetchWithTimeout(altUrl, options, timeoutMs);
        runtimeResolvedUrl = 'http://127.0.0.1:3001';
        resolvedListeners.forEach((fn) => {
          try { fn(runtimeResolvedUrl); } catch {}
        });
        return data;
      } catch {
        throw err;
      }
    }
    throw err;
  }
}

export async function pingServer(customUrl = '') {
  const base = String(customUrl || getDefaultServerUrl()).trim().replace(/\/$/, '');
  const started = performance.now();
  try {
    const data = await fetchWithTimeout(`${base}/api/health`, { method: 'GET' }, 3500);
    return {
      ok: Boolean(data?.ok),
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
      localIps: Array.isArray(data?.localIps) ? data.localIps : [],
      wsClients: data?.wsClients ?? 0,
      url: base
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: 0,
      localIps: [],
      wsClients: 0,
      url: base,
      error: err?.message || '连接超时或不可达'
    };
  }
}

export async function apiWithOfflineQueue(actionName, endpoint, method, body) {
  try {
    const data = await apiRequest(endpoint, { method, body });
    return { synced: true, data };
  } catch (err) {
    await enqueueSync(actionName, endpoint, method, body);
    return { synced: false, queued: true, error: err.message };
  }
}

export async function flushSyncQueue() {
  const queue = await listSyncQueue();
  let successCount = 0;
  for (const item of queue) {
    try {
      const payload = JSON.parse(item.payload_json || '{}');
      await apiRequest(item.endpoint, { method: item.method || 'POST', body: payload });
      await removeSyncItem(item.id);
      successCount++;
    } catch (err) {
      if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
        // 4xx 客户端参数/已不存在记录，移除死信避免堵塞后续同步队列
        await removeSyncItem(item.id);
        continue;
      }
      break;
    }
  }
  const remaining = await listSyncQueue();
  return { successCount, remainingCount: remaining.length };
}

export function connectRealtimeSocket(onEvent, onStatusChange) {
  let ws = null;
  let closedByUser = false;
  let reconnectTimer = null;

  function open() {
    if (closedByUser) return;
    const base = getDefaultServerUrl();
    const wsUrl = base.replace(/^http/i, 'ws') + '/ws';
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => onStatusChange && onStatusChange(true);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          onEvent && onEvent(msg);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        onStatusChange && onStatusChange(false);
        if (!closedByUser) {
          reconnectTimer = setTimeout(open, 4500);
        }
      };
      ws.onerror = () => {
        onStatusChange && onStatusChange(false);
      };
    } catch {
      onStatusChange && onStatusChange(false);
      if (!closedByUser) {
        reconnectTimer = setTimeout(open, 5000);
      }
    }
  }

  open();

  return {
    reconnect() {
      if (ws) {
        try { ws.close(); } catch {}
      } else {
        open();
      }
    },
    close() {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try { ws.close(); } catch {}
      }
    }
  };
}
