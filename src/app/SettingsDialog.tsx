import { createStore } from '@/lib/store';
import { Modal } from '@/ui/Modal';
import { SettingsPanel, type SettingsPage } from './SettingsPanel';

/** The page the Settings dialog is open on, or null while it's closed. */
export const settingsOpen = createStore<SettingsPage | null>(null);

/** The in-page dialog, opened from the sidebar's gear or ⌘K. */
export function SettingsDialog() {
  const page = settingsOpen.use();
  if (!page) return null;
  const close = () => settingsOpen.set(null);
  return (
    <Modal label="Settings" onClose={close} className="h-[min(646px,80vh)] w-[842px]">
      <SettingsPanel key={page} initialPage={page} onClose={close} />
    </Modal>
  );
}
