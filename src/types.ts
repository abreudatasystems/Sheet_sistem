/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface FirestoreTableMeta {
  id: string; // The table document ID in firestore
  title: string;
  createdAt: number;
}

export type ColumnType = 'text' | 'long_text' | 'number' | 'money' | 'date' | 'boolean' | 'dropdown' | 'auto_id';
export type DropdownSourceType = 'connection' | 'manual';

export interface ColumnConfig {
  columnName: string;
  type: ColumnType;
  currency?: string; // e.g. '€' or 'R$' or '$'
  dropdownSource?: DropdownSourceType;
  dropdownConnectionDatabaseId?: string; // ID of target database
  dropdownConnectionTable?: string;
  dropdownConnectionColumn?: string;
  dropdownManualOptions?: string[]; // list of manual options
}

// Data format expected by the frontend table component
export interface SpreadsheetData {
  headers: string[];
  rows: string[][]; // Kept as string[][] for UI compatibility
  rowIds: string[]; // Keep track of firestore document IDs for each row
  sheetName: string;
}

// Represents an active connected "Database" (formerly Spreadsheet)
export interface DatabaseSession {
  databaseId: string; // The tenant or specific db id
  databaseTitle: string;
  tables: FirestoreTableMeta[]; // Equivalent to tabs
  primaryTable: string; // ID or Title of the active table
  columnsConfigs: Record<string, ColumnConfig>; // fallback or legacy
  columnsConfigsByTable?: Record<string, Record<string, ColumnConfig>>; // configurations mapped by table title or ID
}

export type SpreadsheetSession = DatabaseSession; // Alias for backward compatibility during refactor
