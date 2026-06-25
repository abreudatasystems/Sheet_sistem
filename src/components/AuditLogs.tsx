import React, { useEffect, useState } from 'react';
import { ShieldCheck, Calendar, Clock, Activity, Search } from 'lucide-react';
import { fetchAuditLogs, AuditLog } from '../lib/firestoreService';

interface AuditLogsProps {
  tenantId: string;
}

export function AuditLogs({ tenantId }: AuditLogsProps) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const loadLogs = async () => {
      setLoading(true);
      const data = await fetchAuditLogs(tenantId);
      setLogs(data);
      setLoading(false);
    };
    if (tenantId) loadLogs();
  }, [tenantId]);

  const filteredLogs = logs.filter(log => 
    log.userEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.details?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.tableId.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getActionColor = (action: string) => {
    switch (action) {
      case 'CREATE': return 'bg-emerald-100 text-emerald-800';
      case 'UPDATE': return 'bg-blue-100 text-blue-800';
      case 'DELETE': return 'bg-red-100 text-red-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const getActionLabel = (action: string) => {
    switch (action) {
      case 'CREATE': return 'Criação';
      case 'UPDATE': return 'Edição';
      case 'DELETE': return 'Exclusão';
      default: return action;
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-full overflow-hidden shadow-sm">
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-sm font-black text-slate-900 tracking-widest uppercase flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            Auditoria e Histórico
          </h2>
          <p className="text-[11px] text-slate-500 font-bold mt-1">
            Acompanhe em tempo real quem criou, editou ou apagou registros no sistema.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input 
            type="text" 
            placeholder="Buscar por e-mail ou detalhe..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-64 text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 bg-slate-50/50 relative">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full mb-3"></div>
            <span className="text-xs font-semibold">Carregando histórico seguro...</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <Activity className="w-12 h-12 text-slate-300 mb-3" />
            <p className="text-xs font-semibold">Nenhum registro de auditoria encontrado.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredLogs.map(log => {
              const date = new Date(log.timestamp);
              return (
                <div key={log.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs flex items-center gap-4 hover:shadow-xs transition">
                  <div className={`p-2 rounded-lg ${getActionColor(log.action)} shrink-0`}>
                    <Activity className="w-4 h-4" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${getActionColor(log.action)}`}>
                        {getActionLabel(log.action)}
                      </span>
                      <span className="text-xs font-bold text-slate-700 truncate">
                        {log.userEmail}
                      </span>
                      <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full font-mono">
                        Tabela: {log.tableId}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate">{log.details}</p>
                  </div>

                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {date.toLocaleDateString('pt-BR')}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {date.toLocaleTimeString('pt-BR')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
