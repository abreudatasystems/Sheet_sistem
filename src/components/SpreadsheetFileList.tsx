/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  Search, 
  RefreshCw, 
  Check, 
  ChevronRight, 
  AlertTriangle 
} from 'lucide-react';
import { listSpreadsheets, fetchSpreadsheetMetadata } from '../lib/sheetsService';
import { GoogleSpreadsheetFile, SheetTab, SpreadsheetSession } from '../types';

interface SpreadsheetFileListProps {
  token: string;
  onSessionSelect: (session: SpreadsheetSession) => void;
  activeSessions: SpreadsheetSession[];
}

export function SpreadsheetFileList({ 
  token, 
  onSessionSelect,
  activeSessions
}: SpreadsheetFileListProps) {
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState<GoogleSpreadsheetFile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);

  // States for configuring selected file
  const [selectedFile, setSelectedFile] = useState<GoogleSpreadsheetFile | null>(null);
  const [tabs, setTabs] = useState<SheetTab[]>([]);
  const [primaryTab, setPrimaryTab] = useState('');
  const [loadingMetadata, setLoadingMetadata] = useState(false);

  // Initialize spreadsheet list
  const loadFiles = async () => {
    setLoading(true);
    setError(null);
    try {
      const dbFiles = await listSpreadsheets(token);
      setFiles(dbFiles);
    } catch (err: any) {
      console.error(err);
      setError('Não foi possível listar as planilhas. Verifique suas permissões do Google Drive.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadFiles();
    }
  }, [token]);

  // Load worksheet tabs when a file is selected
  const handleSelectFile = async (file: GoogleSpreadsheetFile) => {
    setSelectedFile(file);
    setLoadingMetadata(true);
    setError(null);
    try {
      const meta = await fetchSpreadsheetMetadata(file.id, token);
      setTabs(meta.tabs);
      if (meta.tabs.length > 0) {
        setPrimaryTab(meta.tabs[0].title);
      }
    } catch (err: any) {
      console.error(err);
      setError('Erro ao ler metadados da planilha: ' + err.message);
    } finally {
      setLoadingMetadata(false);
    }
  };

  const handleConfirmSession = () => {
    if (!selectedFile || !primaryTab) return;
    
    const relevantActive = activeSessions.find(s => s.spreadsheetId === selectedFile.id);
    
    onSessionSelect({
      spreadsheetId: selectedFile.id,
      spreadsheetTitle: selectedFile.name,
      tabs: tabs,
      primaryTab: primaryTab,
      columnsConfigs: relevantActive?.spreadsheetId === selectedFile.id ? relevantActive.columnsConfigs : {}
    });
    setSelectedFile(null); // Clear selected file configuration workflow after confirming
  };

  const filteredFiles = files.filter(f => 
    f.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 animate-pulse" />
            Conectar Planilha
          </h2>
          <p className="text-[11px] text-slate-500">Selecione uma planilha do seu Drive</p>
        </div>
        <button 
          onClick={loadFiles} 
          disabled={loading}
          className="p-1.5 rounded-lg hover:bg-slate-50 text-slate-400 hover:text-slate-600 transition"
          title="Atualizar Lista"
          id="btn-refresh-sheets"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main flow: Not yet selecting, config, or active */}
      {!selectedFile ? (
        <div>
          {/* Search bar */}
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input 
              type="text" 
              placeholder="Pesquisar planilhas..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              id="input-search-sheets"
            />
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-300" />
              Buscando arquivos...
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              Nenhuma planilha carregada.
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
              {filteredFiles.map((file) => {
                const isActive = activeSessions.some(s => s.spreadsheetId === file.id);
                return (
                  <button
                    key={file.id}
                    onClick={() => handleSelectFile(file)}
                    className={`w-full text-left p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                      isActive 
                        ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900 font-medium' 
                        : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                    id={`sheet-file-${file.id}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileSpreadsheet className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <div className="truncate">
                        <p className="truncate text-slate-800 font-medium">{file.name}</p>
                        <p className="text-[10px] text-slate-400">Modificado: {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : 'N/A'}</p>
                      </div>
                    </div>
                    {isActive ? (
                      <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 shrink-0 font-semibold">
                        <Check className="w-3 h-3" /> Conectado
                      </span>
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Configuration flow */
        <div className="space-y-4 border border-slate-200 p-4 rounded-lg bg-slate-50">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] font-semibold text-emerald-600 uppercase tracking-widest">Planilha Selecionada</span>
              <h3 className="text-sm font-semibold text-slate-800 truncate max-w-[200px]">{selectedFile.name}</h3>
            </div>
            <button 
              onClick={() => setSelectedFile(null)}
              className="text-xs text-slate-500 hover:text-slate-800 hover:underline"
              id="btn-change-sheet"
            >
              Alterar
            </button>
          </div>

          {loadingMetadata ? (
            <div className="py-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
              Lendo abas...
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Aba Inicial Padrão
                </label>
                <select 
                  value={primaryTab}
                  onChange={(e) => setPrimaryTab(e.target.value)}
                  className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                  id="select-primary-tab"
                >
                  {tabs.map(t => (
                    <option key={t.sheetId} value={t.title}>{t.title}</option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-0.5">As outras abas poderão ser alteradas diretamente na barra lateral principal!</p>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={handleConfirmSession}
                  disabled={!primaryTab}
                  className="w-full text-center bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 px-4 rounded-lg transition shadow-3xs cursor-pointer flex items-center justify-center gap-1.5"
                  id="btn-confirm"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  Conectar Planilha ao Sistema
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
