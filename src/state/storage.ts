import { DEFAULT_SETTINGS } from '../domain/demoData';
import type {
  AppSettings,
  MailRecord,
  MailSourceType,
  Meeting,
  PostMeetingCapture,
} from '../domain/types';

const KEYS = {
  settings: 'eb_settings_v1',
  sourceType: 'eb_source_type_v1',
  gmailRecords: 'eb_gmail_records_v1',
  importedRecords: 'eb_imported_records_v1',
  userMeetings: 'eb_user_meetings_v1',
  captures: 'eb_captures_v1',
  doneIds: 'eb_done_ids_v1',
} as const;

export function checkStorageAvailable(): { available: boolean; error: string | null } {
  try {
    const testKey = '__eb_storage_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return { available: true, error: null };
  } catch {
    return {
      available: false,
      error:
        'Browser local storage is unavailable or disabled. Changes made in this session cannot be saved across reloads.',
    };
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): string | null {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return null;
  } catch {
    return 'Unable to save to browser local storage (storage may be full or blocked).';
  }
}

export function loadSettings(): AppSettings {
  const stored = readJson<Partial<AppSettings>>(KEYS.settings, {});
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    importanceRule: {
      ...DEFAULT_SETTINGS.importanceRule,
      ...(stored.importanceRule ?? {}),
    },
  };
}

export function saveSettings(settings: AppSettings): string | null {
  return writeJson(KEYS.settings, settings);
}

export function loadSourceType(): MailSourceType {
  const val = readJson<string>(KEYS.sourceType, 'demo');
  if (val === 'gmail' || val === 'import' || val === 'demo') return val;
  return 'demo';
}

export function saveSourceType(sourceType: MailSourceType): string | null {
  return writeJson(KEYS.sourceType, sourceType);
}

export function loadGmailRecords(): MailRecord[] {
  return readJson<MailRecord[]>(KEYS.gmailRecords, []);
}

export function saveGmailRecords(records: MailRecord[]): string | null {
  return writeJson(KEYS.gmailRecords, records);
}

export function loadImportedRecords(): MailRecord[] {
  return readJson<MailRecord[]>(KEYS.importedRecords, []);
}

export function saveImportedRecords(records: MailRecord[]): string | null {
  return writeJson(KEYS.importedRecords, records);
}

export function loadUserMeetings(): Meeting[] {
  return readJson<Meeting[]>(KEYS.userMeetings, []);
}

export function saveUserMeetings(meetings: Meeting[]): string | null {
  return writeJson(KEYS.userMeetings, meetings);
}

export function loadCaptures(): PostMeetingCapture[] {
  return readJson<PostMeetingCapture[]>(KEYS.captures, []);
}

export function saveCaptures(captures: PostMeetingCapture[]): string | null {
  return writeJson(KEYS.captures, captures);
}

export function loadDoneIds(): string[] {
  return readJson<string[]>(KEYS.doneIds, []);
}

export function saveDoneIds(doneIds: string[]): string | null {
  return writeJson(KEYS.doneIds, doneIds);
}

export function clearFetchedAndImportedRecords(): void {
  try {
    window.localStorage.removeItem(KEYS.gmailRecords);
    window.localStorage.removeItem(KEYS.importedRecords);
  } catch {
    // ignore
  }
}

export function resetAllLocalData(): void {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
