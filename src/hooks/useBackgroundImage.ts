import { useState, useEffect, useCallback, useRef } from 'react';
import type { BackgroundStatus, UseBackgroundImageReturn } from '@/types/background';
import { BG_API_URL, BG_TIMEOUT_MS } from '@/utils/constants';

/**
 * 背景图加载 Hook
 *
 * - 仅配置了背景图 URL 时才发起请求
 * - 加载成功/失败均更新状态
 * - 支持手动重试
 * - 自动清理：组件卸载时取消挂起的加载
 */
export function useBackgroundImage(): UseBackgroundImageReturn {
  const [status, setStatus] = useState<BackgroundStatus>(BG_API_URL ? 'loading' : 'disabled');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const beginLoad = useCallback(() => {
    const requestId = ++requestIdRef.current;
    const isCurrentRequest = () => mountedRef.current && requestIdRef.current === requestId;
    const img = new Image();

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!isCurrentRequest()) return;
      setStatus('error');
      setImageUrl(null);
    }, BG_TIMEOUT_MS);

    img.onload = () => {
      if (!isCurrentRequest()) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      setStatus('loaded');
      setImageUrl(BG_API_URL);
    };

    img.onerror = () => {
      if (!isCurrentRequest()) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      setStatus('error');
      setImageUrl(null);
    };

    // This image is only used as a CSS background; CORS access is not required.
    img.src = BG_API_URL;
  }, []);

  const retry = useCallback(() => {
    if (!BG_API_URL) return;
    setStatus('loading');
    setImageUrl(null);
    beginLoad();
  }, [beginLoad]);

  useEffect(() => {
    if (!BG_API_URL) return;
    mountedRef.current = true;
    beginLoad();
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [beginLoad]);

  return { status, imageUrl, retry };
}
