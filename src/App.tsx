/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  Database, 
  Settings, 
  User as UserIcon, 
  LogOut, 
  RefreshCw, 
  Check, 
  AlertCircle,
  HelpCircle,
  TrendingUp,
  Award,
  BookOpen,
  SlidersHorizontal,
  Layers,
  Sparkles,
  ChevronRight,
  Trash2,
  Link,
  Plus,
  Play,
  Grid,
  Info,
  Layers3,
  Copy,
  FolderSync
} from 'lucide-react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';

import { initAuth, googleSignIn, logout } from './lib/sheetsAuth';
import { fetchSheetValues, appendRow, updateRow, deleteRow } from './lib/sheetsService';
import { SpreadsheetSession, SpreadsheetData, ColumnConfig } from './types';

// Component imports
import { SpreadsheetFileList } from './components/SpreadsheetFileList';
import { SpreadsheetTable } from './components/SpreadsheetTable';
import { SidebarForm } from './components/SidebarForm';
import { FieldsConfig } from './components/FieldsConfig';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const isIframe = typeof window !== 'undefined' && window.self !== window.top;

  // Layout Tab Navigation View: 'main' | 'connector' | 'config'
  const [activeView, setActiveView] = useState<'main' | 'connector' | 'config'>('main');

  // History of all connected spreadsheet configurations (salvar todas as conexões)
  const [savedConnections, setSavedConnections] = useState<SpreadsheetSession[]>(() => {
    const saved = localStorage.getItem('sinc_sheet_saved_connections');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  // Array of currently active connected spreadsheets in the app
  const [activeSessions, setActiveSessions] = useState<SpreadsheetSession[]>(() => {
    const saved = localStorage.getItem('sinc_sheet_active_sessions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    
    // Migration fallback from older state
    const initialList: SpreadsheetSession[] = [];
    const legacyPrimary = localStorage.getItem('sinc_sheet_session');
    const legacySecondary = localStorage.getItem('sinc_sheet_session_secondary');
    
    if (legacyPrimary) {
      try {
        initialList.push(JSON.parse(legacyPrimary));
      } catch (e) {}
    }
    if (legacySecondary) {
      try {
        initialList.push(JSON.parse(legacySecondary));
      } catch (e) {}
    }
    
    if (initialList.length === 0) {
      const savedConnsStr = localStorage.getItem('sinc_sheet_saved_connections');
      if (savedConnsStr) {
        try {
          const conns = JSON.parse(savedConnsStr);
          if (Array.isArray(conns) && conns.length > 0) {
            initialList.push(conns[0]);
          }
        } catch (e) {}
      }
    }
    return initialList;
  });

  // Track currently selected and viewed active spreadsheet ID
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    const saved = localStorage.getItem('sinc_sheet_selected_session_id');
    if (saved) return saved;
    return activeSessions[0]?.spreadsheetId || '';
  });

  // Main viewed spreadsheet session computed safely
  const currentSession = activeSessions.find(s => s.spreadsheetId === selectedSessionId) || activeSessions[0] || null;

  // Table Data State
  const [primaryData, setPrimaryData] = useState<SpreadsheetData>({
    headers: [],
    rows: [],
    sheetName: '',
  });
  const [loadingData, setLoadingData] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Resolved dynamic lookups for Dropdowns (e.g. choice lists)
  const [resolvedLookupOptions, setResolvedLookupOptions] = useState<Record<string, string[]>>({});

  // Sidebar Form Selection states
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null); // 1-based sheet row num
  const [selectedRowData, setSelectedRowData] = useState<string[]>([]);
  const [savingRow, setSavingRow] = useState(false);
  const [isFormDrawerOpen, setIsFormDrawerOpen] = useState(false);

  // State to track row cloning modal picker
  const [cloningRowData, setCloningRowData] = useState<string[] | null>(null);

  // Sync state variations to localStorage in continuous effects
  useEffect(() => {
    localStorage.setItem('sinc_sheet_active_sessions', JSON.stringify(activeSessions));
    
    // Automatically keep history backup in sync
    if (activeSessions.length > 0) {
      setSavedConnections(prev => {
        let scList = [...prev];
        activeSessions.forEach(session => {
          const idx = scList.findIndex(c => c.spreadsheetId === session.spreadsheetId);
          if (idx > -1) {
            scList[idx] = {
              ...scList[idx],
              ...session,
              columnsConfigsByTab: {
                ...(scList[idx].columnsConfigsByTab || {}),
                ...(session.columnsConfigsByTab || {})
              }
            };
          } else {
            scList.push(session);
          }
        });
        localStorage.setItem('sinc_sheet_saved_connections', JSON.stringify(scList));
        return scList;
      });
    }
  }, [activeSessions]);

  useEffect(() => {
    if (selectedSessionId) {
      localStorage.setItem('sinc_sheet_selected_session_id', selectedSessionId);
    } else {
      localStorage.removeItem('sinc_sheet_selected_session_id');
    }
  }, [selectedSessionId]);

  // Auth bootstrap on mount
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, currentAccessToken) => {
        setUser(currentUser);
        setToken(currentAccessToken);
        setNeedsAuth(false);
        setAuthError(null);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        // DO NOT wipe activeSessions or selectedSessionId here! This keeps them fully persistent offline
      }
    );
    return () => unsubscribe();
  }, []);

  // Sync / Loader block for the active sheet data
  const loadActiveTableData = async (
    targetSession = currentSession,
    activeToken = token
  ) => {
    if (!targetSession || !activeToken) {
      setPrimaryData({ headers: [], rows: [], sheetName: '' });
      setResolvedLookupOptions({});
      return;
    }
    setLoadingData(true);
    setErrorText(null);
    try {
      const data = await fetchSheetValues(targetSession.spreadsheetId, targetSession.primaryTab, activeToken);
      setPrimaryData(data);
      // Automatically refresh matching choice suggestions
      await loadAllResolvedOptions(targetSession, activeToken);
    } catch (err: any) {
      console.error(err);
      setErrorText('Erro ao ler a tabela: ' + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  // Sync data whenever active session (or selected worksheet tab within the session) changes
  useEffect(() => {
    if (token && currentSession) {
      loadActiveTableData(currentSession, token);
    } else {
      setPrimaryData({ headers: [], rows: [], sheetName: '' });
      setResolvedLookupOptions({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSessionId, currentSession?.primaryTab, token]);

  // Load and load lookup references to populate choice selector lists in form inputs
  const loadAllResolvedOptions = async (activeSession: SpreadsheetSession, authToken: string) => {
    if (!activeSession || !authToken) {
      setResolvedLookupOptions({});
      return;
    }

    const optionsMap: Record<string, string[]> = {};
    const activeConfigs = activeSession.columnsConfigsByTab?.[activeSession.primaryTab] || activeSession.columnsConfigs || {};
    
    // Find column configs with lookup rule
    const candidates = Object.values(activeConfigs).filter(
      cfg => cfg.type === 'dropdown' && cfg.dropdownSource === 'connection' && cfg.dropdownConnectionTab
    );

    if (candidates.length === 0) {
      setResolvedLookupOptions({});
      return;
    }

    try {
      for (const candidate of candidates) {
        try {
          const targetSpreadsheetId = candidate.dropdownConnectionSpreadsheetId || activeSession.spreadsheetId;
          const tabName = candidate.dropdownConnectionTab!;
          const colName = candidate.dropdownConnectionColumn;
          
          const d = await fetchSheetValues(targetSpreadsheetId, `${tabName}!A1:Z500`, authToken);
          const colIdx = d.headers.indexOf(colName || '');
          if (colIdx > -1) {
            const values = d.rows.map(r => r[colIdx]).filter(v => v !== undefined && v !== '');
            // Unique set of items
            optionsMap[candidate.columnName] = Array.from(new Set(values));
          } else {
            // First column as default if match is empty
            const values = d.rows.map(r => r[0]).filter(v => v !== undefined && v !== '');
            optionsMap[candidate.columnName] = Array.from(new Set(values));
          }
        } catch (e) {
          console.error(`Falha ao buscar lookups para campo ${candidate.columnName}:`, e);
        }
      }
      setResolvedLookupOptions(optionsMap);
    } catch (err) {
      console.error(err);
    }
  };

  // Connects a brand new SpreadsheetSession from list selectors
  const handleSelectSession = (newSession: SpreadsheetSession) => {
    // Check if this sheet has previous saved configs
    const saved = savedConnections.find(c => c.spreadsheetId === newSession.spreadsheetId);
    let sessionWithConfigs = { ...newSession };
    if (saved) {
      sessionWithConfigs = {
        ...newSession,
        columnsConfigsByTab: saved.columnsConfigsByTab || {},
        columnsConfigs: saved.columnsConfigs || {}
      };
    }

    setActiveSessions(prev => {
      const exists = prev.some(s => s.spreadsheetId === newSession.spreadsheetId);
      if (exists) {
        return prev.map(s => s.spreadsheetId === newSession.spreadsheetId ? sessionWithConfigs : s);
      } else {
        return [...prev, sessionWithConfigs];
      }
    });

    setSelectedSessionId(newSession.spreadsheetId);
    if (token) {
      loadActiveTableData(sessionWithConfigs, token);
    }
    setActiveView('main');
  };

  // Adds a previously saved sheet back into the active panel
  const handleSelectSavedConnection = (savedConn: SpreadsheetSession) => {
    setActiveSessions(prev => {
      const exists = prev.some(s => s.spreadsheetId === savedConn.spreadsheetId);
      if (exists) return prev;
      return [...prev, savedConn];
    });
    setSelectedSessionId(savedConn.spreadsheetId);
    if (token) {
      loadActiveTableData(savedConn, token);
    }
    setActiveView('main');
  };

  // Completely deletes a spreadsheet configuration and record history 
  const handleDeleteSavedConnection = (spreadsheetId: string) => {
    const confirmed = window.confirm('Deseja realmente remover esta planilha salva dos seus registros?');
    if (!confirmed) return;
    
    let updatedList: SpreadsheetSession[] = [];
    setSavedConnections(prev => {
      const list = prev.filter(c => c.spreadsheetId !== spreadsheetId);
      localStorage.setItem('sinc_sheet_saved_connections', JSON.stringify(list));
      updatedList = list;
      return list;
    });

    setActiveSessions(prev => prev.filter(s => s.spreadsheetId !== spreadsheetId));

    if (selectedSessionId === spreadsheetId) {
      const nextActive = activeSessions.find(s => s.spreadsheetId !== spreadsheetId);
      if (nextActive) {
        setSelectedSessionId(nextActive.spreadsheetId);
      } else if (updatedList.length > 0) {
        setSelectedSessionId(updatedList[0].spreadsheetId);
        setActiveSessions([updatedList[0]]);
      } else {
        setSelectedSessionId('');
        setActiveSessions([]);
      }
    }
  };

  // Disconnects/closes an active sheet from sidebar tabs without dropping configs
  const handleDisconnectSession = (spreadsheetId: string) => {
    setActiveSessions(prev => {
      const list = prev.filter(s => s.spreadsheetId !== spreadsheetId);
      if (selectedSessionId === spreadsheetId) {
        if (list.length > 0) {
          setSelectedSessionId(list[0].spreadsheetId);
        } else {
          setSelectedSessionId('');
        }
      }
      return list;
    });
  };

  // Save changes done inside FieldsConfig
  const handleSaveConfigsByTab = async (
    spreadsheetId: string, 
    tabTitle: string, 
    updatedConfigs: Record<string, ColumnConfig>
  ) => {
    setActiveSessions(prev => {
      const list = prev.map(s => {
        if (s.spreadsheetId === spreadsheetId) {
          const oldByTab = s.columnsConfigsByTab || {};
          return {
            ...s,
            columnsConfigsByTab: {
              ...oldByTab,
              [tabTitle]: updatedConfigs
            },
            columnsConfigs: tabTitle === s.primaryTab ? updatedConfigs : (s.columnsConfigs || {})
          };
        }
        return s;
      });

      // Keep savedConnections history in sync
      setSavedConnections(scPrev => {
        const scList = scPrev.map(sc => {
          if (sc.spreadsheetId === spreadsheetId) {
            const oldByTab = sc.columnsConfigsByTab || {};
            return {
              ...sc,
              columnsConfigsByTab: {
                ...oldByTab,
                [tabTitle]: updatedConfigs
              },
              columnsConfigs: tabTitle === sc.primaryTab ? updatedConfigs : (sc.columnsConfigs || {})
            };
          }
          return sc;
        });
        localStorage.setItem('sinc_sheet_saved_connections', JSON.stringify(scList));
        return scList;
      });

      // Reload lookups if relevant
      const current = list.find(s => s.spreadsheetId === selectedSessionId);
      if (current && token) {
        loadAllResolvedOptions(current, token);
      }

      return list;
    });
  };

  // Navigates and shows specific Worksheet in main view
  const handleShowInMainPanel = (spreadsheetId: string, tabTitle: string) => {
    setActiveSessions(prev => prev.map(s => {
      if (s.spreadsheetId === spreadsheetId) {
        return { ...s, primaryTab: tabTitle };
      }
      return s;
    }));
    setSelectedSessionId(spreadsheetId);
    setActiveView('main');
  };

  // Switch worksheets inside the active main spreadsheet session
  const handleSwitchTabInSidebar = (tabTitle: string, spreadsheetId: string) => {
    setActiveSessions(prev => prev.map(s => {
      if (s.spreadsheetId === spreadsheetId) {
        return {
          ...s,
          primaryTab: tabTitle,
          columnsConfigs: s.columnsConfigsByTab?.[tabTitle] || {}
        };
      }
      return s;
    }));
    setSelectedSessionId(spreadsheetId);
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      await googleSignIn();
    } catch (err: any) {
      console.error(err);
      setAuthError('Falha no login com Google: ' + err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const isConfirmed = window.confirm('Deseja realmente sair e desconectar sua conta do Google Sheets?');
    if (!isConfirmed) return;
    try {
      await logout();
      setUser(null);
      setToken(null);
      setNeedsAuth(true);
      setPrimaryData({ headers: [], rows: [], sheetName: '' });
      setResolvedLookupOptions({});
    } catch (err) {
      console.error(err);
    }
  };

  // Activates form edit drawer for a row
  const handleEditRowSelect = (rowIndex: number, rowData: string[]) => {
    setSelectedRowIndex(rowIndex);
    // Pads values correctly with headers size
    const padded = primaryData.headers.map((_, idx) => rowData[colIndexMappingFunc(idx)] || '');
    setSelectedRowData(padded);
    setIsFormDrawerOpen(true);
  };

  // Open clean drawer with fresh empty arrays for a new Row addition
  const handleAddNewRow = () => {
    setSelectedRowIndex(null);
    setSelectedRowData(primaryData.headers.map(() => ''));
    setIsFormDrawerOpen(true);
  };

  const colIndexMappingFunc = (index: number) => index;

  // Handles adding or modifying row entries via SidebarForm
  const handleFormSubmit = async (values: string[]) => {
    if (!currentSession || !token) return;
    setSavingRow(true);
    try {
      if (selectedRowIndex === null) {
        // Adding new Row
        // INTUITIVE ENHANCEMENT: Auto incremental ID solver!
        const activeConfigs = currentSession.columnsConfigsByTab?.[currentSession.primaryTab] || currentSession.columnsConfigs || {};
        const finalValues = [...values];
        
        primaryData.headers.forEach((header, idx) => {
          const cfg = activeConfigs[header];
          if (cfg && cfg.type === 'auto_id') {
            // Read highest current number inside this column
            let highest = 0;
            primaryData.rows.forEach(r => {
              const numVal = parseInt(String(r[idx] || '').replace(/[^\d]/g, ''), 10);
              if (!isNaN(numVal) && numVal > highest) {
                highest = numVal;
              }
            });
            finalValues[idx] = String(highest + 1);
          }
        });

        await appendRow(currentSession.spreadsheetId, currentSession.primaryTab, finalValues, token);
        // Instant reload
        await loadActiveTableData(currentSession, token);
        setIsFormDrawerOpen(false);
      } else {
        // Modify existing Row (Row numbers inside spreadsheet are 2-based since Row 1 is headers)
        await updateRow(currentSession.spreadsheetId, currentSession.primaryTab, selectedRowIndex, values, token);
        await loadActiveTableData(currentSession, token);
        setIsFormDrawerOpen(false);
      }
    } catch (err: any) {
      console.error(err);
      throw new Error('Falha ao gravar no Google Sheets: ' + err.message);
    } finally {
      setSavingRow(false);
    }
  };

  // Handles row deletion
  const handleDeleteRow = async (rowIndex: number) => {
    if (!currentSession || !token) return;
    const confirmed = window.confirm(`Deseja realmente apagar o registro da linha ${rowIndex} no Google Sheets?`);
    if (!confirmed) return;
    
    setLoadingData(true);
    try {
      await deleteRow(currentSession.spreadsheetId, currentSession.primaryTab, rowIndex, token);
      await loadActiveTableData(currentSession, token);
    } catch (err: any) {
      console.error(err);
      alert('Erro ao apagar linha: ' + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  // Clone row intelligently from the currently viewed spreadsheet to another active spreadsheet matching headers by name
  const handleCloneRowToOtherConnection = async (rowIndex: number, rowData: string[]) => {
    // Save row data in temporary cloned row select, showing target picker if they have multiple options
    const candidates = activeSessions.filter(s => s.spreadsheetId !== selectedSessionId);
    if (candidates.length === 0) {
      alert('Não há outras planilhas ativas conectadas para receber a cópia. Vincule mais uma planilha antes.');
      return;
    }

    if (candidates.length === 1) {
      // Direct clone to the only other active sheet
      executeDirectRowClone(rowData, candidates[0]);
    } else {
      // Prompt selection
      setCloningRowData(rowData);
    }
  };

  const executeDirectRowClone = async (rowData: string[], targetSession: SpreadsheetSession) => {
    if (!currentSession || !token) return;
    setLoadingData(true);
    try {
      const sourceHeaders = primaryData.headers;
      
      // Fetch target values structure to match accurate column indexes
      const targetData = await fetchSheetValues(targetSession.spreadsheetId, targetSession.primaryTab, token);
      const targetHeaders = targetData.headers;
      
      const mappedValues = targetHeaders.map(targetHeader => {
        const srcIdx = sourceHeaders.indexOf(targetHeader);
        if (srcIdx > -1) {
          return rowData[srcIdx] || '';
        }
        return ''; // Column missing in source, leave cell vacant
      });

      await appendRow(targetSession.spreadsheetId, targetSession.primaryTab, mappedValues, token);
      alert(`Sucesso! Registro clonado com êxito para a planilha "${targetSession.spreadsheetTitle}" (Aba: ${targetSession.primaryTab})!`);
      setCloningRowData(null);
    } catch (err: any) {
      console.error(err);
      alert('Erro ao clonar registro: ' + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  return (
    <div className="h-screen w-screen bg-[#F9FAFB] flex flex-col font-sans text-slate-700 overflow-hidden">
      
      {/* 1. Primary Global Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-2.5 shrink-0 shadow-3xs flex items-center justify-between z-10 select-none">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-indigo-600 rounded-xl flex items-center justify-center text-white">
            <FileSpreadsheet className="w-5 h-5 shrink-0" />
          </div>
          <div className="text-left">
            <h1 className="text-xs font-black text-slate-900 tracking-widest uppercase leading-none">
              SISTEMA INTERNO DE CONEXÕES
            </h1>
            <p className="text-[9px] text-slate-400 font-bold leading-none mt-1">SINC SHEET MASTER</p>
          </div>
        </div>

        {/* Big Navigation Switch */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
          <button
            onClick={() => setActiveView('main')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'main' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-950 hover:bg-white/50'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Painel de Dados</span>
          </button>
          
          <button
            onClick={() => setActiveView('connector')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'connector' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-950 hover:bg-white/50'
            }`}
          >
            <Link className="w-3.5 h-3.5" />
            <span>Conector</span>
            {savedConnections.length > 0 && (
              <span className="bg-indigo-100 text-indigo-700 px-1.5 py-0.2 rounded text-[9px] font-bold">
                {savedConnections.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveView('config')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'config' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-600 hover:text-slate-950 hover:bg-white/50'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Configurações</span>
          </button>
        </div>

        {/* Google Authentication Actions */}
        {user ? (
          <div className="flex items-center gap-2 sm:gap-3 bg-slate-50 border border-slate-200 p-1.5 rounded-2xl select-none transition shrink-0 animate-fadeIn">
            <div className="text-right hidden md:block">
              <p className="text-xs font-extrabold text-slate-800 leading-none">
                {user.displayName || 'Usuário'}
              </p>
              <p className="text-[9px] text-indigo-650 font-bold mt-0.5 max-w-[125px] truncate">
                Conectado ao Sheets
              </p>
            </div>

            {user.photoURL ? (
              <img 
                src={user.photoURL} 
                alt="Profile" 
                className="w-7 h-7 rounded-lg object-cover shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center text-xs font-bold leading-none shrink-0 border border-indigo-100">
                <UserIcon className="w-3.5 h-3.5" />
              </div>
            )}

            <button
              onClick={handleLogout}
              className="p-1.5 hover:bg-white text-slate-400 hover:text-red-500 rounded-lg transition-colors cursor-pointer"
              title="Desconectar Conta Google"
              id="header-logout-btn"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        ) : (
          <button
            onClick={handleLogin}
            disabled={isLoggingIn}
            className="flex items-center gap-2 py-2 px-3 sm:px-4 bg-indigo-650 hover:bg-indigo-700 disabled:bg-slate-200 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-sm shrink-0 select-none"
            id="header-login-btn"
          >
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-3.5 h-3.5 bg-white p-0.5 rounded shrink-0">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
            </svg>
            <span>{isLoggingIn ? 'Autenticando...' : 'Fazer Login Google'}</span>
          </button>
        )}
      </header>

      {/* 2. Main Workspace Frame */}
      <main className="flex-1 p-2 sm:p-4 overflow-hidden bg-slate-50 flex flex-col">
        
        {authError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-600 flex items-center justify-between shrink-0 animate-fadeIn">
            <span className="font-medium">{authError}</span>
            <button onClick={() => setAuthError(null)} className="text-slate-400 hover:text-slate-800">Fechar</button>
          </div>
        )}

        {activeView === 'main' && (
          /* UNIFIED MULTI-TABLE PANEL */
          <div className="flex-1 flex items-stretch overflow-hidden bg-white border border-slate-200 rounded-xl min-h-0">
            
            {/* LEFT SIDEBAR: Unified Active Tables selector */}
            <div className="w-64 bg-slate-50 border-r border-slate-200 p-3.5 flex flex-col space-y-4 h-full overflow-y-auto scrollbar-thin shrink-0 select-none">
              
              <div className="flex items-center justify-between border-b border-slate-200/50 pb-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  Planilhas Ativas ({activeSessions.length})
                </span>
                <span className="text-[9px] bg-slate-200 text-slate-600 px-1 rounded font-bold">Unificadas</span>
              </div>

              {activeSessions.length === 0 ? (
                <div className="py-10 px-2 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl space-y-3">
                  <span className="block leading-relaxed">Você não possui planilhas ativas.</span>
                  <button
                    onClick={() => setActiveView('connector')}
                    className="mx-auto block text-xs bg-indigo-50 border border-indigo-100 hover:bg-indigo-100/50 text-indigo-700 font-bold px-3 py-1.5 rounded-lg transition"
                  >
                    Conectar Planilhas
                  </button>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                  {activeSessions.map((sessionItem) => {
                    const isSessSelected = selectedSessionId === sessionItem.spreadsheetId;
                    return (
                      <div 
                        key={sessionItem.spreadsheetId} 
                        className={`p-2.5 rounded-xl border transition-all ${
                          isSessSelected 
                            ? 'bg-indigo-50/50 border-indigo-400' 
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[9px] font-bold text-indigo-700 uppercase truncate max-w-[130px]" title={sessionItem.spreadsheetTitle}>
                            {sessionItem.spreadsheetTitle}
                          </span>
                          <button
                            onClick={() => handleDisconnectSession(sessionItem.spreadsheetId)}
                            className="text-[9px] text-slate-400 hover:text-red-600 font-bold cursor-pointer"
                            title="Ocultar esta planilha temporariamente"
                          >
                            Ocultar
                          </button>
                        </div>

                        {/* Worksheet subtabs list */}
                        <div className="space-y-1">
                          {sessionItem.tabs.map((tab) => {
                            const isTabActive = isSessSelected && sessionItem.primaryTab === tab.title;
                            return (
                              <button
                                key={tab.sheetId}
                                onClick={() => handleSwitchTabInSidebar(tab.title, sessionItem.spreadsheetId)}
                                className={`w-full text-left px-2 py-1.5 rounded-md border text-[11px] flex items-center justify-between transition-all cursor-pointer ${
                                  isTabActive 
                                    ? 'bg-indigo-650 border-indigo-700 text-white font-bold shadow-3xs' 
                                    : 'bg-white hover:bg-slate-100 border-slate-100 hover:border-slate-200 text-slate-650'
                                }`}
                              >
                                <span className="truncate flex items-center gap-1">
                                  <Layers className={`w-3.5 h-3.5 shrink-0 ${isTabActive ? 'text-white' : 'text-slate-400'}`} />
                                  <span className="truncate">{tab.title}</span>
                                </span>
                                {isTabActive && <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* CENTER PANEL: Grid Table Data (Shares container cleanly, scrolls independently) */}
            <div className="flex-1 flex flex-col h-full overflow-hidden p-3.5 pt-2">
              
              {/* Token verification banner if offline */}
              {!token && (
                <div className="mb-3.5 p-3.5 bg-yellow-50/60 border border-yellow-150 rounded-xl text-xs text-yellow-800 flex items-center justify-between animate-fadeIn shrink-0">
                  <div className="flex items-center gap-2">
                    <Info className="w-4.5 h-4.5 text-yellow-600 shrink-0" />
                    <span><b>Modo Visualização Ativa:</b> Conecte sua conta do Google no topo para exibir e sincronizar registros ao vivo!</span>
                  </div>
                  <button 
                    onClick={handleLogin}
                    className="bg-yellow-100 hover:bg-yellow-200 text-yellow-900 border border-yellow-200 font-bold px-3 py-1.5 rounded-lg text-[10.5px] transition"
                  >
                    Entrar Agora ➔
                  </button>
                </div>
              )}

              {errorText && (
                <div className="mb-3.5 p-3.5 bg-red-50 border border-red-100 rounded-xl text-xs text-red-600 flex items-start gap-2 animate-fadeIn shrink-0">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div className="text-left">
                    <h4 className="font-bold">Ocorreu um erro</h4>
                    <p className="mt-0.5 text-[11px]">{errorText}</p>
                    <button
                      onClick={() => loadActiveTableData(undefined, token!)}
                      className="mt-1.5 text-indigo-650 font-bold hover:underline"
                    >
                      Tentar Novamente
                    </button>
                  </div>
                </div>
              )}

              {currentSession ? (
                <SpreadsheetTable
                  data={primaryData}
                  columnsConfigs={currentSession.columnsConfigsByTab?.[currentSession.primaryTab] || currentSession.columnsConfigs || {}}
                  onRefresh={() => loadActiveTableData(undefined, token!)}
                  onEditRow={handleEditRowSelect}
                  onDeleteRow={handleDeleteRow}
                  onCloneRow={handleCloneRowToOtherConnection}
                  loading={loadingData}
                  selectedRowIndex={selectedRowIndex}
                  onAddNewRow={handleAddNewRow}
                />
              ) : (
                <div className="flex-1 bg-white border border-slate-200 rounded-xl flex flex-col items-center justify-center p-8 text-center text-slate-400">
                  <Layers3 className="w-12 h-12 text-slate-300 mb-3 animate-pulse" />
                  <h3 className="font-bold text-slate-700">Selecione uma Planilha Ativa</h3>
                  <p className="text-xs text-slate-450 max-w-sm mt-1 mx-auto leading-relaxed">
                    Você ainda não tem nenhuma planilha selecionada ou ativada na barra lateral. Clique em <b>Conector</b> no topo para vincular novas tabelas!
                  </p>
                  <button 
                    onClick={() => setActiveView('connector')}
                    className="mt-4 bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs px-4 py-2.5 rounded-lg transition shadow-xs cursor-pointer"
                  >
                    Abrir Conetor de Tabelas
                  </button>
                </div>
              )}
            </div>

            {/* SLIDING FORM SIDE DRAWER FOR NEW AND EDIT OPERATIONS (REPLACES STATIC COLUMN) */}
            <AnimatePresence>
              {isFormDrawerOpen && (
                <motion.div
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', damping: 20, stiffness: 100 }}
                  className="w-96 border-l border-slate-200 shadow-xl bg-white h-full relative z-20 shrink-0 flex flex-col"
                >
                  <SidebarForm
                    primaryHeaders={primaryData.headers}
                    rowNum={selectedRowIndex}
                    initialValues={selectedRowData}
                    columnsConfigs={currentSession?.columnsConfigsByTab?.[currentSession.primaryTab] || currentSession?.columnsConfigs || {}}
                    resolvedLookupOptions={resolvedLookupOptions}
                    onSubmit={handleFormSubmit}
                    onCancel={() => setIsFormDrawerOpen(false)}
                    saving={savingRow}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {activeView === 'connector' && (
          /* WORKSPACE SPREADSHEETS CONNECTOR */
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch overflow-hidden min-h-0">
            
            {/* Left side: Search and select spreadsheets files in Google Drive */}
            <div className="lg:col-span-7 flex flex-col h-full overflow-hidden">
              <SpreadsheetFileList
                token={token || ''}
                onSessionSelect={handleSelectSession}
                activeSessions={activeSessions}
              />
            </div>

            {/* Right side: Persistent Workspace configs saved cache history manager */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col h-full overflow-hidden">
              <div className="border-b border-slate-150 pb-3 mb-4 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-emerald-600" />
                    Histórico Geral de Planilhas Vinculadas
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Todas as configurações estruturais são salvas permanentemente no seu dispositivo.</p>
                </div>
                <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full select-none">
                  {savedConnections.length} salvas
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
                {savedConnections.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 border border-dashed border-slate-150 rounded-lg text-xs">
                    Nenhuma planilha no histórico de vínculos ainda.
                  </div>
                ) : (
                  savedConnections.map((conn) => {
                    const isActive = activeSessions.some(s => s.spreadsheetId === conn.spreadsheetId);
                    return (
                      <div 
                        key={conn.spreadsheetId} 
                        className={`p-3.5 rounded-xl border transition-all text-xs flex flex-col space-y-2.5 ${
                          isActive 
                            ? 'bg-slate-50/50 border-slate-200' 
                            : 'bg-white border-slate-150 hover:bg-slate-50/20'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="min-w-0 pr-2 text-left">
                            <h4 className="font-extrabold text-slate-800 truncate" title={conn.spreadsheetTitle}>
                              {conn.spreadsheetTitle}
                            </h4>
                            <p className="text-[9px] text-slate-400 font-mono truncate leading-none mt-1">
                              ID: {conn.spreadsheetId}
                            </p>
                          </div>

                          <button 
                            onClick={() => handleDeleteSavedConnection(conn.spreadsheetId)}
                            className="p-1 hover:bg-white border border-transparent hover:border-slate-100 rounded text-slate-400 hover:text-red-600 transition cursor-pointer shrink-0"
                            title="Remover esta planilha salva definitivamente"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Worksheet subtabs badges */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {conn.tabs.map((t) => (
                            <span 
                              key={t.sheetId} 
                              className="bg-slate-105 text-slate-600 text-[8.5px] font-medium px-1.5 py-0.2 rounded border border-slate-200"
                            >
                              {t.title}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase font-mono">
                            {isActive ? '● Ativa no Painel' : 'Oculta'}
                          </span>

                          <div className="flex items-center gap-2">
                            {isActive ? (
                              <button
                                onClick={() => setSelectedSessionId(conn.spreadsheetId)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold border border-slate-250 rounded-lg text-[10.5px] transition cursor-pointer"
                              >
                                Visualizar Grade
                              </button>
                            ) : (
                              <button
                                onClick={() => handleSelectSavedConnection(conn)}
                                className="px-2.5 py-1 bg-indigo-650 hover:bg-indigo-700 text-white font-bold rounded-lg text-[10.5px] transition cursor-pointer flex items-center gap-1 shadow-3xs"
                              >
                                <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                                Ativar Planilha
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}

        {activeView === 'config' && (
          /* WORKSPACE SPREADSHEETS CONFIGURATIONS */
          <div className="flex-1 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 overflow-hidden min-h-0">
            <FieldsConfig
              token={token}
              activeSessions={activeSessions}
              onSaveConfigsByTab={handleSaveConfigsByTab}
              onShowInMainPanel={handleShowInMainPanel}
            />
          </div>
        )}

      </main>

      {/* Pop up target spreadsheet picker dialog for cloning row */}
      <AnimatePresence>
        {cloningRowData && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-3xs flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="font-extrabold text-sm text-slate-950 flex items-center gap-2">
                  <Copy className="w-4 h-4 text-indigo-650" />
                  Selecione a Planilha de Cópia
                </h3>
                <button 
                  onClick={() => setCloningRowData(null)}
                  className="text-slate-400 hover:text-slate-800 text-xs font-bold"
                >
                  Fechar
                </button>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Escolha para qual das planilhas ativas você deseja clonar este registro. Os campos correspondentes com o mesmo nome de coluna serão preenchidos automaticamente.
              </p>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {activeSessions
                  .filter(s => s.spreadsheetId !== selectedSessionId)
                  .map((s) => (
                    <button
                      key={s.spreadsheetId}
                      onClick={() => executeDirectRowClone(cloningRowData, s)}
                      className="w-full text-left p-3 border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-extrabold text-slate-850 truncate">{s.spreadsheetTitle}</p>
                        <p className="text-[10px] text-indigo-600 mt-0.5">Aba padrão ativa: {s.primaryTab}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300" />
                    </button>
                  ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
