import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

export function useTheme() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => {
      // The root layout restores a saved choice before the first paint.
      const choice = document.documentElement.dataset.theme;
      setTheme(choice === 'light' || choice === 'dark' ? choice : system.matches ? 'dark' : 'light');
    };
    sync();
    system.addEventListener('change', sync);
    return () => system.removeEventListener('change', sync);
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // The current tab can still switch when storage is blocked.
    }
  }

  return { theme, toggleTheme };
}
