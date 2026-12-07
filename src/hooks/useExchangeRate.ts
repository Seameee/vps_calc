import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  CurrencyCode,
  ExchangeRateData,
  UseExchangeRateReturn,
  OpenErApiResponse,
  FrankfurterApiResponse,
  RateMap,
} from '@/types/currency';
import { ApiError } from '@/types/error';
import {
  FALLBACK_RATES,
  CACHE_KEY_PREFIX,
  CACHE_TTL_MS,
  REQUEST_TIMEOUT_MS,
} from '@/utils/constants';
import { extractSupportedRates } from '@/utils/currency';

type RateParser = (payload: unknown, base: CurrencyCode) => RateMap;

interface RateEndpoint {
  name: Exclude<ExchangeRateData['source'], 'cache' | 'fallback'>;
  url: string;
  parse: RateParser;
}

/** Open ER 与 ExchangeRate-API v4 共用同一响应结构 */
function parseOpenErPayload(payload: unknown, base: CurrencyCode): RateMap {
  const data = payload as OpenErApiResponse;
  if (!data || typeof data !== 'object') {
    throw new ApiError('Invalid response structure: body is not an object', 'parse_error');
  }

  if (data.result === 'error') {
    throw new ApiError(
      `API error: ${data['error-type'] ?? 'unknown'}`,
      'api_error',
      undefined,
      data['error-type'],
    );
  }

  if (!data.rates || typeof data.rates !== 'object') {
    throw new ApiError('Invalid response structure: rates missing', 'parse_error');
  }

  // 只提取支持的货币，避免某些高汇率货币（如 VES）导致验证失败
  // SAFETY: rates 来自 JSON.parse，键名为货币代码但形状无法静态保证，交由 extractSupportedRates 逐项校验
  return extractSupportedRates(data.rates as unknown as Record<string, unknown>, base);
}

/** Frankfurter 响应：{ amount, base, date, rates: { CNY: 7.2, ... } } */
function parseFrankfurterPayload(payload: unknown, base: CurrencyCode): RateMap {
  const data = payload as FrankfurterApiResponse;
  if (!data || typeof data !== 'object' || !data.rates || typeof data.rates !== 'object') {
    throw new ApiError('Invalid response structure: rates missing', 'parse_error');
  }

  // SAFETY: 同上，Frankfurter 的 rates 也是未校验 JSON，仅按货币代码白名单提取
  return extractSupportedRates(data.rates as unknown as Record<string, unknown>, base);
}

const ENDPOINTS: RateEndpoint[] = [
  {
    name: 'open-er',
    url: 'https://open.er-api.com/v6/latest/',
    parse: parseOpenErPayload,
  },
  {
    name: 'exchange-rate-api',
    url: 'https://api.exchangerate-api.com/v4/latest/',
    parse: parseOpenErPayload,
  },
  {
    // 备用源：欧洲央行参考汇率，与上面两家数据源完全独立，无需 Key、无配额限制
    name: 'frankfurter',
    url: 'https://api.frankfurter.dev/v1/latest?base=',
    parse: parseFrankfurterPayload,
  },
];

function getCachedRates(base: CurrencyCode): RateMap | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}_${base}`);
    if (!raw) return null;
    const data = JSON.parse(raw) as { rates: RateMap; timestamp: number };
    if (Date.now() - data.timestamp > CACHE_TTL_MS) {
      localStorage.removeItem(`${CACHE_KEY_PREFIX}_${base}`);
      return null;
    }
    return data.rates;
  } catch {
    return null;
  }
}

function setCachedRates(base: CurrencyCode, rates: RateMap): void {
  try {
    localStorage.setItem(
      `${CACHE_KEY_PREFIX}_${base}`,
      JSON.stringify({ rates, timestamp: Date.now() }),
    );
  } catch (error) {
    console.warn('[useExchangeRate] Failed to cache rates:', error);
  }
}

/**
 * 给单个源的请求套上独立超时，并跟随外层 signal（组件卸载或重新请求）取消。
 * 每个源独立计时，避免前一个源卡死时把后面的备用源一起拖到过期。
 */
function withRequestTimeout(outerSignal: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort(outerSignal.reason);

  if (outerSignal.aborted) {
    onOuterAbort();
  } else {
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }

  const timer = setTimeout(
    () => controller.abort(new DOMException('Request timed out', 'TimeoutError')),
    REQUEST_TIMEOUT_MS,
  );

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      outerSignal.removeEventListener('abort', onOuterAbort);
    },
  };
}

async function fetchFromEndpoint(
  endpoint: RateEndpoint,
  base: CurrencyCode,
  signal: AbortSignal,
): Promise<RateMap> {
  const { signal: requestSignal, cleanup } = withRequestTimeout(signal);

  try {
    const response = await fetch(`${endpoint.url}${base}`, {
      signal: requestSignal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new ApiError(`HTTP ${response.status}`, 'http_error', response.status);
    }

    return endpoint.parse(await response.json(), base);
  } finally {
    cleanup();
  }
}

/**
 * useExchangeRate
 *
 * 获取实时汇率数据，支持：
 * - 多 API 源级联降级（Open ER → ExchangeRate-API → Frankfurter → 硬编码 fallback）
 * - localStorage 缓存（1 小时 TTL）
 * - AbortController 请求取消与组件卸载自动清理
 * - 手动 refetch
 *
 * @param base - 基础货币代码，默认 'USD'
 */
export function useExchangeRate(base: CurrencyCode = 'USD'): UseExchangeRateReturn {
  const [data, setData] = useState<ExchangeRateData | null>(() => {
    const cached = getCachedRates(base);
    if (cached) {
      return {
        rates: cached,
        source: 'cache',
        isFallback: false,
        lastUpdated: new Date(),
        baseCode: base,
      };
    }
    return null;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  const fetchRates = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const isCurrent = () => activeRequest.current === controller;

    // Batch the initial updates after the effect and allow cleanup to cancel queued work.
    await Promise.resolve();
    if (!isCurrent()) return;
    setLoading(true);
    setError(null);

    const publish = (rates: RateMap, source: ExchangeRateData['source']) => {
      setData({
        rates,
        source,
        isFallback: source === 'fallback',
        lastUpdated: new Date(),
        baseCode: base,
      });
    };
    try {
      const cached = getCachedRates(base);
      if (cached) {
        publish(cached, 'cache');
        return;
      }

      for (const endpoint of ENDPOINTS) {
        try {
          const rates = await fetchFromEndpoint(endpoint, base, controller.signal);
          if (!isCurrent()) return;
          setCachedRates(base, rates);
          publish(rates, endpoint.name);
          return;
        } catch (err) {
          if (!isCurrent()) return;
          if (controller.signal.aborted) break;
          console.warn(`[useExchangeRate] Endpoint "${endpoint.name}" failed:`, err);
        }
      }

      const fallback = FALLBACK_RATES[base];
      if (fallback) {
        console.warn('[useExchangeRate] All APIs failed, using hardcoded fallback');
        publish(fallback, 'fallback');
      } else {
        setError(new ApiError('Unable to fetch exchange rates from any source', 'unknown'));
      }
    } finally {
      if (isCurrent()) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }, [base]);

  useEffect(() => {
    void fetchRates();
    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [fetchRates]);

  return { data, loading, error, refetch: fetchRates };
}
