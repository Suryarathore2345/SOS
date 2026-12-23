import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePref } from '../lib/theme';

const order: ThemePref[] = ['system', 'light', 'dark'];
const meta = { system: { Icon: Monitor, label: 'Theme: match device' }, light: { Icon: Sun, label: 'Theme: light' }, dark: { Icon: Moon, label: 'Theme: dark' } };

export function ThemeToggle() {
  const { pref, setPref } = useTheme();
  const { Icon, label } = meta[pref];
  return (
    <button type="button" aria-label={`${label}. Tap to change`} title={label}
      onClick={() => setPref(order[(order.indexOf(pref) + 1) % order.length])}
      className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-2">
      <Icon size={20} aria-hidden />
    </button>
  );
}
