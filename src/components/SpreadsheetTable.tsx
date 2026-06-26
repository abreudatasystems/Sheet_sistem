/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Search,
  Trash2,
  Edit3,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Database,
  ArrowUpDown,
  Plus,
  Calendar,
  Filter,
  X,
  Download
} from 'lucide-react';
import { SpreadsheetData, ColumnConfig } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { logger } from '../lib/logger';
export function getColumnLetter(colIndex: number): string {
  let letter = '';
  let temp = colIndex;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

function parseCellToDate(cellVal: string): Date | null {
  if (!cellVal) return null;
  const cleaned = cellVal.trim();
  if (!cleaned) return null;

  // Pattern for DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1; // 0-based
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // Pattern for YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // JavaScript native parsing as fallback
  const fallback = new Date(cleaned);
  if (!isNaN(fallback.getTime())) return fallback;

  return null;
}

interface SpreadsheetTableProps {
  data: SpreadsheetData;
  columnsConfigs: Record<string, ColumnConfig>;
  onRefresh: () => void;
  onEditRow: (rowId: string, rowData: string[]) => void;
  onDeleteRow: (rowId: string) => void;
  onCloneRow?: (rowId: string, rowData: string[]) => void; // Clone row between connections
  loading: boolean;
  selectedRowIndex: string | null; // currently selected row for editing
  onAddNewRow?: () => void;
}

export function SpreadsheetTable({
  data,
  columnsConfigs,
  onRefresh,
  onEditRow,
  onDeleteRow,
  onCloneRow,
  loading,
  selectedRowIndex,
  onAddNewRow
}: SpreadsheetTableProps) {
  const { headers, rows, rowIds } = data;
  
  // Sorting, searching, and pagination states
  const [searchTerm, setSearchTerm] = useState('');
  const [sortColumn, setSortColumn] = useState<number | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(12);

  // Delete confirmation modal state
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Date filtering state
  const [selectedDateColumn, setSelectedDateColumn] = useState<number | null>(null);
  const [startDate, setStartDate] = useState<string>(''); // YYYY-MM-DD
  const [endDate, setEndDate] = useState<string>(''); // YYYY-MM-DD
  const [showDateFilter, setShowDateFilter] = useState(false);

  // Focus ref and automatic browser date picker popup trigger
  const startDateRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (showDateFilter) {
      setTimeout(() => {
        startDateRef.current?.focus();
        if (startDateRef.current && 'showPicker' in startDateRef.current) {
          try {
            startDateRef.current.showPicker();
          } catch (e) {
            logger.warn('showPicker API indisponível neste contexto', e);
          }
        }
      }, 150);
    }
  }, [showDateFilter]);

  // Find date columns
  const dateColumns = headers.map((header, index) => {
    const config = columnsConfigs[header];
    if (config?.type === 'date') {
      return { header, index };
    }
    return null;
  }).filter((item): item is { header: string; index: number } => item !== null);

  // Initialize and validate selectedDateColumn index
  React.useEffect(() => {
    if (selectedDateColumn === null && dateColumns.length > 0) {
      setSelectedDateColumn(dateColumns[0].index);
    } else if (dateColumns.length === 0) {
      setSelectedDateColumn(null);
    } else if (selectedDateColumn !== null && !dateColumns.some(c => c.index === selectedDateColumn)) {
      setSelectedDateColumn(dateColumns[0].index);
    }
  }, [headers, columnsConfigs, dateColumns, selectedDateColumn]);

  const applyPreset = (preset: string) => {
    const today = new Date();
    const formatDate = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const r = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${r}`;
    };

    switch (preset) {
      case 'clear':
        setStartDate('');
        setEndDate('');
        break;
      case 'today':
        setStartDate(formatDate(today));
        setEndDate(formatDate(today));
        break;
      case 'yesterday': {
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);
        setStartDate(formatDate(yesterday));
        setEndDate(formatDate(yesterday));
        break;
      }
      case 'last7': {
        const last7 = new Date();
        last7.setDate(today.getDate() - 6);
        setStartDate(formatDate(last7));
        setEndDate(formatDate(today));
        break;
      }
      case 'thisMonth': {
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        setStartDate(formatDate(startOfMonth));
        setEndDate(formatDate(today));
        break;
      }
      case 'lastMonth': {
        const startOfLast = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const endOfLast = new Date(today.getFullYear(), today.getMonth(), 0);
        setStartDate(formatDate(startOfLast));
        setEndDate(formatDate(endOfLast));
        break;
      }
      case 'thisYear': {
        const startOfYear = new Date(today.getFullYear(), 0, 1);
        setStartDate(formatDate(startOfYear));
        setEndDate(formatDate(today));
        break;
      }
    }
    setCurrentPage(1);
  };

  // Pair each row with its Firestore document ID
  const rowsWithIndex = rows.map((rowData, index) => ({
    rowData,
    rowId: rowIds ? rowIds[index] : index.toString(),
    rawIndex: index
  }));

  // Apply search filtering and Date range filtering
  const filteredRows = rowsWithIndex.filter((item) => {
    // 1. Search term filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = item.rowData.some((cell) => 
        String(cell || '').toLowerCase().includes(searchLower)
      );
      if (!matchesSearch) return false;
    }

    // 2. Date columns range filter
    if (showDateFilter && selectedDateColumn !== null && (startDate || endDate)) {
      const cellVal = item.rowData[selectedDateColumn];
      const parsedCellDate = parseCellToDate(cellVal);

      if (!parsedCellDate) {
        // If date filter is defined but table row has empty/unparseable cell, filter it out
        return false;
      }

      // Check range with midnight local matching
      const cellTime = new Date(parsedCellDate.getFullYear(), parsedCellDate.getMonth(), parsedCellDate.getDate()).getTime();

      if (startDate) {
        const [sYear, sMonth, sDay] = startDate.split('-').map(Number);
        const startTime = new Date(sYear, sMonth - 1, sDay).getTime();
        if (cellTime < startTime) return false;
      }

      if (endDate) {
        const [eYear, eMonth, eDay] = endDate.split('-').map(Number);
        const endTime = new Date(eYear, eMonth - 1, eDay).getTime();
        if (cellTime > endTime) return false;
      }
    }

    return true;
  });

  // Apply column sorting
  const sortedRows = [...filteredRows];
  if (sortColumn !== null) {
    sortedRows.sort((a, b) => {
      const valA = String(a.rowData[sortColumn] || '').toLowerCase();
      const valB = String(b.rowData[sortColumn] || '').toLowerCase();
      
      const isNumA = !isNaN(Number(valA)) && valA !== '';
      const isNumB = !isNaN(Number(valB)) && valB !== '';

      if (isNumA && isNumB) {
        return sortDirection === 'asc' 
          ? Number(valA) - Number(valB) 
          : Number(valB) - Number(valA);
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }

  // Calculate pagination boundaries
  const totalPages = Math.ceil(sortedRows.length / itemsPerPage) || 1;
  const paginatedRows = sortedRows.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSort = (colIndex: number) => {
    if (sortColumn === colIndex) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(colIndex);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handleDeleteClick = (e: React.MouseEvent, rowId: string) => {
    e.stopPropagation();
    setPendingDeleteId(rowId);
  };

  const confirmDelete = () => {
    if (pendingDeleteId) onDeleteRow(pendingDeleteId);
    setPendingDeleteId(null);
  };

  const handleExportCSV = () => {
    if (filteredRows.length === 0) return;
    
    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...filteredRows.map(item => item.rowData.map(escapeCSV).join(','))
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' }); // \uFEFF is BOM for Excel UTF-8
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `${data.sheetName || 'Exportacao'}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="bg-white flex flex-col h-full min-h-0 flex-1">
      {/* Table Toolbar */}
      <div className="p-3 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-left">
          <Database className="w-4 h-4 text-indigo-600" />
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
              {data.sheetName || 'Nenhuma selecionada'}
              <span className="text-[10px] sm:text-xs font-normal text-slate-500">({rows.length} registros)</span>
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {/* Search bar */}
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input 
              type="text" 
              placeholder="Filtro rápido..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full sm:w-60 text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              id="input-table-search"
            />
          </div>

          {/* Toggle date filters */}
          {dateColumns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const nowOpen = !showDateFilter;
                setShowDateFilter(nowOpen);
                if (!nowOpen) {
                  // clear filters when closing
                  setStartDate('');
                  setEndDate('');
                }
              }}
              className={`p-2 rounded-lg border text-xs gap-1.5 flex items-center transition cursor-pointer shrink-0 ${
                showDateFilter || startDate || endDate
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-semibold'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
              title="Filtrar por Data"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Filtrar por Data</span>
              {(startDate || endDate) && (
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
              )}
            </button>
          )}

          {onAddNewRow && headers.length > 0 && (
            <button
              onClick={onAddNewRow}
              className="p-2 sm:px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-all flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
              title="Adicionar novo registro"
              id="btn-add-row-toolbar"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Registro</span>
            </button>
          )}

          <button
            onClick={onRefresh}
            disabled={loading}
            className="p-2 sm:px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 disabled:opacity-55 border border-slate-200 rounded-lg transition-all flex items-center gap-1.5 shrink-0"
            title="Sincronizar dados"
            id="btn-sync-table"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>
          
          <button
            onClick={handleExportCSV}
            disabled={filteredRows.length === 0}
            className="p-2 sm:px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-55 border border-slate-200 rounded-lg transition-all flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
            title="Exportar dados para Excel (CSV)"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Exportar</span>
          </button>

          <select
            value={itemsPerPage}
            onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
            className="hidden sm:block text-xs border border-slate-200 rounded-lg px-2 py-2 bg-white text-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 shrink-0"
            title="Registros por página"
          >
            {[10, 25, 50, 100].map(n => (
              <option key={n} value={n}>{n}/pág</option>
            ))}
          </select>
        </div>
      </div>

      {/* Expanded Elegant Date Range Panel */}
      {showDateFilter && dateColumns.length > 0 && (
        <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0 animate-fadeIn text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Column selection (if there are multiple) */}
            {dateColumns.length > 1 ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase font-bold text-slate-400">Coluna de Data:</span>
                <select
                  value={selectedDateColumn !== null ? selectedDateColumn : ''}
                  onChange={(e) => {
                    setSelectedDateColumn(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-1.5 text-xs text-slate-700 font-medium focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                >
                  {dateColumns.map((col) => (
                    <option key={col.index} value={col.index}>
                      {col.header}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                <Filter className="w-3.5 h-3.5 text-indigo-650" />
                <span>A filtrar por data em: <strong className="text-slate-800">{dateColumns[0]?.header}</strong></span>
              </div>
            )}

            {/* Date Inputs */}
            <div className="flex items-center gap-1.5 font-sans">
              <input
                ref={startDateRef}
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-white border border-slate-250 rounded-lg py-1 px-2 text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                title="Data Inicial"
              />
              <span className="text-xs text-slate-400">até</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-white border border-slate-255 rounded-lg py-1 px-2 text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                title="Data Final"
              />
            </div>
          </div>

          {/* Quick presets loops */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => applyPreset('today')}
              className="px-2 py-1 text-[10px] font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition cursor-pointer"
            >
              Hoje
            </button>
            <button
              onClick={() => applyPreset('yesterday')}
              className="px-2 py-1 text-[10px] font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition cursor-pointer"
            >
              Ontem
            </button>
            <button
              onClick={() => applyPreset('last7')}
              className="px-2 py-1 text-[10px] font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition cursor-pointer"
            >
              7 dias
            </button>
            <button
              onClick={() => applyPreset('thisMonth')}
              className="px-2 py-1 text-[10px] font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition cursor-pointer"
            >
              Este Mês
            </button>
            <button
              onClick={() => applyPreset('lastMonth')}
              className="px-2 py-1 text-[10px] font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition cursor-pointer"
            >
              Mês Passado
            </button>
            {(startDate || endDate) && (
              <button
                onClick={() => applyPreset('clear')}
                className="px-2 py-1 text-[10px] font-bold text-red-600 hover:bg-red-50 border border-red-200 rounded-md transition flex items-center gap-1 cursor-pointer"
                title="Limpar filtros"
              >
                <X className="w-3 h-3" />
                Limpar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Table Content */}
      <div className="flex-1 overflow-x-auto min-h-0 relative">
        {loading ? (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-subtle flex flex-col items-center justify-center gap-2 z-10 transition-all">
            <RefreshCw className="w-8 h-8 animate-spin text-emerald-600" />
            <span className="text-xs text-slate-500 font-semibold">Atualizando registros com sua Planilha Google...</span>
          </div>
        ) : null}

        {headers.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
            <Database className="w-8 h-8 text-slate-300" />
            <p>Nenhuma informação carregada. Conecte sua Planilha Google acima.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                {/* Visual number tag column cover */}
                <th className="px-3 py-2 text-[10px] select-none text-slate-400 uppercase font-semibold text-center w-12">#</th>
                
                {headers.map((hdr, hIdx) => {
                  const cfg = columnsConfigs[hdr];
                  return (
                    <th 
                      key={hIdx}
                      onClick={() => handleSort(hIdx)}
                      className="px-2.5 py-2 text-[10px] uppercase font-bold text-slate-600 select-none cursor-pointer hover:bg-slate-100 transition whitespace-nowrap min-w-[100px]"
                    >
                      <div className="flex items-center gap-1">
                        {hdr || `Coluna ${getColumnLetter(hIdx)}`}
                        {cfg && (
                          <span className="text-[8px] bg-slate-200 text-slate-600 font-mono px-1 py-0.2 rounded scale-90">
                            {cfg.type}
                          </span>
                        )}
                        {sortColumn === hIdx ? (
                          sortDirection === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-emerald-600 animate-fadeIn" /> : <ChevronDown className="w-3.5 h-3.5 text-emerald-600 animate-fadeIn" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-300 ml-0.5" />
                        )}
                      </div>
                    </th>
                  );
                })}
                
                {/* Actions column */}
                <th className="px-3 py-2 text-[10px] uppercase font-semibold text-slate-500 text-right w-20">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length + 2} className="px-4 py-12 text-center text-xs text-slate-400">
                    Nenhum registro encontrado correspondente ao filtro de busca.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((item) => {
                  const isEditing = selectedRowIndex === item.rowId;
                  return (
                    <tr 
                      key={item.rowId}
                      onClick={() => onEditRow(item.rowId, item.rowData)}
                      className={`hover:bg-slate-50/40 text-xs cursor-pointer group transition-all ${
                        isEditing 
                          ? 'bg-emerald-50/50 font-medium' 
                          : ''
                      }`}
                    >
                      {/* Row Sheet Index Indicator */}
                      <td className="px-2 py-1.5 text-[10px] text-center font-mono text-slate-400 select-none">
                        {item.rowId.substring(0, 4)}
                      </td>

                      {/* Spreadsheet Columns */}
                      {headers.map((hdr, colIdx) => {
                        const cellVal = item.rowData[colIdx] || '';
                        const cfg = columnsConfigs[hdr];
                        
                        // Render formatting based on active column configuration rules
                        let displayValue: React.ReactNode = cellVal;

                        if (cfg) {
                          if (cfg.type === 'money') {
                            const trimmed = cellVal.replace(/\s/g, '').replace(/[^\d.,-]/g, '');
                            const parsedNumber = parseFloat(trimmed.replace(',', '.'));
                            if (!isNaN(parsedNumber)) {
                              displayValue = (
                                <span className="font-mono font-medium text-slate-900">
                                  {cfg.currency || '€'}{' '}
                                  {parsedNumber.toLocaleString('pt-PT', { 
                                    minimumFractionDigits: 2, 
                                    maximumFractionDigits: 2 
                                  })}
                                </span>
                              );
                            } else {
                              displayValue = <span className="font-mono text-slate-900">{cfg.currency || '€'} {cellVal}</span>;
                            }
                          } else if (cfg.type === 'boolean') {
                            const normalized = cellVal.toLowerCase().trim();
                            const isYes = normalized === 'sim' || normalized === 'yes' || normalized === 'true' || normalized === 's';
                            const isNo = normalized === 'não' || normalized === 'nao' || normalized === 'no' || normalized === 'false' || normalized === 'n';

                            if (isYes) {
                              displayValue = (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                                  ● Sim
                                </span>
                              );
                            } else if (isNo) {
                              displayValue = (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-100">
                                  ● Não
                                </span>
                              );
                            }
                          } else if (cfg.type === 'date') {
                            displayValue = <span className="font-mono text-slate-600">{cellVal}</span>;
                          } else if (cfg.type === 'number') {
                            displayValue = <span className="font-mono text-slate-800">{cellVal}</span>;
                          }
                        }

                        return (
                          <td 
                            key={colIdx} 
                            className={`px-2.5 py-1.5 truncate max-w-[200px] text-slate-700 ${
                              isEditing ? 'text-emerald-950 font-medium' : ''
                            }`}
                            title={cellVal}
                          >
                            {displayValue}
                          </td>
                        );
                      })}

                       {/* Row actions */}
                      <td className="px-2.5 py-1 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 opacity-90 group-hover:opacity-100 transition">
                          {onCloneRow && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCloneRow(item.rowId, item.rowData);
                              }}
                              className="p-1 text-slate-400 hover:text-indigo-650 hover:bg-indigo-50 rounded"
                              title="Copiar/Clonar para a outra planilha ativa"
                            >
                              <Plus className="w-3.5 h-3.5 text-indigo-600" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditRow(item.rowId, item.rowData);
                            }}
                            className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                            title="Editar no Painel"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(e, item.rowId)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Apagar do Google Sheets"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Controls */}
      {headers.length > 0 && (
        <div className="p-2.5 border-t border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/30 text-xs text-slate-500">
          <div className="select-none">
            {sortedRows.length > 0 ? (
              <>
                Mostrando{' '}
                <span className="font-semibold text-slate-700">{(currentPage - 1) * itemsPerPage + 1}</span> a{' '}
                <span className="font-semibold text-slate-700">
                  {Math.min(currentPage * itemsPerPage, sortedRows.length)}
                </span>{' '}
                de <span className="font-semibold text-slate-700">{sortedRows.length}</span> registros
                {rows.length !== sortedRows.length && (
                  <span className="text-slate-400"> (filtrado de {rows.length})</span>
                )}
              </>
            ) : (
              <span>Nenhum registro encontrado</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1 || totalPages <= 1}
              className="p-1 border border-slate-200 bg-white rounded-md disabled:opacity-40 hover:bg-slate-50 transition"
              id="btn-pagination-prev"
            >
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>

            <span className="px-2 font-medium">
              {totalPages > 1 ? `Pág ${currentPage} de ${totalPages}` : `${sortedRows.length} reg.`}
            </span>

            <button
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages || totalPages <= 1}
              className="p-1 border border-slate-200 bg-white rounded-md disabled:opacity-40 hover:bg-slate-50 transition"
              id="btn-pagination-next"
            >
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={pendingDeleteId !== null}
        title="Apagar registro?"
        message="Esta ação é permanente e não pode ser desfeita. O registro será removido do Banco de Dados imediatamente."
        confirmLabel="Apagar"
        cancelLabel="Cancelar"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
