import React, { useState, useEffect } from 'react';
import { 
  SlidersHorizontal, 
  ChevronRight, 
  CheckCircle2, 
  Settings,
  Link,
  Layers,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { ColumnConfig, ColumnType, DatabaseSession, FirestoreTableMeta } from '../types';
import { getTableConfig, updateTableColumns, fetchTableData } from '../lib/firestoreService';
import { logger } from '../lib/logger';

interface FieldsConfigProps {
  databaseId: string;
  databaseTitle: string;
  tabs: FirestoreTableMeta[];
  primaryTab: string;
  initialConfigsByTab: Record<string, Record<string, ColumnConfig>>;
  onSaveConfigsByTab: (databaseId: string, tableId: string, configs: Record<string, ColumnConfig>) => void;
}

export function FieldsConfig({
  databaseId,
  databaseTitle,
  tabs,
  primaryTab,
  initialConfigsByTab,
  onSaveConfigsByTab
}: FieldsConfigProps) {
  const [selectedTableId, setSelectedTableId] = useState<string>(primaryTab || (tabs.length > 0 ? tabs[0].id : ''));
  const selectedTable = tabs.find(t => t.id === selectedTableId);
  const selectedTableTitle = selectedTable?.title || '';

  // Local drafted configs for the selected tab being edited
  const [configs, setConfigs] = useState<Record<string, ColumnConfig>>({});
  const [success, setSuccess] = useState(false);

  const [activeHeader, setActiveHeader] = useState<string | null>(null);
  const [currentHeaders, setCurrentHeaders] = useState<string[]>([]);
  const [newHeaderName, setNewHeaderName] = useState('');

  useEffect(() => {
    if (!selectedTableId) return;

    const loadHeaders = async () => {
      try {
        const data = await fetchTableData(databaseId, selectedTableId, selectedTableTitle, initialConfigsByTab[selectedTableId] || {});
        setCurrentHeaders(data.headers);
        
        const activeConfigs = initialConfigsByTab[selectedTableId] || {};
        const initialized: Record<string, ColumnConfig> = {};
        
        for (const h of data.headers) {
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

        if (data.headers.length > 0) {
          if (!activeHeader || !data.headers.includes(activeHeader)) {
            setActiveHeader(data.headers[0]);
          }
        } else {
          setActiveHeader(null);
        }
      } catch (err) {
        logger.error('Erro ao carregar headers da tabela', err);
      }
    };

    loadHeaders();
  }, [databaseId, selectedTableId, selectedTableTitle, initialConfigsByTab]);

  const saveToFirestore = async (newConfigs: Record<string, ColumnConfig>) => {
    try {
      await updateTableColumns(databaseId, selectedTableId, newConfigs);
      onSaveConfigsByTab(databaseId, selectedTableId, newConfigs);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
    } catch (err) {
      logger.error('Erro ao salvar configuração da tabela', err);
    }
  };

  const handleUpdateFieldType = (header: string, type: ColumnType) => {
    setConfigs(prev => {
      const current = prev[header] || { columnName: header, type: 'text' };
      const updated = {
        ...current,
        type,
        currency: type === 'money' ? (current.currency || '€') : undefined,
        dropdownSource: type === 'dropdown' ? (current.dropdownSource || 'manual') : undefined,
        dropdownManualOptions: type === 'dropdown' ? (current.dropdownManualOptions || []) : undefined,
      };

      const next = { ...prev, [header]: updated };
      saveToFirestore(next);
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
      saveToFirestore(next);
      return next;
    });
  };

  const handleAddColumn = () => {
    if (!newHeaderName.trim()) return;
    if (currentHeaders.includes(newHeaderName.trim())) {
      setNewHeaderName('');
      return;
    }
    
    const h = newHeaderName.trim();
    const newHeadersList = [...currentHeaders, h];
    setCurrentHeaders(newHeadersList);
    
    setConfigs(prev => {
      const next = {
        ...prev,
        [h]: {
          columnName: h,
          type: 'text' as ColumnType,
        }
      };
      saveToFirestore(next);
      return next;
    });

    setNewHeaderName('');
    setActiveHeader(h);
  };

  return (
    <div className="h-full flex flex-col space-y-4 overflow-y-auto pr-1 pb-6 scrollbar-thin">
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

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-slate-800">Tabelas do Banco de Dados</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {tabs.map((t) => {
            const isTabCurrent = selectedTableId === t.id;
            const tabConfigs = initialConfigsByTab[t.id] || {};
            const configEntries = Object.entries(tabConfigs);

            return (
              <div 
                key={t.id} 
                onClick={() => setSelectedTableId(t.id)}
                className={`p-3 rounded-xl border transition-all cursor-pointer ${
                  isTabCurrent 
                    ? 'bg-indigo-650 border-indigo-700 text-white shadow-3xs' 
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="truncate flex items-center gap-1.5 font-bold text-xs">
                    <Layers className={`w-3.5 h-3.5 shrink-0 ${isTabCurrent ? 'text-white' : 'text-slate-400'}`} />
                    {t.title}
                  </span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-sm ${
                    isTabCurrent ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {configEntries.length} cols
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {selectedTableId ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-0">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-3 flex flex-col h-[400px]">
            <div className="px-2 py-1.5 border-b border-slate-100 flex items-center justify-between shrink-0 mb-2">
              <span className="text-[10px] uppercase font-bold text-slate-500">Campos de: {selectedTableTitle}</span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin select-none">
              {currentHeaders.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">Nenhuma coluna definida.</div>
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
                        isActive ? 'bg-slate-900 border-slate-900 text-white font-semibold' : 'bg-white hover:bg-slate-50 border-slate-200 border text-slate-700'
                      }`}
                    >
                      <div className="min-w-0 pr-1 text-left">
                        <p className="truncate font-bold leading-tight">{header}</p>
                        <p className={`text-[9px] mt-0.5 font-medium leading-none ${isActive ? 'text-slate-300' : 'text-slate-450'}`}>
                          {cfg.type}
                        </p>
                      </div>
                      <ChevronRight className={`w-3.5 h-3.5 transition-all shrink-0 ${isActive ? 'rotate-90 text-white' : 'text-slate-300'}`} />
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-2 pt-2 border-t border-slate-100 flex gap-2">
              <input 
                type="text" 
                value={newHeaderName}
                onChange={e => setNewHeaderName(e.target.value)}
                placeholder="Nova coluna..."
                className="flex-1 text-xs px-2 py-1.5 border border-slate-200 rounded focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              />
              <button 
                onClick={handleAddColumn}
                disabled={!newHeaderName.trim()}
                className="bg-emerald-600 text-white px-2 rounded text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                Adicionar
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 flex flex-col space-y-4">
            {activeHeader && configs[activeHeader] ? (
              <>
                <div className="border-b border-slate-100 pb-2 flex items-center justify-between shrink-0">
                  <div>
                    <span className="text-[10px] font-bold text-indigo-650 uppercase tracking-wider">Editor de Propriedade</span>
                    <h3 className="text-sm font-black text-slate-800 mt-0.5">{activeHeader}</h3>
                  </div>
                  <span className="text-[10px] bg-slate-100 text-slate-500 font-mono px-2 py-0.5 rounded-md">Tipo: {configs[activeHeader].type.toUpperCase()}</span>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-705">Modo e Validação do Campo</label>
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
                            isSelected ? 'border-indigo-600 bg-indigo-50/10 ring-1 ring-indigo-600' : 'border-slate-200 hover:bg-slate-50 bg-white'
                          }`}
                        >
                          <p className="text-[11px] font-bold text-slate-800 leading-tight">{item.label}</p>
                          <p className="text-[9px] text-slate-400 mt-0.5 leading-none">{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {configs[activeHeader].type === 'money' && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200/50 rounded-xl space-y-2 animate-fadeIn text-xs">
                    <h4 className="font-bold text-slate-800">Símbolo Monetário</h4>
                    <select
                      value={configs[activeHeader].currency || '€'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConfigs(prev => {
                          const next = { ...prev, [activeHeader]: { ...prev[activeHeader], currency: val } };
                          saveToFirestore(next);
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
                          checked={true}
                          readOnly
                          className="text-indigo-600 focus:ring-indigo-500"
                        />
                        Manual (Lista fixa)
                      </label>
                    </div>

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
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-12 text-slate-455 text-xs">
                Selecione uma coluna ao lado para editar suas propriedades.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-400">
          Selecione uma tabela no mapa acima para configurar seus campos.
        </div>
      )}
    </div>
  );
}
