// Eksport kopii zapasowej (Ustawienia → Kopia zapasowa).
import { getState, update } from './store.js';
import { today, toast } from './ui.js';

// Pobiera plik JSON z całym stanem i zapamiętuje datę kopii.
export function exportBackup() {
  update((s) => {
    s.settings.last_backup_at = new Date().toISOString();
    s.settings.backup_snooze_until = null;
  });
  const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `climbphone-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Zapisano kopię – przenieś plik w bezpieczne miejsce (np. Dysk Google)', 4000);
}
