import './style.css';
import { createRoot } from 'react-dom/client';
import { followTheme } from '@/lib/settings';
import { paintPalette } from '@/lib/theme';
import { SettingsPanel } from '@/app/SettingsPanel';

// Paints the theme before first render, from the popup's own copy, so it doesn't open in the wrong one.
followTheme('', (dark, colors) => {
  document.documentElement.classList.toggle('dark', dark);
  paintPalette(document.documentElement, colors);
});

createRoot(document.getElementById('root')!).render(<SettingsPanel />);
