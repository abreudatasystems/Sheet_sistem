import React, { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { FileSpreadsheet, LogOut, Layers3, AlertCircle } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { fetchTableData, appendRow, updateRow, deleteRow } from '../lib/firestoreService';
import { logger } from '../lib/logger';
import { SpreadsheetData } from '../types';
import { SpreadsheetTable } from '../components/SpreadsheetTable';
import { SidebarForm } from '../components/SidebarForm';
import { motion, AnimatePresence } from 'motion/react';

interface Permission {
  spreadsheetId: string;
  tabs: {
    title: string;
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
  }[];
}

export default function ClientPortal() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [activeTab, setActiveTab] = useState<{ spreadsheetId: string, title: string, perms: any } | null>(null);
  const [tableData, setTableData] = useState<SpreadsheetData | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [selectedRowData, setSelectedRowData] = useState<string[]>([]);
  const [savingRow, setSavingRow] = useState(false);
  const [isFormDrawerOpen, setIsFormDrawerOpen] = useState(false);
  const [loadingTable, setLoadingTable] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setPermissions(data.permissions || []);

          if (data.permissions && data.permissions.length > 0) {
            const firstSheet = data.permissions[0];
            if (firstSheet.tabs && firstSheet.tabs.length > 0) {
              setActiveTab({
                spreadsheetId: firstSheet.spreadsheetId,
                title: firstSheet.tabs[0].title,
                perms: firstSheet.tabs[0]
              });
            }
          }
        }
      } catch (err) {
        logger.error('Erro ao buscar perfil do cliente', err);
        showToast('Erro ao carregar seu perfil. Tente novamente.', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [user]);

  useEffect(() => {
    if (activeTab) {
      loadTable(activeTab.spreadsheetId, activeTab.title);
      setIsFormDrawerOpen(false);
    }
  }, [activeTab]);

  const loadTable = async (spreadsheetId: string, title: string) => {
    setLoadingTable(true);
    try {
      const data = await fetchTableData(spreadsheetId, title, title, {});
      setTableData(data);
    } catch (err) {
      logger.error('Erro ao carregar tabela do cliente', err);
      showToast('Erro ao carregar os dados. Verifique suas permissões.', 'error');
    } finally {
      setLoadingTable(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const handleEditRowSelect = (rowId: string, rowData: string[]) => {
    if (!activeTab?.perms.canEdit) return;
    setSelectedRowId(rowId);
    setSelectedRowData(rowData);
    setIsFormDrawerOpen(true);
  };

  const handleAddNewRow = () => {
    if (!activeTab?.perms.canCreate || !tableData) return;
    setSelectedRowId(null);
    setSelectedRowData(tableData.headers.map(() => ''));
    setIsFormDrawerOpen(true);
  };

  const handleFormSubmit = async (values: string[]) => {
    if (!activeTab || !tableData) return;
    setSavingRow(true);
    try {
      if (selectedRowId === null) {
        if (!activeTab.perms.canCreate) throw new Error('Sem permissão para criar.');
        await appendRow(activeTab.spreadsheetId, activeTab.title, tableData.headers, values);
        showToast('Registro criado com sucesso!', 'success');
      } else {
        if (!activeTab.perms.canEdit) throw new Error('Sem permissão para editar.');
        await updateRow(activeTab.spreadsheetId, activeTab.title, selectedRowId, tableData.headers, values);
        showToast('Registro atualizado com sucesso!', 'success');
      }
      await loadTable(activeTab.spreadsheetId, activeTab.title);
      setIsFormDrawerOpen(false);
    } catch (err: any) {
      logger.error('Erro ao salvar registro no portal', err);
      showToast('Erro: ' + err.message, 'error');
    } finally {
      setSavingRow(false);
    }
  };

  const handleDeleteRow = async (rowId: string) => {
    if (!activeTab || !activeTab.perms.canDelete) {
      showToast('Sem permissão para apagar registros.', 'warning');
      return;
    }
    try {
      await deleteRow(activeTab.spreadsheetId, activeTab.title, rowId);
      await loadTable(activeTab.spreadsheetId, activeTab.title);
      showToast('Registro apagado.', 'info');
    } catch (err: any) {
      logger.error('Erro ao apagar registro no portal', err);
      showToast('Erro ao apagar: ' + err.message, 'error');
    }
  };

  if (loading) return (
    <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
      <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full" />
    </div>
  );

  return (
    <div className="h-screen w-screen bg-slate-50 flex flex-col font-sans overflow-hidden">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-indigo-600 rounded-xl text-white">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-black text-slate-900 tracking-widest uppercase leading-none">Portal do Cliente</h1>
            <p className="text-[10px] text-slate-500 font-bold mt-1">Acesso Restrito</p>
          </div>
        </div>

        <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 p-1.5 rounded-2xl">
          <div className="text-right px-2">
            <p className="text-xs font-bold text-slate-800">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-white rounded-lg transition"
            title="Sair"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-64 bg-white border-r border-slate-200 p-4 overflow-y-auto shrink-0">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4">Módulos Liberados</h3>
          {permissions.length === 0 ? (
            <div className="text-xs text-slate-400 p-3 bg-slate-50 rounded-lg border border-slate-100">
              Nenhum módulo foi liberado para sua conta.
            </div>
          ) : (
            <div className="space-y-4">
              {permissions.map((perm, idx) => (
                <div key={idx} className="space-y-1">
                  <h4 className="text-[10px] font-bold text-indigo-700 uppercase bg-indigo-50 px-2 py-1 rounded">
                    Banco de Dados
                  </h4>
                  {perm.tabs.map((tab, tidx) => {
                    const isSelected = activeTab?.spreadsheetId === perm.spreadsheetId && activeTab?.title === tab.title;
                    return (
                      <button
                        key={tidx}
                        onClick={() => setActiveTab({ spreadsheetId: perm.spreadsheetId, title: tab.title, perms: tab })}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-100'
                        }`}
                      >
                        <Layers3 className="w-3.5 h-3.5" />
                        {tab.title}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 p-4 overflow-hidden flex flex-col bg-slate-50/50 relative">
          <AnimatePresence mode="wait">
            {!activeTab ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                className="flex-1 flex flex-col items-center justify-center text-center text-slate-400"
              >
                <FileSpreadsheet className="w-12 h-12 text-slate-200 mb-3" />
                <p>Selecione uma tabela ao lado.</p>
              </motion.div>
            ) : (
              <motion.div
                key={activeTab.spreadsheetId + activeTab.title}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                className="flex-1 flex overflow-hidden gap-3 min-h-0 relative"
              >
                <div className="flex-1 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col shadow-sm">
                  <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-700">Modo de Visualização: {activeTab.title}</span>
                    <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-bold">
                      Sincronizado via Admin
                    </span>
                  </div>

                  {!tableData ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                      <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mb-2" />
                      <p className="text-xs">Buscando dados sincronizados...</p>
                    </div>
                  ) : tableData.headers.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                      <AlertCircle className="w-8 h-8 mb-2" />
                      <p className="text-xs">A tabela está vazia ou o Admin ainda não configurou as colunas.</p>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-hidden relative">
                      <SpreadsheetTable
                        data={tableData}
                        columnsConfigs={{}}
                        onRefresh={() => loadTable(activeTab.spreadsheetId, activeTab.title)}
                        onEditRow={(rowId, rowData) => handleEditRowSelect(rowId, rowData)}
                        onDeleteRow={(rowId) => handleDeleteRow(rowId)}
                        loading={loadingTable}
                        selectedRowIndex={selectedRowId}
                        onAddNewRow={activeTab.perms.canCreate ? handleAddNewRow : undefined}
                      />
                      {!activeTab.perms.canEdit && !activeTab.perms.canCreate && (
                        <div className="absolute top-2 right-2 bg-yellow-50 text-yellow-800 text-[10px] px-2 py-1 rounded font-bold border border-yellow-200 shadow-sm z-10 pointer-events-none">
                          Modo Somente Leitura
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {isFormDrawerOpen && tableData && (
                  <div className="w-80 sm:w-96 shrink-0 transition-all duration-300 animate-slideInRight bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <SidebarForm
                      primaryHeaders={tableData.headers}
                      rowId={selectedRowId}
                      initialValues={selectedRowData}
                      columnsConfigs={{}}
                      resolvedLookupOptions={{}}
                      onSubmit={handleFormSubmit}
                      onCancel={() => setIsFormDrawerOpen(false)}
                      saving={savingRow}
                    />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
