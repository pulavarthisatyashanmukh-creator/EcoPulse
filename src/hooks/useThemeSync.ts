import { useEffect } from 'react';
import { useEcoPulseStore } from '@/store';

export function useThemeSync(): void {
  const theme = useEcoPulseStore((state) => state.theme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);
}
