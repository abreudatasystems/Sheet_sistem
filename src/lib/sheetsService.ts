/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleSpreadsheetFile, SpreadsheetData, SheetTab } from '../types';

/**
 * Converts a 0-based column index to its Excel-style column letters (e.g. 0 -> A, 27 -> AB)
 */
export function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

const activeRequests: Record<string, Promise<any>> = {};
const cacheStore: Record<string, { data: any; expiry: number }> = {};
const CACHE_TTL = 10000; // 10 seconds of safe local caching

/**
 * Invalidate cached read queries for a spreadsheet identifier
 */
export function invalidateSpreadsheetCache(spreadsheetId: string) {
  for (const key of Object.keys(cacheStore)) {
    if (key.includes(spreadsheetId)) {
      delete cacheStore[key];
    }
  }
}

/**
 * Helper to fetch with Bearer authentication and 429 quota backoff retry
 */
async function apiFetch<T>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const isGet = !options.method || options.method.toUpperCase() === 'GET';

  if (isGet) {
    const cached = cacheStore[url];
    if (cached && Date.now() < cached.expiry) {
      return cached.data as T;
    }

    if (activeRequests[url]) {
      return activeRequests[url] as Promise<T>;
    }
  }

  const promise = (async () => {
    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    let attempt = 0;
    const maxRetries = 5;
    let delay = 1000;

    while (true) {
      try {
        const response = await fetch(url, { ...options, headers });
        
        if (!response.ok) {
          if ((response.status === 429 || response.status === 503) && attempt < maxRetries) {
            attempt++;
            const jitter = Math.random() * 400;
            console.warn(`[Quota Limit] Status ${response.status} received. Retrying attempt ${attempt}/${maxRetries} after ${delay + jitter}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay + jitter));
            delay *= 2;
            continue;
          }

          const errorText = await response.text();
          let errorMessage = `Erro na requisição API (${response.status})`;
          try {
            const parsedErr = JSON.parse(errorText);
            if (parsedErr.error?.message) {
              errorMessage = parsedErr.error.message;
            }
          } catch {
            if (errorText) errorMessage = errorText;
          }
          throw new Error(errorMessage);
        }

        // Deleting dimensions/rows return response structure with no body or some meta
        if (response.status === 204) {
          return {} as T;
        }

        const data = await response.json() as T;
        if (isGet) {
          cacheStore[url] = { data, expiry: Date.now() + CACHE_TTL };
        }
        return data;
      } catch (error: any) {
        if (attempt < maxRetries && (error.message?.includes('429') || error.message?.includes('Quota') || error.status === 429)) {
          attempt++;
          const jitter = Math.random() * 400;
          await new Promise(resolve => setTimeout(resolve, delay + jitter));
          delay *= 2;
          continue;
        }
        throw error;
      }
    }
  })();

  if (isGet) {
    activeRequests[url] = promise;
    try {
      return await promise;
    } finally {
      delete activeRequests[url];
    }
  }

  return promise;
}

/**
 * List spreadsheet files from Google Drive
 */
export async function listSpreadsheets(token: string): Promise<GoogleSpreadsheetFile[]> {
  const query = encodeURIComponent("mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  const fields = encodeURIComponent("files(id, name, mimeType, modifiedTime)");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=40`;
  
  const result = await apiFetch<{ files: GoogleSpreadsheetFile[] }>(url, token);
  return result.files || [];
}

/**
 * Fetch spreadsheet tabs & metadata
 */
export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  token: string
): Promise<{ title: string; tabs: SheetTab[] }> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties%2Csheets.properties`;
  
  const result = await apiFetch<any>(url, token);
  
  const title = result.properties?.title || 'Planilha Sem Nome';
  const tabs: SheetTab[] = (result.sheets || []).map((sheet: any) => ({
    sheetId: sheet.properties?.sheetId ?? 0,
    title: sheet.properties?.title || 'Página',
    index: sheet.properties?.index ?? 0,
  }));

  return { title, tabs };
}

/**
 * Fetch values for a given range/sheet
 */
export async function fetchSheetValues(
  spreadsheetId: string,
  range: string,
  token: string
): Promise<SpreadsheetData> {
  const encodedRange = encodeURIComponent(range);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueRenderOption=FORMATTED_VALUE`;
  
  const result = await apiFetch<any>(url, token);
  const values: string[][] = result.values || [];

  if (values.length === 0) {
    return {
      headers: [],
      rows: [],
      sheetName: range,
    };
  }

  const headers = values[0];
  const rows = values.slice(1);

  return {
    headers,
    rows,
    sheetName: range,
  };
}

/**
 * Append a row of data to the spreadsheet tab
 */
export async function appendRow(
  spreadsheetId: string,
  sheetName: string,
  rowValues: string[],
  token: string
): Promise<any> {
  invalidateSpreadsheetCache(spreadsheetId);
  // We use A1 notation as starting anchor. Sheets API automatically appends to the end.
  const range = `${sheetName}!A1`;
  const encodedRange = encodeURIComponent(range);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}:append?valueInputOption=USER_ENTERED`;
  
  return apiFetch<any>(url, token, {
    method: 'POST',
    body: JSON.stringify({
      values: [rowValues],
    }),
  });
}

/**
 * Update an existing row in a sheet.
 * @param rowNum 1-based index corresponding to the layout row in the Google Sheet (headers = row 1, first data row = row 2)
 */
export async function updateRow(
  spreadsheetId: string,
  sheetName: string,
  rowNum: number,
  rowValues: string[],
  token: string
): Promise<any> {
  invalidateSpreadsheetCache(spreadsheetId);
  const maxColLetter = getColumnLetter(rowValues.length - 1);
  const range = `${sheetName}!A${rowNum}:${maxColLetter}${rowNum}`;
  const encodedRange = encodeURIComponent(range);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueInputOption=USER_ENTERED`;

  return apiFetch<any>(url, token, {
    method: 'PUT',
    body: JSON.stringify({
      values: [rowValues],
    }),
  });
}

/**
 * Delete a spreadsheet row using batchUpdate (delete Dimension)
 * @param sheetId Numerical tab ID
 * @param rowNum 1-based index corresponding to the row in the sheet to delete (headers = row 1, first data row = row 2)
 */
export async function deleteRow(
  spreadsheetId: string,
  sheetId: number,
  rowNum: number,
  token: string
): Promise<any> {
  invalidateSpreadsheetCache(spreadsheetId);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
  
  // The row indices in the delete dimension request are 0-based, and end index is exclusive.
  // E.g. to delete sheet row 2 (which is 0-based index 1), startIndex is 1 and endIndex is 2.
  const zeroBasedIndex = rowNum - 1;

  const body = {
    requests: [
      {
        deleteDimension: {
          range: {
            sheetId: sheetId,
            dimension: 'ROWS',
            startIndex: zeroBasedIndex,
            endIndex: zeroBasedIndex + 1,
          },
        },
      },
    ],
  };

  return apiFetch<any>(url, token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
