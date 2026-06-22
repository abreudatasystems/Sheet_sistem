import { ColumnConfig, SpreadsheetSession } from '../types';

const STORAGE_KEYS = {
  savedConnections: 'sinc_sheet_saved_connections',
  activeSessions: 'sinc_sheet_active_sessions',
  selectedSessionId: 'sinc_sheet_selected_session_id',
  legacyPrimary: 'sinc_sheet_session',
  legacySecondary: 'sinc_sheet_session_secondary',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

export function readSavedConnections(): SpreadsheetSession[] {
  const saved = readJson<SpreadsheetSession[]>(STORAGE_KEYS.savedConnections, []);
  return Array.isArray(saved) ? saved : [];
}

export function readInitialActiveSessions(): SpreadsheetSession[] {
  const saved = readJson<SpreadsheetSession[]>(STORAGE_KEYS.activeSessions, []);
  if (Array.isArray(saved) && saved.length > 0) return saved;

  const initialList: SpreadsheetSession[] = [];
  const legacyPrimary = readJson<SpreadsheetSession | null>(STORAGE_KEYS.legacyPrimary, null);
  const legacySecondary = readJson<SpreadsheetSession | null>(STORAGE_KEYS.legacySecondary, null);

  if (legacyPrimary) initialList.push(legacyPrimary);
  if (legacySecondary) initialList.push(legacySecondary);
  if (initialList.length > 0) return initialList;

  const savedConnections = readSavedConnections();
  return savedConnections.length > 0 ? [savedConnections[0]] : [];
}

export function readSelectedSessionId(activeSessions: SpreadsheetSession[]): string {
  return localStorage.getItem(STORAGE_KEYS.selectedSessionId) || activeSessions[0]?.spreadsheetId || '';
}

export function persistActiveSessions(activeSessions: SpreadsheetSession[]) {
  localStorage.setItem(STORAGE_KEYS.activeSessions, JSON.stringify(activeSessions));
}

export function persistSavedConnections(savedConnections: SpreadsheetSession[]) {
  localStorage.setItem(STORAGE_KEYS.savedConnections, JSON.stringify(savedConnections));
}

export function persistSelectedSessionId(selectedSessionId: string) {
  if (selectedSessionId) {
    localStorage.setItem(STORAGE_KEYS.selectedSessionId, selectedSessionId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.selectedSessionId);
  }
}

export function mergeSessionsIntoHistory(
  savedConnections: SpreadsheetSession[],
  activeSessions: SpreadsheetSession[],
): SpreadsheetSession[] {
  let next = [...savedConnections];

  for (const session of activeSessions) {
    const index = next.findIndex(conn => conn.spreadsheetId === session.spreadsheetId);
    if (index >= 0) {
      next[index] = {
        ...next[index],
        ...session,
        columnsConfigsByTab: {
          ...(next[index].columnsConfigsByTab || {}),
          ...(session.columnsConfigsByTab || {}),
        },
      };
    } else {
      next.push(session);
    }
  }

  return next;
}

export function getActiveColumnConfigs(session: SpreadsheetSession | null): Record<string, ColumnConfig> {
  if (!session) return {};
  return session.columnsConfigsByTab?.[session.primaryTab] || session.columnsConfigs || {};
}

export function withSavedConfigs(
  newSession: SpreadsheetSession,
  savedConnections: SpreadsheetSession[],
): SpreadsheetSession {
  const saved = savedConnections.find(conn => conn.spreadsheetId === newSession.spreadsheetId);
  if (!saved) return newSession;

  return {
    ...newSession,
    columnsConfigsByTab: saved.columnsConfigsByTab || {},
    columnsConfigs: saved.columnsConfigs || {},
  };
}

export function getSheetIdForActiveTab(session: SpreadsheetSession): number | null {
  return session.tabs.find(tab => tab.title === session.primaryTab)?.sheetId ?? null;
}
