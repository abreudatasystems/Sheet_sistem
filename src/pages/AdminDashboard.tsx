import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Settings, 
  User as UserIcon, 
  LogOut, 
  AlertCircle,
  Layers,
  Link,
  Grid,
  Info,
  Users,
  ShieldCheck
} from 'lucide-react';
import { fetchTableData, appendRow, updateRow, deleteRow } from '../lib/firestoreService';
import { useSheetsAuth } from '../hooks/useSheetsAuth';
import { useToast } from '../hooks/useToast';
import { logger } from '../lib/logger';
import { DatabaseSession, SpreadsheetData, ColumnConfig } from '../types';

import { TableManager } from '../components/TableManager';
import { SpreadsheetTable } from '../components/SpreadsheetTable';
import { SidebarForm } from '../components/SidebarForm';
import { FieldsConfig } from '../components/FieldsConfig';
import { UserManagement } from '../components/UserManagement';
import { AuditLogs } from '../components/AuditLogs';

export default function AdminDashboard() {
  const { showToast } = useToast();
  const [activeView, setActiveView] = useState<'main' | 'connector' | 'config' | 'users' | 'audit'>('main');

  const [savedConnections, setSavedConnections] = useState<DatabaseSession[]>(() => {
    const saved = localStorage.getItem('sinc_sheet_saved_connections_v2');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [activeSessions, setActiveSessions] = useState<DatabaseSession[]>(() => {
    const saved = localStorage.getItem('sinc_sheet_active_sessions_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return [];
  });

  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    return localStorage.getItem('sinc_sheet_selected_session_id_v2') || '';
  });

  const currentSession = activeSessions.find(s => s.databaseId === selectedSessionId) || activeSessions[0] || null;

  const [primaryData, setPrimaryData] = useState<SpreadsheetData>({
    headers: [],
    rows: [],
    rowIds: [],
    sheetName: '',
  });
  const [loadingData, setLoadingData] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const { user, token, isLoggingIn, authError, setAuthError, handleLogin, handleLogout } = useSheetsAuth();

  const [resolvedLookupOptions, setResolvedLookupOptions] = useState<Record<string, string[]>>({});

  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [selectedRowData, setSelectedRowData] = useState<string[]>([]);
  const [savingRow, setSavingRow] = useState(false);
  const [isFormDrawerOpen, setIsFormDrawerOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('sinc_sheet_active_sessions_v2', JSON.stringify(activeSessions));
    if (activeSessions.length > 0) {
      setSavedConnections(prev => {
        let scList = [...prev];
        activeSessions.forEach(session => {
          const idx = scList.findIndex(c => c.databaseId === session.databaseId);
          if (idx > -1) {
            scList[idx] = {
              ...scList[idx],
              ...session,
              columnsConfigsByTable: {
                ...(scList[idx].columnsConfigsByTable || {}),
                ...(session.columnsConfigsByTable || {})
              }
            };
          } else {
            scList.push(session);
          }
        });
        localStorage.setItem('sinc_sheet_saved_connections_v2', JSON.stringify(scList));
        return scList;
      });
    }
  }, [activeSessions]);

  useEffect(() => {
    if (selectedSessionId) {
      localStorage.setItem('sinc_sheet_selected_session_id_v2', selectedSessionId);
    } else {
      localStorage.removeItem('sinc_sheet_selected_session_id_v2');
    }
  }, [selectedSessionId]);

  const loadActiveTableData = async (targetSession = currentSession) => {
    if (!targetSession || !token) {
      setPrimaryData({ headers: [], rows: [], rowIds: [], sheetName: '' });
      setResolvedLookupOptions({});
      return;
    }
    setLoadingData(true);
    setErrorText(null);
    try {
      const activeConfigs = targetSession.columnsConfigsByTable?.[targetSession.primaryTable] || targetSession.columnsConfigs || {};
      
      const tableMeta = targetSession.tables.find(t => t.id === targetSession.primaryTable);
      
      const data = await fetchTableData(targetSession.databaseId, targetSession.primaryTable, tableMeta?.title || 'Tabela', activeConfigs);
      setPrimaryData(data);
      
      // Lookups removed for simplicity in MVP, but can be added back
      setResolvedLookupOptions({});
    } catch (err: any) {
      logger.error('Erro ao ler tabela', err);
      setErrorText('Erro ao ler a tabela: ' + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (token && currentSession) {
      loadActiveTableData(currentSession);
    } else {
      setPrimaryData({ headers: [], rows: [], rowIds: [], sheetName: '' });
      setResolvedLookupOptions({});
    }
  }, [selectedSessionId, currentSession?.primaryTable, token]);

  const handleSelectSession = (newSession: DatabaseSession) => {
    setActiveSessions(prev => {
      const exists = prev.some(s => s.databaseId === newSession.databaseId);
      if (exists) {
        return prev.map(s => {
          if (s.databaseId === newSession.databaseId) {
            // Append tables if they don't exist in the active session
            const newTables = [...s.tables];
            newSession.tables.forEach(nt => {
              if (!newTables.find(t => t.id === nt.id)) {
                newTables.push(nt);
              }
            });
            return {
              ...s,
              tables: newTables,
              primaryTable: newSession.primaryTable,
              columnsConfigs: newSession.columnsConfigs,
              columnsConfigsByTable: newSession.columnsConfigsByTable
            };
          }
          return s;
        });
      } else {
        return [...prev, newSession];
      }
    });

    setSelectedSessionId(newSession.databaseId);
    setActiveView('main');
  };

  const handleDisconnectSession = (databaseId: string) => {
    setActiveSessions(prev => {
      const list = prev.filter(s => s.databaseId !== databaseId);
      if (selectedSessionId === databaseId) {
        if (list.length > 0) {
          setSelectedSessionId(list[0].databaseId);
        } else {
          setSelectedSessionId('');
        }
      }
      return list;
    });
  };

  const handleSwitchTabInSidebar = (tableId: string, databaseId: string) => {
    setActiveSessions(prev => prev.map(s => {
      if (s.databaseId === databaseId) {
        return {
          ...s,
          primaryTable: tableId,
          columnsConfigs: s.columnsConfigsByTable?.[tableId] || {}
        };
      }
      return s;
    }));
    setSelectedSessionId(databaseId);
  };

  const handleSaveConfigsByTab = async (
    databaseId: string, 
    tableId: string, 
    updatedConfigs: Record<string, ColumnConfig>
  ) => {
    setActiveSessions(prev => {
      return prev.map(s => {
        if (s.databaseId === databaseId) {
          const oldByTab = s.columnsConfigsByTable || {};
          return {
            ...s,
            columnsConfigsByTable: {
              ...oldByTab,
              [tableId]: updatedConfigs
            },
            columnsConfigs: tableId === s.primaryTable ? updatedConfigs : (s.columnsConfigs || {})
          };
        }
        return s;
      });
    });
  };

  const handleEditRowSelect = (rowId: string, rowData: string[]) => {
    setSelectedRowId(rowId);
    setSelectedRowData(rowData);
    setIsFormDrawerOpen(true);
  };

  const handleAddNewRow = () => {
    setSelectedRowId(null);
    setSelectedRowData(primaryData.headers.map(() => ''));
    setIsFormDrawerOpen(true);
  };

  const handleFormSubmit = async (values: string[]) => {
    if (!currentSession || !token) return;
    setSavingRow(true);
    try {
      if (selectedRowId === null) {
        await appendRow(currentSession.databaseId, currentSession.primaryTable, primaryData.headers, values);
        await loadActiveTableData(currentSession);
        setIsFormDrawerOpen(false);
      } else {
        await updateRow(currentSession.databaseId, currentSession.primaryTable, selectedRowId, primaryData.headers, values);
        await loadActiveTableData(currentSession);
        setIsFormDrawerOpen(false);
      }
    } catch (err: any) {
      logger.error('Falha ao gravar registro', err);
      throw new Error('Falha ao gravar no Banco de Dados: ' + err.message);
    } finally {
      setSavingRow(false);
    }
  };

  const handleDeleteRow = async (rowId: string) => {
    if (!currentSession || !token) return;
    setLoadingData(true);
    try {
      await deleteRow(currentSession.databaseId, currentSession.primaryTable, rowId);
      await loadActiveTableData(currentSession);
    } catch (err: any) {
      logger.error('Erro ao apagar linha', err);
      showToast('Erro ao apagar linha: ' + err.message, 'error');
    } finally {
      setLoadingData(false);
    }
  };

  return (
    <div className="h-screen w-screen bg-[#F9FAFB] flex flex-col font-sans text-slate-700 overflow-hidden">
      <header className="bg-white border-b border-slate-200 px-6 py-2.5 shrink-0 shadow-3xs flex items-center justify-between z-10 select-none">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-indigo-600 rounded-xl flex items-center justify-center text-white">
            <Database className="w-5 h-5 shrink-0" />
          </div>
          <div className="text-left">
            <h1 className="text-xs font-black text-slate-900 tracking-widest uppercase leading-none">
              SISTEMA INTERNO
            </h1>
            <p className="text-[9px] text-slate-400 font-bold leading-none mt-1">SINC DATA MASTER</p>
          </div>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
          <button
            onClick={() => setActiveView('main')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'main' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-950 hover:bg-white/50'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Painel de Dados</span>
          </button>
          <button
            onClick={() => setActiveView('connector')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'connector' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-950 hover:bg-white/50'
            }`}
          >
            <Link className="w-3.5 h-3.5" />
            <span>Banco de Dados</span>
          </button>
          <button
            onClick={() => setActiveView('config')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'config' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-950 hover:bg-white/50'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Estrutura</span>
          </button>
          <button
            onClick={() => setActiveView('users')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'users' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-indigo-700 hover:bg-white/50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Usuários</span>
          </button>
          <button
            onClick={() => setActiveView('audit')}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-extrabold rounded-lg transition-all flex items-center gap-1.5 ${
              activeView === 'audit' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-indigo-700 hover:bg-white/50'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Auditoria</span>
          </button>
        </div>

        {user ? (
          <div className="flex items-center gap-2 sm:gap-3 bg-slate-50 border border-slate-200 p-1.5 rounded-2xl select-none transition shrink-0 animate-fadeIn">
            <div className="text-right hidden md:block">
              <p className="text-xs font-extrabold text-slate-800 leading-none">{user.displayName || 'Usuário'}</p>
              <p className="text-[9px] text-indigo-650 font-bold mt-0.5 max-w-[125px] truncate">Admin (Firestore)</p>
            </div>
            {user.photoURL ? (
              <img src={user.photoURL} alt="Profile" className="w-7 h-7 rounded-lg object-cover shrink-0" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center text-xs font-bold leading-none shrink-0 border border-indigo-100">
                <UserIcon className="w-3.5 h-3.5" />
              </div>
            )}
            <button onClick={handleLogout} className="p-1.5 hover:bg-white text-slate-400 hover:text-red-500 rounded-lg transition-colors cursor-pointer" title="Desconectar">
              <LogOut className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        ) : (
          <button onClick={handleLogin} disabled={isLoggingIn} className="flex items-center gap-2 py-2 px-3 sm:px-4 bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer">
            <span>Fazer Login</span>
          </button>
        )}
      </header>

      <main className="flex-1 p-2 sm:p-4 overflow-hidden bg-slate-50 flex flex-col">
        {authError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-600 flex items-center justify-between shrink-0">
            <span className="font-medium">{authError}</span>
            <button onClick={() => setAuthError(null)} className="text-slate-400 hover:text-slate-800">Fechar</button>
          </div>
        )}

        {activeView === 'main' && (
          <div className="flex-1 flex items-stretch overflow-hidden bg-white border border-slate-200 rounded-xl min-h-0">
            <div className="w-64 bg-slate-50 border-r border-slate-200 p-3.5 flex flex-col space-y-4 h-full overflow-y-auto scrollbar-thin shrink-0 select-none">
              <div className="flex items-center justify-between border-b border-slate-200/50 pb-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Tabelas ({activeSessions.length})</span>
              </div>
              {activeSessions.length === 0 ? (
                <div className="py-10 px-2 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl space-y-3">
                  <span className="block leading-relaxed">Você não possui tabelas abertas.</span>
                  <button onClick={() => setActiveView('connector')} className="mx-auto block text-xs bg-indigo-50 border border-indigo-100 text-indigo-700 font-bold px-3 py-1.5 rounded-lg transition">
                    Criar/Abrir Tabela
                  </button>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                  {activeSessions.map((sessionItem) => {
                    const isSessSelected = selectedSessionId === sessionItem.databaseId;
                    return (
                      <div key={sessionItem.databaseId} className={`p-2.5 rounded-xl border transition-all ${isSessSelected ? 'bg-indigo-50/50 border-indigo-400' : 'bg-white border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[9px] font-bold text-indigo-700 uppercase">{sessionItem.databaseTitle}</span>
                        </div>
                        <div className="space-y-1">
                          {sessionItem.tables.map((table) => {
                            const isTabActive = isSessSelected && sessionItem.primaryTable === table.id;
                            return (
                              <button key={table.id} onClick={() => handleSwitchTabInSidebar(table.id, sessionItem.databaseId)} className={`w-full text-left px-2 py-1.5 rounded-md border text-[11px] flex items-center justify-between transition-all cursor-pointer ${isTabActive ? 'bg-indigo-650 border-indigo-700 text-white font-bold' : 'bg-white hover:bg-slate-100 text-slate-650'}`}>
                                <span className="truncate flex items-center gap-1"><Layers className={`w-3.5 h-3.5 shrink-0 ${isTabActive ? 'text-white' : 'text-slate-400'}`} /> {table.title}</span>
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

            <div className="flex-1 flex flex-col h-full overflow-hidden p-3.5 pt-2">
              {!token && (
                <div className="mb-3.5 p-3.5 bg-yellow-50/60 border border-yellow-150 rounded-xl text-xs text-yellow-800 flex items-center justify-between animate-fadeIn shrink-0">
                  <div className="flex items-center gap-2"><Info className="w-4.5 h-4.5 text-yellow-600 shrink-0" /><span>Conecte sua conta do Google para visualizar os dados!</span></div>
                </div>
              )}
              {errorText && (
                <div className="mb-3.5 p-3.5 bg-red-50 border border-red-100 rounded-xl text-xs text-red-600 flex items-start gap-2 animate-fadeIn shrink-0">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" /><div className="text-left"><h4 className="font-bold">Erro</h4><p className="text-[11px]">{errorText}</p></div>
                </div>
              )}

              <div className="flex-1 flex overflow-hidden gap-3 min-h-0 relative">
                {currentSession ? (
                  <div className="flex-1 flex flex-col overflow-hidden bg-white rounded-xl border border-slate-200">
                    <SpreadsheetTable
                      data={primaryData}
                      columnsConfigs={currentSession.columnsConfigsByTable?.[currentSession.primaryTable] || currentSession.columnsConfigs || {}}
                      onRefresh={() => loadActiveTableData(currentSession)}
                      onEditRow={(rowId, rowData) => handleEditRowSelect(rowId as unknown as string, rowData)}
                      onDeleteRow={(rowId) => handleDeleteRow(rowId as unknown as string)}
                      loading={loadingData}
                      selectedRowIndex={selectedRowId}
                      onAddNewRow={handleAddNewRow}
                    />
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    <div className="text-center text-slate-400">
                      <Database className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <p className="text-xs font-semibold">Nenhuma tabela selecionada</p>
                    </div>
                  </div>
                )}
                {isFormDrawerOpen && currentSession && (
                  <div className="w-80 sm:w-96 shrink-0 transition-all duration-300 animate-slideInRight">
                    <SidebarForm
                      primaryHeaders={primaryData.headers}
                      rowId={selectedRowId}
                      initialValues={selectedRowData}
                      columnsConfigs={currentSession.columnsConfigsByTable?.[currentSession.primaryTable] || currentSession.columnsConfigs || {}}
                      resolvedLookupOptions={resolvedLookupOptions}
                      onSubmit={handleFormSubmit}
                      onCancel={() => setIsFormDrawerOpen(false)}
                      saving={savingRow}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeView === 'connector' && user && (
          <div className="max-w-2xl mx-auto w-full pt-4">
            <TableManager tenantId={token} onSessionSelect={handleSelectSession} activeSessions={activeSessions} />
          </div>
        )}

        {activeView === 'config' && currentSession && (
          <div className="max-w-6xl mx-auto w-full pt-4 h-full overflow-hidden flex flex-col">
            <FieldsConfig
              databaseId={currentSession.databaseId}
              databaseTitle={currentSession.databaseTitle}
              tabs={currentSession.tables}
              primaryTab={currentSession.primaryTable}
              initialConfigsByTab={currentSession.columnsConfigsByTable || {}}
              onSaveConfigsByTab={handleSaveConfigsByTab}
            />
          </div>
        )}

        {activeView === 'users' && user && (
          <div className="max-w-6xl mx-auto w-full pt-4 h-full overflow-hidden flex flex-col">
            <UserManagement activeSessions={activeSessions} />
          </div>
        )}

        {activeView === 'audit' && token && (
          <div className="max-w-6xl mx-auto w-full pt-4 h-full overflow-hidden flex flex-col pb-4">
            <AuditLogs tenantId={token} />
          </div>
        )}
      </main>
    </div>
  );
}
