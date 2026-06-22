/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  SlidersHorizontal, 
  HelpCircle, 
  ChevronRight, 
  Save, 
  RefreshCw, 
  Database, 
  CheckCircle2, 
  Settings,
  Link,
  Layers,
  Sparkles,
  Info,
  FileSpreadsheet,
  ArrowRight,
  ShieldCheck,
  Plus
} from 'lucide-react';
import { ColumnConfig, ColumnType, DropdownSourceType, SheetTab, SpreadsheetSession } from '../types';
import { fetchSheetValues, getColumnLetter } from '../lib/sheetsService';

interface FieldsConfigProps {
  token: string | null;
  activeSessions: SpreadsheetSession[];
  onSaveConfigsByTab: (spreadsheetId: string, tabTitle: string, configs: Record<string, ColumnConfig>) => void;
  onShowInMainPanel: (spreadsheetId: string, tabTitle: string) => void;
}

export function FieldsConfig({
  token,
  activeSessions,
  onSaveConfigsByTab,
  onShowInMainPanel
}: FieldsConfigProps) {
  // Current spreadsheet + tab selected for detailed editor
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedTab, setSelectedTab] = useState<string>('');

  // Cached headers for configured tabs, key: "${spreadsheetId}:${tabTitle}"
  const [tabHeaders, setTabHeaders] = useState<Record<string, string[]>>({});
  const [loadingTabHeaders, setLoadingTabHeaders] = useState<Record<string, boolean>>({});

  // Local drafted configs for the selected tab being edited
  const [configs, setConfigs] = useState<Record<string, ColumnConfig>>({});
  const [success, setSuccess] = useState(false);
  const [loadingLookups, setLoadingLookups] = useState(false);
  
  // Cached lookup target headers, key: "${spreadsheetId}:${tabTitle}"
  const [lookupHeaders, setLookupHeaders] = useState<Record<string, string[]>>({});

  // Active selected column inside the active editor
  const [activeHeader, setActiveHeader] = useState<string | null>(null);

  // Set default selected session and tab on load/change
  useEffect(() => {
    if (activeSessions.length > 0) {
      if (!selectedSessionId || !activeSessions.some(s => s.spreadsheetId === selectedSessionId)) {
        const firstSession = activeSessions[0];
        setSelectedSessionId(firstSession.spreadsheetId);
        setSelectedTab(firstSession.primaryTab || firstSession.tabs[0]?.title || '');
      }
    } else {
      setSelectedSessionId('');
      setSelectedTab('');
    }
  }, [activeSessions]);

  // Load target session + tab headers lazily
  const loadTabHeaders = async (spreadsheetId: string, tabName: string) => {
    if (!spreadsheetId || !tabName) return;
    const cacheKey = `${spreadsheetId}:${tabName}`;
    if (tabHeaders[cacheKey]) return; // already cached

    if (!token) {
      // Bypassed if offline/logged out, initialize empty structure to avoid infinite loader
      setTabHeaders(prev => ({ ...prev, [cacheKey]: [] }));
      return;
    }

    setLoadingTabHeaders(prev => ({ ...prev, [cacheKey]: true }));
    try {
      const data = await fetchSheetValues(spreadsheetId, `${tabName}!A1:Z3`, token);
      if (data.headers && data.headers.length > 0) {
        setTabHeaders(prev => ({ ...prev, [cacheKey]: data.headers }));
      } else {
        setTabHeaders(prev => ({ ...prev, [cacheKey]: [] }));
      }
    } catch (err) {
      console.error(`Erro ao carregar colunas para ${tabName}:`, err);
      setTabHeaders(prev => ({ ...prev, [cacheKey]: [] }));
    } finally {
      setLoadingTabHeaders(prev => ({ ...prev, [cacheKey]: false }));
    }
  };

  // Pre-load headers for all tabs across all active sessions to build a complete relations overview
  useEffect(() => {
    if (activeSessions.length > 0) {
      activeSessions.forEach(session => {
        session.tabs.forEach(tab => {
          loadTabHeaders(session.spreadsheetId, tab.title);
        });
      });
    }
  }, [activeSessions, token]);

  const currentCacheKey = `${selectedSessionId}:${selectedTab}`;
  const currentHeaders = tabHeaders[currentCacheKey] || [];
  const isLoadingHeaders = loadingTabHeaders[currentCacheKey];

  // Sync edits when active table changes of loaded headers update
  useEffect(() => {
    if (!selectedSessionId || !selectedTab) return;
    
    const sess = activeSessions.find(s => s.spreadsheetId === selectedSessionId);
    if (!sess) return;

    const activeConfigs = sess.columnsConfigsByTab?.[selectedTab] || {};
    const initialized: Record<string, ColumnConfig> = {};
    
    for (const h of currentHeaders) {
      if (activeConfigs[h]) {
        initialized[h] = { ...activeConfigs[h] };
      } else {
        initialized[h] = {
          columnName: h,
          type: 'text',
          currency: '€',
          dropdownSource: 'manual',
          dropdownManualOptions: []
        };
      }
    }
    setConfigs(initialized);

    if (currentHeaders.length > 0) {
      if (!activeHeader || !currentHeaders.includes(activeHeader)) {
        setActiveHeader(currentHeaders[0]);
      }
    } else {
      setActiveHeader(null);
    }
  }, [selectedSessionId, selectedTab, currentHeaders, activeSessions]);

  // Load target dropdown relation lookup headers lazily
  const ensureSupportingHeadersLoaded = async (targetSpreadsheetId: string, tabName: string) => {
    if (!targetSpreadsheetId || !tabName) return;
    const cacheKey = `${targetSpreadsheetId}:${tabName}`;
    if (lookupHeaders[cacheKey]) return; // cached

    if (!token) return;

    setLoadingLookups(true);
    try {
      const data = await fetchSheetValues(targetSpreadsheetId, `${tabName}!A1:Z3`, token);
      let headersList: string[] = [];
      if (data.headers && data.headers.length > 0) {
        headersList = data.headers;
      } else {
        headersList = Array.from({ length: 26 }, (_, i) => getColumnLetter(i));
      }
      setLookupHeaders(prev => ({ ...prev, [cacheKey]: headersList }));
    } catch (err) {
      console.error(`Erro ao buscar cabeçalhos auxiliares para ${tabName}:`, err);
    } finally {
      setLoadingLookups(false);
    }
  };

  const lookupRelSpreadsheetId = (activeHeader && configs[activeHeader]?.type === 'dropdown' && configs[activeHeader]?.dropdownSource === 'connection')
    ? (configs[activeHeader]?.dropdownConnectionSpreadsheetId || selectedSessionId)
    : null;

  const lookupRelTab = (activeHeader && configs[activeHeader]?.type === 'dropdown' && configs[activeHeader]?.dropdownSource === 'connection')
    ? configs[activeHeader]?.dropdownConnectionTab
    : null;

  useEffect(() => {
    if (lookupRelSpreadsheetId && lookupRelTab) {
      ensureSupportingHeadersLoaded(lookupRelSpreadsheetId, lookupRelTab);
    }
  }, [lookupRelSpreadsheetId, lookupRelTab, token]);

  // Automatically load lookups headers when target values load
  useEffect(() => {
    if (activeHeader && configs[activeHeader]) {
      const cfg = configs[activeHeader];
      if (
        cfg.type === 'dropdown' &&
        cfg.dropdownSource === 'connection' &&
        cfg.dropdownConnectionTab
      ) {
        const targetId = cfg.dropdownConnectionSpreadsheetId || selectedSessionId;
        const cacheKey = `${targetId}:${cfg.dropdownConnectionTab}`;
        const cols = lookupHeaders[cacheKey];
        if (cols && cols.length > 0 && !cfg.dropdownConnectionColumn) {
          setConfigs(prev => {
            const current = prev[activeHeader];
            if (current && !current.dropdownConnectionColumn) {
              const updated = {
                ...current,
                dropdownConnectionColumn: cols[0]
              };
              onSaveConfigsByTab(selectedSessionId, selectedTab, { ...prev, [activeHeader]: updated });
              return { ...prev, [activeHeader]: updated };
            }
            return prev;
          });
        }
      }
    }
  }, [activeHeader, lookupHeaders, configs, selectedSessionId, selectedTab]);

  const handleUpdateFieldType = (header: string, type: ColumnType) => {
    setConfigs(prev => {
      const current = prev[header] || { columnName: header, type: 'text' };
      const updated = {
        ...current,
        type,
        currency: type === 'money' ? (current.currency || '€') : undefined,
        dropdownSource: type === 'dropdown' ? (current.dropdownSource || 'manual') : undefined,
        dropdownManualOptions: type === 'dropdown' ? (current.dropdownManualOptions || []) : undefined,
        dropdownConnectionSpreadsheetId: type === 'dropdown' ? (current.dropdownConnectionSpreadsheetId || selectedSessionId) : undefined,
        dropdownConnectionTab: type === 'dropdown' ? (current.dropdownConnectionTab || '') : undefined,
        dropdownConnectionColumn: type === 'dropdown' ? (current.dropdownConnectionColumn || '') : undefined,
      };

      const next = { ...prev, [header]: updated };
      onSaveConfigsByTab(selectedSessionId, selectedTab, next);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
      return next;
    });
  };

  const handleUpdateLookupSpreadsheet = (header: string, targetSpreadsheetId: string) => {
    setConfigs(prev => {
      const current = prev[header] || { columnName: header, type: 'dropdown' };
      const targetSession = activeSessions.find(s => s.spreadsheetId === targetSpreadsheetId);
      const defaultTab = targetSession?.tabs[0]?.title || '';
      
      const updated = {
        ...current,
        dropdownConnectionSpreadsheetId: targetSpreadsheetId,
        dropdownConnectionTab: defaultTab,
        dropdownConnectionColumn: ''
      };

      const next = { ...prev, [header]: updated };
      onSaveConfigsByTab(selectedSessionId, selectedTab, next);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
      
      if (targetSpreadsheetId && defaultTab) {
        ensureSupportingHeadersLoaded(targetSpreadsheetId, defaultTab);
      }
      return next;
    });
  };

  const handleUpdateLookupTab = (header: string, tabName: string) => {
    setConfigs(prev => {
      const current = prev[header] || { columnName: header, type: 'dropdown' };
      const targetId = current.dropdownConnectionSpreadsheetId || selectedSessionId;
      const cacheKey = `${targetId}:${tabName}`;
      const list = lookupHeaders[cacheKey] || [];
      const updated = {
        ...current,
        dropdownConnectionTab: tabName,
        dropdownConnectionColumn: list[0] || ''
      };
      
      const next = { ...prev, [header]: updated };
      onSaveConfigsByTab(selectedSessionId, selectedTab, next);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
      
      ensureSupportingHeadersLoaded(targetId, tabName);
      return next;
    });
  };

  const handleUpdateLookupColumn = (header: string, colName: string) => {
    setConfigs(prev => {
      const current = prev[header] || { columnName: header, type: 'dropdown' };
      const updated = {
        ...current,
        dropdownConnectionColumn: colName
      };

      const next = { ...prev, [header]: updated };
      onSaveConfigsByTab(selectedSessionId, selectedTab, next);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
      return next;
    });
  };

  const handleUpdateManualOptions = (header: string, commaString: string) => {
    const parsed = commaString
      .split(',')
      .map(o => o.trim())
      .filter(o => o.length > 0);

    setConfigs(prev => {
      const current = prev[header] || { columnName: header, type: 'dropdown' };
      const updated = {
        ...current,
        dropdownManualOptions: parsed
      };

      const next = { ...prev, [header]: updated };
      onSaveConfigsByTab(selectedSessionId, selectedTab, next);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
      return next;
    });
  };

  return (
    <div className="h-full flex flex-col space-y-4 overflow-y-auto pr-1 pb-6 scrollbar-thin">
      
      {/* 1. Header and Meta Info */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            Configuração de Relacionamentos e Validações
          </h2>
          <p className="text-[11px] text-slate-450 mt-0.5">
            Gerencie colunas, tipos de entrada (moedas, IDs) e conecte dropdowns entre planilhas diferentes em um painel único.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!token && (
            <div className="px-2.5 py-1 bg-amber-50 text-amber-700 text-[9.5px] font-bold rounded-lg border border-amber-100 flex items-center gap-1.5 animate-pulse">
              Modo Configuração Rápida (Offline)
            </div>
          )}
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-800 text-[10px] font-bold rounded-lg border border-emerald-100 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Salvo Automático Ativo
          </div>
        </div>
      </div>

      {success && (
        <div className="py-2.5 px-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-800 flex items-center gap-2 animate-fadeIn shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Configuração atualizada e salva instantaneamente!</span>
        </div>
      )}

      {/* 2. Visual Unified Schema Monitor (Ver todas ao mesmo tempo para poder conectar) */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-slate-800">
              Mapa Geral de Relacionamentos e Conexões
            </span>
          </div>
          <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">
            Visão Geral Simultânea ({activeSessions.length} planilhas)
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-200 p-6 rounded-lg text-center text-xs text-slate-400">
            Nenhuma planilha conectada ao sistema. Acesse o menu "Conector" para adicionar planilhas.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeSessions.map((sessionItem) => (
              <div 
                key={sessionItem.spreadsheetId} 
                className={`bg-white border rounded-xl p-3 transition-all ${
                  selectedSessionId === sessionItem.spreadsheetId 
                    ? 'ring-1.5 ring-indigo-600/80 border-indigo-200 shadow-3xs' 
                    : 'border-slate-200'
                }`}
              >
                {/* Header of Spreadsheet */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2.5">
                  <div className="min-w-0 pr-1">
                    <h3 className="text-xs font-black text-slate-800 truncate" title={sessionItem.spreadsheetTitle}>
                      {sessionItem.spreadsheetTitle}
                    </h3>
                    <p className="text-[8.5px] text-slate-400 font-mono truncate leading-none mt-0.5">
                      ID: {sessionItem.spreadsheetId.slice(0, 10)}...
                    </p>
                  </div>
                  <span className="bg-slate-50 text-slate-600 text-[8px] font-bold px-1.5 py-0.2 rounded-md border border-slate-100 shrink-0">
                    {sessionItem.tabs.length} abas
                  </span>
                </div>

                {/* List of tabs and relationships */}
                <div className="space-y-2">
                  {sessionItem.tabs.map((t) => {
                    const isTabCurrent = selectedSessionId === sessionItem.spreadsheetId && selectedTab === t.title;
                    const tabConfigs = sessionItem.columnsConfigsByTab?.[t.title] || {};
                    const configEntries = Object.entries(tabConfigs);

                    // Find crossing relations where dropdown pulls data from other sheets
                    const crossLookups = configEntries.filter(
                      ([_, cfg]) => cfg.type === 'dropdown' && cfg.dropdownSource === 'connection'
                    );

                    return (
                      <div 
                        key={t.title} 
                        onClick={() => {
                          setSelectedSessionId(sessionItem.spreadsheetId);
                          setSelectedTab(t.title);
                        }}
                        className={`p-2 rounded-lg border text-[11px] transition-all cursor-pointer ${
                          isTabCurrent 
                            ? 'bg-indigo-650 border-indigo-700 text-white font-bold' 
                            : 'bg-slate-50/50 hover:bg-slate-50 border-slate-100 hover:border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="truncate flex items-center gap-1">
                            <Layers className={`w-3 h-3 shrink-0 ${isTabCurrent ? 'text-white' : 'text-slate-400'}`} />
                            {t.title}
                          </span>
                          <span className={`text-[8.5px] font-bold px-1 rounded-sm ${
                            isTabCurrent ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                          }`}>
                            {configEntries.length} colunas
                          </span>
                        </div>

                        {/* Relations badges */}
                        {crossLookups.length > 0 && (
                          <div className="mt-1.5 pt-1.5 border-t border-dashed border-slate-200/40 space-y-1">
                            {crossLookups.map(([colName, cfg]) => {
                              const targetSpreadsheetId = cfg.dropdownConnectionSpreadsheetId || sessionItem.spreadsheetId;
                              const targetSpreadsheet = activeSessions.find(s => s.spreadsheetId === targetSpreadsheetId);
                              const targetSpreadsheetTitle = targetSpreadsheet ? targetSpreadsheet.spreadsheetTitle : 'Mesma';

                              return (
                                <div 
                                  key={colName} 
                                  className={`text-[8px] font-medium flex items-center gap-1 flex-wrap ${
                                    isTabCurrent ? 'text-indigo-200' : 'text-slate-500'
                                  }`}
                                  title={`A coluna "${colName}" puxa valores de "${targetSpreadsheetTitle}" -> "${cfg.dropdownConnectionTab}"`}
                                >
                                  <Link className="w-2 h-2 shrink-0 text-emerald-500" />
                                  <span className="font-bold underline truncate max-w-[50px]">{colName}</span>
                                  <ArrowRight className="w-1.5 h-1.5 shrink-0" />
                                  <span className="truncate max-w-[60px]" style={{ fontStyle: 'italic' }}>
                                    {targetSpreadsheetTitle.slice(0, 10)} ▸ {cfg.dropdownConnectionTab}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Columns & Configuration detailed editor */}
      {selectedSessionId && selectedTab ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-0">
          
          {/* Columns Selector on active tab */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-3 flex flex-col h-[400px]">
            <div className="px-2 py-1.5 border-b border-slate-100 flex items-center justify-between shrink-0 mb-2">
              <span className="text-[10px] uppercase font-bold text-slate-500">
                Campos de: {selectedTab}
              </span>
              <button
                onClick={() => onShowInMainPanel(selectedSessionId, selectedTab)}
                className="text-[10px] text-indigo-600 hover:text-indigo-850 hover:underline font-bold"
                title="Exibe esta aba ativa no Painel Grid de dados"
              >
                Visualizar Grade ➔
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin select-none">
              {isLoadingHeaders ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1 text-slate-300" />
                  Buscando colunas do Sheets...
                </div>
              ) : currentHeaders.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Aba vazia ou sem cabeçalhos de coluna na primeira linha.
                </div>
              ) : (
                currentHeaders.map((header) => {
                  const cfg = configs[header] || { type: 'text' };
                  const isActive = activeHeader === header;
                  return (
                    <button
                      key={header}
                      onClick={() => setActiveHeader(header)}
                      type="button"
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-all cursor-pointer ${
                        isActive 
                          ? 'bg-slate-900 border-slate-900 text-white font-semibold' 
                          : 'bg-white hover:bg-slate-50 border-slate-200 border text-slate-700'
                      }`}
                    >
                      <div className="min-w-0 pr-1 text-left">
                        <p className="truncate font-bold leading-tight">{header || '(Vazio)'}</p>
                        <p className={`text-[9px] mt-0.5 font-medium leading-none ${isActive ? 'text-slate-300' : 'text-slate-450'}`}>
                          {cfg.type === 'text' && 'Texto Curto'}
                          {cfg.type === 'long_text' && 'Texto Longo'}
                          {cfg.type === 'number' && 'Número'}
                          {cfg.type === 'money' && `Moeda (${cfg.currency})`}
                          {cfg.type === 'date' && 'Data'}
                          {cfg.type === 'boolean' && 'Sim/Não'}
                          {cfg.type === 'dropdown' && `Dropdown: ${cfg.dropdownSource === 'connection' ? 'Planilha' : 'Manual'}`}
                          {cfg.type === 'auto_id' && 'ID Automático'}
                        </p>
                      </div>
                      <ChevronRight className={`w-3.5 h-3.5 transition-all shrink-0 ${isActive ? 'rotate-90 text-white' : 'text-slate-300'}`} />
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Configuration Setup Form */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 flex flex-col space-y-4">
            {activeHeader && configs[activeHeader] ? (
              <>
                <div className="border-b border-slate-100 pb-2 flex items-center justify-between shrink-0">
                  <div>
                    <span className="text-[10px] font-bold text-indigo-650 uppercase tracking-wider">
                      Editor de Propriedade
                    </span>
                    <h3 className="text-sm font-black text-slate-800 mt-0.5">{activeHeader}</h3>
                  </div>
                  <span className="text-[10px] bg-slate-100 text-slate-500 font-mono px-2 py-0.5 rounded-md">
                    Tipo: {configs[activeHeader].type.toUpperCase()}
                  </span>
                </div>

                {/* Field Type Selection grid */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-705">
                    Modo e Validação do Campo
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'text', label: 'Texto Curto', desc: 'Inputs normais' },
                      { id: 'long_text', label: 'Texto Longo', desc: 'Caixas de notas' },
                      { id: 'number', label: 'Número', desc: 'Apenas algarismos' },
                      { id: 'money', label: 'Moeda', desc: 'Moedas e dízimos' },
                      { id: 'date', label: 'Data', desc: 'Seletor calendário' },
                      { id: 'boolean', label: 'Sim/Não', desc: 'Checkbox booleano' },
                      { id: 'dropdown', label: 'Dropdown / Listas', desc: 'Seleção em menu' },
                      { id: 'auto_id', label: 'ID Automático', desc: 'Incremental auto-ID' },
                    ].map((item) => {
                      const isSelected = configs[activeHeader].type === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleUpdateFieldType(activeHeader, item.id as ColumnType)}
                          className={`p-2 text-left border rounded-lg transition-all cursor-pointer ${
                            isSelected 
                              ? 'border-indigo-600 bg-indigo-50/10 ring-1 ring-indigo-600' 
                              : 'border-slate-200 hover:bg-slate-50 bg-white'
                          }`}
                        >
                          <p className="text-[11px] font-bold text-slate-800 leading-tight">{item.label}</p>
                          <p className="text-[9px] text-slate-400 mt-0.5 leading-none">{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Money options */}
                {configs[activeHeader].type === 'money' && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200/50 rounded-xl space-y-2 animate-fadeIn text-xs">
                    <h4 className="font-bold text-slate-800">Símbolo Monetário</h4>
                    <select
                      value={configs[activeHeader].currency || '€'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConfigs(prev => {
                          const next = {
                            ...prev,
                            [activeHeader]: { ...prev[activeHeader], currency: val }
                          };
                          onSaveConfigsByTab(selectedSessionId, selectedTab, next);
                          return next;
                        });
                      }}
                      className="p-2 border border-slate-200 rounded-lg bg-white w-full sm:w-1/2 focus:outline-hidden"
                    >
                      <option value="€">Euro (€)</option>
                      <option value="R$">Real (R$)</option>
                      <option value="$">Dólar ($)</option>
                      <option value="£">Libra (£)</option>
                      <option value="Kz">Kwanza (Kz)</option>
                    </select>
                  </div>
                )}

                {/* Dropdown multi-table mappings (Crucial cross-lookup!) */}
                {configs[activeHeader].type === 'dropdown' && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5 animate-fadeIn text-xs">
                    <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Settings className="w-3.5 h-3.5 text-indigo-600" />
                      Fonte dos Registros Suspensos
                    </h4>

                    <div className="flex gap-4 border-b border-slate-200 pb-2.5">
                      <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                        <input
                          type="radio"
                          name="dropdownSource"
                          checked={configs[activeHeader].dropdownSource === 'manual'}
                          onChange={() => {
                            setConfigs(prev => {
                              const next = {
                                ...prev,
                                [activeHeader]: { ...prev[activeHeader], dropdownSource: 'manual' }
                              };
                              onSaveConfigsByTab(selectedSessionId, selectedTab, next);
                              return next;
                            });
                          }}
                          className="text-indigo-600 focus:ring-indigo-500"
                        />
                        Manual (Lista fixa)
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                        <input
                          type="radio"
                          name="dropdownSource"
                          checked={configs[activeHeader].dropdownSource === 'connection'}
                          onChange={() => {
                            setConfigs(prev => {
                              const next = {
                                ...prev,
                                [activeHeader]: { 
                                  ...prev[activeHeader], 
                                  dropdownSource: 'connection',
                                  dropdownConnectionSpreadsheetId: prev[activeHeader].dropdownConnectionSpreadsheetId || selectedSessionId,
                                }
                              };
                              onSaveConfigsByTab(selectedSessionId, selectedTab, next);
                              return next;
                            });
                          }}
                          className="text-indigo-600 focus:ring-indigo-500"
                        />
                        Planilha Relacional (Qualquer planilha conectada!)
                      </label>
                    </div>

                    {configs[activeHeader].dropdownSource === 'manual' ? (
                      <div className="space-y-1">
                        <label className="block font-bold text-slate-500 text-[10px] uppercase">Opções (separadas por vírgula)</label>
                        <input
                          type="text"
                          defaultValue={(configs[activeHeader].dropdownManualOptions || []).join(', ')}
                          onBlur={(e) => handleUpdateManualOptions(activeHeader, e.target.value)}
                          placeholder="Ex: Novo, Pendente, Vendido, Cancelado"
                          className="w-full text-xs p-2.5 border border-slate-200 rounded-lg bg-white"
                        />
                        <p className="text-[10px] text-slate-400">Pressione enter ou altere o foco para salvar.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="font-bold text-slate-500 text-[9.5px] uppercase block">1. Selecionar Planilha</label>
                          <select
                            value={configs[activeHeader].dropdownConnectionSpreadsheetId || selectedSessionId}
                            onChange={(e) => handleUpdateLookupSpreadsheet(activeHeader, e.target.value)}
                            className="w-full text-[11px] p-2 border border-slate-200 rounded-lg bg-white"
                          >
                            {activeSessions.map(s => (
                              <option key={s.spreadsheetId} value={s.spreadsheetId}>{s.spreadsheetTitle}</option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-500 text-[9.5px] uppercase block">2. Selecionar Aba</label>
                          <select
                            value={configs[activeHeader].dropdownConnectionTab || ''}
                            onChange={(e) => handleUpdateLookupTab(activeHeader, e.target.value)}
                            className="w-full text-[11px] p-2 border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="">-- Escolher Aba --</option>
                            {(activeSessions.find(s => s.spreadsheetId === (configs[activeHeader].dropdownConnectionSpreadsheetId || selectedSessionId))?.tabs || []).map(t => (
                              <option key={t.sheetId} value={t.title}>{t.title}</option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-500 text-[9.5px] uppercase block">3. Coluna de Chaves</label>
                          <select
                            value={configs[activeHeader].dropdownConnectionColumn || ''}
                            onChange={(e) => handleUpdateLookupColumn(activeHeader, e.target.value)}
                            className="w-full text-[11px] p-2 border border-slate-200 rounded-lg bg-white"
                            disabled={loadingLookups}
                          >
                            <option value="">-- Escolher Coluna --</option>
                            {(() => {
                              const targetId = configs[activeHeader].dropdownConnectionSpreadsheetId || selectedSessionId;
                              const targetTab = configs[activeHeader].dropdownConnectionTab || '';
                              const cacheKey = `${targetId}:${targetTab}`;
                              const headersList = lookupHeaders[cacheKey] || tabHeaders[cacheKey] || [];
                              return headersList.map(h => (
                                <option key={h} value={h}>{h}</option>
                              ));
                            })()}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-12 text-slate-455 text-xs">
                Selecione uma coluna ao lado para editar suas propriedades de tipagem e dropdowns.
              </div>
            )}
          </div>

        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-400">
          Clique em uma das abas de planilhas conectadas no mapa acima para abrir seu editor detalhado de colunas.
        </div>
      )}

    </div>
  );
}
