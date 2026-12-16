import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export interface Settings {
  /** Số câu mới tối đa mỗi ngày */
  newPerDay: number;
  /** Số câu mới mỗi lượt học */
  sessionNew: number;
  /** Giới hạn số câu ôn mỗi ngày */
  reviewLimit: number;
  shuffleOptions: boolean;
  askConfidence: boolean;
  /** Độ ghi nhớ mong muốn của FSRS */
  retention: number;
  /** Trả lời dưới ngưỡng giây này + Chắc chắn → Easy */
  fastSeconds: number;
  examUpdatesFsrs: boolean;
  /** Mặc định ẩn lựa chọn để tự nghĩ trước */
  recallByDefault: boolean;
  theme: 'system' | 'light' | 'dark';
  /** Tự chuyển câu sau khi trả lời đúng (ms, 0 = tắt) */
  autoNextMs: number;
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 30,
  sessionNew: 15,
  reviewLimit: 300,
  shuffleOptions: true,
  askConfidence: true,
  retention: 0.9,
  fastSeconds: 8,
  examUpdatesFsrs: false,
  recallByDefault: false,
  theme: 'system',
  autoNextMs: 0,
};

const KEY = 'htn-settings';

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => void }>({
  settings: DEFAULT_SETTINGS,
  update: () => {},
});

export function applyTheme(theme: Settings['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const update = useCallback((p: Partial<Settings>) => {
    setSettings((s) => {
      const n = { ...s, ...p };
      localStorage.setItem(KEY, JSON.stringify(n));
      return n;
    });
  }, []);
  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const h = () => applyTheme('system');
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [settings.theme]);
  return <Ctx.Provider value={{ settings, update }}>{children}</Ctx.Provider>;
}

export function useSettings() {
  return useContext(Ctx);
}
