import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Search, 
  RefreshCw, 
  Check, 
  ChevronRight, 
  AlertTriangle,
  Plus
} from 'lucide-react';
import { getTables, createTable } from '../lib/firestoreService';
import { logger } from '../lib/logger';
import { FirestoreTableMeta, DatabaseSession } from '../types';

interface TableManagerProps {
  tenantId: string;
  onSessionSelect: (session: DatabaseSession) => void;
  activeSessions: DatabaseSession[];
}

export function TableManager({ 
  tenantId, 
  onSessionSelect,
  activeSessions
}: TableManagerProps) {
  const [loading, setLoading] = useState(false);
  const [tables, setTables] = useState<FirestoreTableMeta[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [newTableName, setNewTableName] = useState('');

  const loadTables = async () => {
    setLoading(true);
    setError(null);
    try {
      const dbTables = await getTables(tenantId);
      setTables(dbTables);
    } catch (err: any) {
      logger.error('Erro no gerenciador de tabelas', err);
      setError('Não foi possível listar as tabelas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tenantId) {
      loadTables();
    }
  }, [tenantId]);

  const handleSelectTable = (table: FirestoreTableMeta) => {
    const relevantActive = activeSessions.find(s => s.databaseId === table.id);
    
    onSessionSelect({
      databaseId: tenantId, // In this new architecture, tenantId is the database, tables are the tabs
      databaseTitle: 'Meu Banco de Dados',
      tables: [table], // We can select one at a time to add to the session, or load all
      primaryTable: table.id,
      columnsConfigs: relevantActive?.columnsConfigs || {},
      columnsConfigsByTable: relevantActive?.columnsConfigsByTable || {}
    });
  };

  const handleCreateTable = async () => {
    if (!newTableName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const newTable = await createTable(tenantId, newTableName);
      setTables([newTable, ...tables]);
      setNewTableName('');
      setIsCreating(false);
      handleSelectTable(newTable);
    } catch (err: any) {
      logger.error('Erro no gerenciador de tabelas', err);
      setError('Erro ao criar tabela: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredTables = tables.filter(t => 
    t.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-indigo-600" />
            Gerenciar Banco de Dados
          </h2>
          <p className="text-[11px] text-slate-500">Selecione ou crie tabelas no seu banco</p>
        </div>
        <button 
          onClick={loadTables} 
          disabled={loading}
          className="p-1.5 rounded-lg hover:bg-slate-50 text-slate-400 hover:text-slate-600 transition"
          title="Atualizar Lista"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex flex-col gap-3 mb-4">
        {isCreating ? (
          <div className="flex items-center gap-2 animate-fadeIn bg-indigo-50 p-2 rounded-lg border border-indigo-100">
            <input
              type="text"
              autoFocus
              value={newTableName}
              onChange={e => setNewTableName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreateTable()}
              placeholder="Nome da nova tabela..."
              className="flex-1 text-xs px-2 py-1.5 border border-indigo-200 rounded focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            />
            <button
              onClick={handleCreateTable}
              disabled={loading || !newTableName.trim()}
              className="bg-indigo-600 text-white px-3 py-1.5 rounded text-xs font-bold hover:bg-indigo-700 disabled:opacity-50"
            >
              Salvar
            </button>
            <button
              onClick={() => setIsCreating(false)}
              className="text-xs text-slate-500 hover:text-slate-700 font-medium px-2"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input 
                type="text" 
                placeholder="Pesquisar tabelas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <button
              onClick={() => setIsCreating(true)}
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-2 rounded-lg text-xs font-bold hover:bg-indigo-700 transition"
            >
              <Plus className="w-4 h-4" /> Nova Tabela
            </button>
          </div>
        )}
      </div>

      {loading && tables.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-300" />
          Buscando tabelas...
        </div>
      ) : filteredTables.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
          Nenhuma tabela encontrada.
        </div>
      ) : (
        <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
          {filteredTables.map((table) => {
            // Note: Since tables act like tabs now, we check if it's the primary table in the active session
            const isActive = activeSessions.some(s => s.databaseId === tenantId && s.tables.some(t => t.id === table.id));
            
            return (
              <button
                key={table.id}
                onClick={() => handleSelectTable(table)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                  isActive 
                    ? 'bg-indigo-50/50 border-indigo-200 text-indigo-900 font-medium' 
                    : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Database className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                  <div className="truncate">
                    <p className="truncate text-slate-800 font-medium">{table.title}</p>
                    <p className="text-[10px] text-slate-400">Criado em: {new Date(table.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
                {isActive ? (
                  <span className="bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 shrink-0 font-semibold">
                    <Check className="w-3 h-3" /> Aberto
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
  );
}
