import type { EndpointConfig, EndpointProbeStatus } from "../types/etl";

export interface EndpointProbeResult {
  url: string;
  probeStatus: EndpointProbeStatus;
  endpointStatus: EndpointConfig["status"];
  latencyMs: number;
  httpStatus?: number;
  note: string;
  checkedAt: string;
}

export function normalizeEndpointUrl(rawHost: string): string {
  const trimmed = rawHost.trim();
  if (!trimmed) throw new Error("Пустой адрес эндпоинта");
  const isLocal = /^127\.0\.0\.1|^localhost/i.test(trimmed);
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${isLocal ? "http" : "https"}://${trimmed}`;
  const parsed = new URL(withProto);
  return parsed.toString();
}

export async function probeEndpoint(
  rawHost: string,
  timeoutMs = 6000
): Promise<EndpointProbeResult> {
  const checkedAt = new Date().toTimeString().slice(0, 8);
  let url: string;
  try {
    url = normalizeEndpointUrl(rawHost);
  } catch {
    return {
      url: rawHost,
      probeStatus: "network_error",
      endpointStatus: "offline",
      latencyMs: 0,
      note: "Некорректный формат URL",
      checkedAt,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();

  try {
    let res = await fetch(url, {
      method: "HEAD",
      mode: "cors",
      cache: "no-store",
      signal: controller.signal,
    });
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      res = await fetch(url, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: controller.signal,
      });
    }
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));

    if (res.status >= 200 && res.status < 400) {
      return {
        url,
        probeStatus: "http_ok",
        endpointStatus: latencyMs > 1500 ? "throttled" : "connected",
        latencyMs,
        httpStatus: res.status,
        note: `HTTP ${res.status} OK (${latencyMs} мс)`,
        checkedAt,
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        url,
        probeStatus: "http_auth_required",
        endpointStatus: "connected",
        latencyMs,
        httpStatus: res.status,
        note: `Сервер отвечает (HTTP ${res.status}: требуется токен/УКЭП)`,
        checkedAt,
      };
    }
    return {
      url,
      probeStatus: "http_error",
      endpointStatus: "offline",
      latencyMs,
      httpStatus: res.status,
      note: `Ошибка сервера HTTP ${res.status}`,
      checkedAt,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return {
        url,
        probeStatus: "timeout",
        endpointStatus: "offline",
        latencyMs: 0,
        note: `Таймаут ожидания (${timeoutMs} мс)`,
        checkedAt,
      };
    }

    // Попытка 2: no-cors (отличаем CORS-ограничение браузера от реально мёртвого узла)
    const t1 = performance.now();
    try {
      await fetch(url, {
        method: "GET",
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal,
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - t1));
      return {
        url,
        probeStatus: "cors_opaque",
        endpointStatus: latencyMs > 1500 ? "throttled" : "connected",
        latencyMs,
        note: `Хост отвечает (${latencyMs} мс), чтение ответа закрыто CORS браузера`,
        checkedAt,
      };
    } catch (err2) {
      if (err2 instanceof DOMException && err2.name === "AbortError") {
        return {
          url,
          probeStatus: "timeout",
          endpointStatus: "offline",
          latencyMs: 0,
          note: `Таймаут ожидания (${timeoutMs} мс)`,
          checkedAt,
        };
      }
      return {
        url,
        probeStatus: "network_error",
        endpointStatus: "offline",
        latencyMs: 0,
        note: "Узел недоступен (ошибка DNS / TCP / TLS)",
        checkedAt,
      };
    }
  } finally {
    window.clearTimeout(timer);
  }
}
