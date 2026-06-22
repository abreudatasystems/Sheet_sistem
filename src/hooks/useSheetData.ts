import { useCallback, useEffect, useState } from 'react';
import { fetchSheetValues } from '../lib/sheetsService';
import { SpreadsheetData, SpreadsheetSession } from '../types';
import { getActiveColumnConfigs } from '../lib/sessionStorage';

const EMPTY_DATA: SpreadsheetData = {
  headers: [],
  rows: [],
  sheetName: '',
};

async function resolveLookupOptions(
  activeSession: SpreadsheetSession,
  authToken: string,
): Promise<Record<string, string[]>> {
  const optionsMap: Record<string, string[]> = {};
  const activeConfigs = getActiveColumnConfigs(activeSession);

  const candidates = Object.values(activeConfigs).filter(
    cfg => cfg.type === 'dropdown' && cfg.dropdownSource === 'connection' && cfg.dropdownConnectionTab,
  );

  for (const candidate of candidates) {
    try {
      const targetSpreadsheetId = candidate.dropdownConnectionSpreadsheetId || activeSession.spreadsheetId;
      const tabName = candidate.dropdownConnectionTab!;
      const colName = candidate.dropdownConnectionColumn;
      const data = await fetchSheetValues(targetSpreadsheetId, `${tabName}!A1:Z1000`, authToken);
      const columnIndex = data.headers.indexOf(colName || '');
      const resolvedIndex = columnIndex >= 0 ? columnIndex : 0;
      const values = data.rows
        .map(row => row[resolvedIndex])
        .filter(value => value !== undefined && value !== '');

      optionsMap[candidate.columnName] = Array.from(new Set(values));
    } catch (err) {
      console.error(`Falha ao buscar lookups para campo ${candidate.columnName}:`, err);
    }
  }

  return optionsMap;
}

export function useSheetData(currentSession: SpreadsheetSession | null, token: string | null) {
  const [primaryData, setPrimaryData] = useState<SpreadsheetData>(EMPTY_DATA);
  const [loadingData, setLoadingData] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [resolvedLookupOptions, setResolvedLookupOptions] = useState<Record<string, string[]>>({});

  const resetSheetData = useCallback(() => {
    setPrimaryData(EMPTY_DATA);
    setResolvedLookupOptions({});
    setErrorText(null);
  }, []);

  const loadActiveTableData = useCallback(async (
    targetSession = currentSession,
    activeToken = token,
  ) => {
    if (!targetSession || !activeToken) {
      resetSheetData();
      return;
    }

    setLoadingData(true);
    setErrorText(null);

    try {
      const data = await fetchSheetValues(targetSession.spreadsheetId, targetSession.primaryTab, activeToken);
      setPrimaryData(data);
      setResolvedLookupOptions(await resolveLookupOptions(targetSession, activeToken));
    } catch (err: any) {
      console.error(err);
      setErrorText('Erro ao ler a tabela: ' + err.message);
    } finally {
      setLoadingData(false);
    }
  }, [currentSession, resetSheetData, token]);

  useEffect(() => {
    if (token && currentSession) {
      loadActiveTableData(currentSession, token);
    } else {
      resetSheetData();
    }
  }, [currentSession, loadActiveTableData, resetSheetData, token]);

  return {
    primaryData,
    loadingData,
    errorText,
    resolvedLookupOptions,
    setLoadingData,
    resetSheetData,
    loadActiveTableData,
  };
}
