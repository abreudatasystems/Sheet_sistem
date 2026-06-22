/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GoogleSpreadsheetFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

export interface SheetTab {
  sheetId: number;
  title: string;
  index: number;
}

export type ColumnType = 'text' | 'long_text' | 'number' | 'money' | 'date' | 'boolean' | 'dropdown' | 'auto_id';
export type DropdownSourceType = 'connection' | 'manual';

export interface ColumnConfig {
  columnName: string;
  type: ColumnType;
  currency?: string; // e.g. '€' or 'R$' or '$'
  dropdownSource?: DropdownSourceType;
  dropdownConnectionSpreadsheetId?: string; // ID of target spreadsheet relative config
  dropdownConnectionTab?: string;
  dropdownConnectionColumn?: string;
  dropdownManualOptions?: string[]; // list of manual options
}

export interface SpreadsheetData {
  headers: string[];
  rows: string[][];
  sheetName: string;
}

export interface SpreadsheetSession {
  spreadsheetId: string;
  spreadsheetTitle: string;
  tabs: SheetTab[];
  primaryTab: string;
  columnsConfigs: Record<string, ColumnConfig>; // fallback or legacy
  columnsConfigsByTab?: Record<string, Record<string, ColumnConfig>>; // configurations mapped by tabTitle
}
