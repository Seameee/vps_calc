import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ThemeContext, type Theme } from './useTheme';

const colorScheme = '(prefers-color-scheme: dark)';

function getSystemTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia(colorScheme).matches ? 'dark' : 'light';
}

function subscribeSystemTheme(onChange: () => void): () => void {
  const media = window.matchMedia(colorScheme);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'system';
  const stored = localStorage.getItem('vps-calc-theme');
  if (stored === 'dark' || stored === 'light' || stored === 'system') return stored;
  return 'system';
}

/**
 * ThemeProvider
 *
 * 管理全局主题状态，支持 dark / light / system 三种模式，
 * 通过 data-theme 属性和 class 名应用到根元素。
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const systemTheme = useSyncExternalStore(subscribeSystemTheme, getSystemTheme);
  const resolvedTheme = theme === 'system' ? systemTheme : theme;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.classList.toggle('light', resolvedTheme === 'light');
    root.style.colorScheme = resolvedTheme;
    root.setAttribute('data-theme', theme);
  }, [theme, resolvedTheme]);

  useEffect(() => {
    localStorage.setItem('vps-calc-theme', theme);
  }, [theme]);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
  };

  const toggleTheme = () => {
    setThemeState((prev) => {
      if (prev === 'dark') return 'light';
      if (prev === 'light') return 'system';
      return 'dark';
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
