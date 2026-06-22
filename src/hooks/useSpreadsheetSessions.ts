import { useEffect, useMemo, useState } from 'react';
import { ColumnConfig, SpreadsheetSession } from '../types';
import {
  mergeSessionsIntoHistory,
  persistActiveSessions,
  persistSavedConnections,
  persistSelectedSessionId,
  readInitialActiveSessions,
  readSavedConnections,
  readSelectedSessionId,
  withSavedConfigs,
} from '../lib/sessionStorage';

export function useSpreadsheetSessions() {
  const [savedConnections, setSavedConnections] = useState<SpreadsheetSession[]>(readSavedConnections);
  const [activeSessions, setActiveSessions] = useState<SpreadsheetSession[]>(readInitialActiveSessions);
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => readSelectedSessionId(activeSessions));

  const currentSession = useMemo(
    () => activeSessions.find(session => session.spreadsheetId === selectedSessionId) || activeSessions[0] || null,
    [activeSessions, selectedSessionId],
  );

  useEffect(() => {
    persistActiveSessions(activeSessions);

    if (activeSessions.length > 0) {
      setSavedConnections(prev => {
        const next = mergeSessionsIntoHistory(prev, activeSessions);
        persistSavedConnections(next);
        return next;
      });
    }
  }, [activeSessions]);

  useEffect(() => {
    persistSelectedSessionId(selectedSessionId);
  }, [selectedSessionId]);

  const selectSession = (newSession: SpreadsheetSession) => {
    const sessionWithConfigs = withSavedConfigs(newSession, savedConnections);

    setActiveSessions(prev => {
      const exists = prev.some(session => session.spreadsheetId === newSession.spreadsheetId);
      return exists
        ? prev.map(session => session.spreadsheetId === newSession.spreadsheetId ? sessionWithConfigs : session)
        : [...prev, sessionWithConfigs];
    });

    setSelectedSessionId(newSession.spreadsheetId);
  };

  const selectSavedConnection = (savedConnection: SpreadsheetSession) => {
    setActiveSessions(prev => {
      const exists = prev.some(session => session.spreadsheetId === savedConnection.spreadsheetId);
      return exists ? prev : [...prev, savedConnection];
    });
    setSelectedSessionId(savedConnection.spreadsheetId);
  };

  const deleteSavedConnection = (spreadsheetId: string) => {
    const updatedSavedConnections = savedConnections.filter(conn => conn.spreadsheetId !== spreadsheetId);
    const updatedActiveSessions = activeSessions.filter(session => session.spreadsheetId !== spreadsheetId);

    setSavedConnections(updatedSavedConnections);
    persistSavedConnections(updatedSavedConnections);
    setActiveSessions(updatedActiveSessions);

    if (selectedSessionId === spreadsheetId) {
      const nextSession = updatedActiveSessions[0] || updatedSavedConnections[0] || null;
      setSelectedSessionId(nextSession?.spreadsheetId || '');
      if (nextSession && !updatedActiveSessions.some(session => session.spreadsheetId === nextSession.spreadsheetId)) {
        setActiveSessions([nextSession]);
      }
    }
  };

  const disconnectSession = (spreadsheetId: string) => {
    setActiveSessions(prev => {
      const next = prev.filter(session => session.spreadsheetId !== spreadsheetId);
      if (selectedSessionId === spreadsheetId) {
        setSelectedSessionId(next[0]?.spreadsheetId || '');
      }
      return next;
    });
  };

  const saveConfigsByTab = (
    spreadsheetId: string,
    tabTitle: string,
    updatedConfigs: Record<string, ColumnConfig>,
  ) => {
    const updateSession = (session: SpreadsheetSession): SpreadsheetSession => {
      if (session.spreadsheetId !== spreadsheetId) return session;

      return {
        ...session,
        columnsConfigsByTab: {
          ...(session.columnsConfigsByTab || {}),
          [tabTitle]: updatedConfigs,
        },
        columnsConfigs: tabTitle === session.primaryTab ? updatedConfigs : (session.columnsConfigs || {}),
      };
    };

    setActiveSessions(prev => prev.map(updateSession));
    setSavedConnections(prev => {
      const next = prev.map(updateSession);
      persistSavedConnections(next);
      return next;
    });
  };

  const switchSessionTab = (spreadsheetId: string, tabTitle: string) => {
    setActiveSessions(prev => prev.map(session => {
      if (session.spreadsheetId !== spreadsheetId) return session;

      return {
        ...session,
        primaryTab: tabTitle,
        columnsConfigs: session.columnsConfigsByTab?.[tabTitle] || {},
      };
    }));
    setSelectedSessionId(spreadsheetId);
  };

  return {
    savedConnections,
    activeSessions,
    selectedSessionId,
    currentSession,
    setSelectedSessionId,
    selectSession,
    selectSavedConnection,
    deleteSavedConnection,
    disconnectSession,
    saveConfigsByTab,
    switchSessionTab,
  };
}
