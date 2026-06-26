/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  PlusCircle, 
  Save, 
  X, 
  Trash2, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles,
  HelpCircle,
  Calendar,
  DollarSign,
  AlignLeft,
  FileText
} from 'lucide-react';
import { ColumnConfig } from '../types';
import { logger } from '../lib/logger';

interface SidebarFormProps {
  primaryHeaders: string[];
  rowId: string | null; // null means creating new
  initialValues: string[];
  columnsConfigs: Record<string, ColumnConfig>;
  resolvedLookupOptions: Record<string, string[]>; // resolved sheet lookups mapping header -> choices
  onSubmit: (values: string[]) => Promise<void>;
  onCancel: () => void;
  saving: boolean;
}

export function SidebarForm({
  primaryHeaders,
  rowId,
  initialValues,
  columnsConfigs,
  resolvedLookupOptions,
  onSubmit,
  onCancel,
  saving
}: SidebarFormProps) {
  // Local state to store input values aligned with column indexes
  const [formValues, setFormValues] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state when selection changes or fresh row loaded
  useEffect(() => {
    const initialValuesPadded = primaryHeaders.map((_, idx) => initialValues[idx] || '');
    setFormValues(initialValuesPadded);
    setSuccessMsg(null);
    setErrorMsg(null);
  }, [rowId, initialValues, primaryHeaders]);

  // Escape key closes the form
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onCancel]);

  const handleInputChange = (index: number, val: string) => {
    const updated = [...formValues];
    updated[index] = val;
    setFormValues(updated);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const completeValues = primaryHeaders.map((_, idx) => formValues[idx] || '');

    try {
      if (rowId !== null) {
        const ok = window.confirm(`Deseja sincronizar as alterações e atualizar o registro diretamente no Banco de Dados?`);
        if (!ok) return;
      }
      
      await onSubmit(completeValues);
      setSuccessMsg(rowId ? 'Registro salvo com sucesso no Banco de Dados!' : 'Novo registro adicionado com sucesso!');
      
      if (rowId === null) {
        setFormValues(primaryHeaders.map(() => ''));
      }
    } catch (err: any) {
      logger.error('Erro no formulário', err);
      setErrorMsg(err.message || 'Erro ao gravar dados no Google Sheets.');
    }
  };

  if (primaryHeaders.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 flex flex-col items-center justify-center text-center h-full">
        <Sparkles className="w-8 h-8 text-indigo-500 mb-3 animate-bounce" />
        <h3 className="text-sm font-semibold text-slate-800">Formulário de Entrada</h3>
        <p className="text-xs text-slate-400 max-w-xs mt-1">
          Nenhuma aba de planilha conectada ainda. Selecione e carregue uma planilha ao lado para estruturar os campos de inserção!
        </p>
      </div>
    );
  }

  const isEditing = rowId !== null;

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 flex flex-col h-full">
      {/* Title */}
      <div className="border-b border-slate-200 pb-3 mb-4 shrink-0 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 font-sans">
            {isEditing ? (
              <span className="flex items-center gap-1.5 text-indigo-600">
                <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                Editar Registro {rowId?.substring(0, 4)}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-slate-800">
                <PlusCircle className="w-4 h-4 text-emerald-600" />
                Novo Registro
              </span>
            )}
          </h3>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {isEditing ? 'As alterações serão enviadas imediatamente para o Banco de Dados.' : 'Novos registros serão anexados no fim automaticamente.'}
          </p>
        </div>

        <button
          onClick={onCancel}
          type="button"
          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition"
          title="Fechar"
          id="btn-close-sidebar-form"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Success/Error displays */}
      {successMsg && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-800 flex items-start gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-700 flex items-start gap-2 animate-fadeIn">
          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Inputs Form */}
      <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
        {primaryHeaders.map((headerName, index) => {
          // Fetch custom config for this header, default to simple text
          const cfg = columnsConfigs[headerName] || { type: 'text' };
          const currentVal = formValues[index] || '';

          // Determine specific input layout based on Type Configuration
          return (
            <div key={index} className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                <span>{headerName || `Coluna ${index + 1}`}</span>
                <span className="text-[9px] text-slate-400 font-mono capitalize">
                  {cfg.type === 'long_text' ? 'Texto longo' : cfg.type}
                </span>
              </label>

              {/* RENDER - TEXT AREA */}
              {cfg.type === 'long_text' && (
                <textarea
                  value={currentVal}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                  placeholder={`Preencher ${headerName}`}
                  rows={3}
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-lg shadow-3xs focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all text-slate-800"
                  id={`field-${headerName}`}
                />
              )}

              {/* RENDER - DATE PICKER */}
              {cfg.type === 'date' && (
                <div className="relative rounded-lg shadow-3xs">
                  <input
                    type="date"
                    value={currentVal}
                    onChange={(e) => handleInputChange(index, e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all appearance-none"
                    id={`field-${headerName}`}
                  />
                </div>
              )}

              {/* RENDER - NUMBER */}
              {cfg.type === 'number' && (
                <input
                  type="number"
                  step="any"
                  value={currentVal}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                  placeholder="0.00"
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-lg shadow-3xs focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all text-slate-800 font-mono"
                  id={`field-${headerName}`}
                />
              )}

              {/* RENDER - MONEY */}
              {cfg.type === 'money' && (
                <div className="relative rounded-lg shadow-3xs flex">
                  <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 text-slate-500 text-xs font-mono font-medium">
                    {cfg.currency || '€'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={currentVal}
                    onChange={(e) => handleInputChange(index, e.target.value)}
                    placeholder="0,00"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-r-lg text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all font-mono"
                    id={`field-${headerName}`}
                  />
                </div>
              )}

              {/* RENDER - BOOLEAN (YES/NO) */}
              {cfg.type === 'boolean' && (
                <select
                  value={currentVal}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-lg bg-white shadow-3xs focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all font-medium text-slate-800"
                  id={`field-${headerName}`}
                >
                  <option value="">-- Escolha --</option>
                  <option value="Sim">Sim</option>
                  <option value="Não">Não</option>
                </select>
              )}

              {/* RENDER - DROPDOWNS (MANUAL OR CONNECTION LOOKUPS) */}
              {cfg.type === 'dropdown' && (() => {
                let options: string[] = [];
                if (cfg.dropdownSource === 'manual') {
                  options = cfg.dropdownManualOptions || [];
                } else if (cfg.dropdownSource === 'connection') {
                  options = resolvedLookupOptions[headerName] || [];
                }

                return (
                  <select
                    value={currentVal}
                    onChange={(e) => handleInputChange(index, e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-lg bg-white shadow-3xs focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all font-medium text-slate-800"
                    id={`field-${headerName}`}
                  >
                    <option value="">-- Selecione uma opção --</option>
                    {options.map((option, oIdx) => (
                      <option key={oIdx} value={option}>{option}</option>
                    ))}
                  </select>
                );
              })()}

              {/* RENDER - AUTO ID (AUTOMATIC SEQUENTIAL KEY) */}
              {cfg.type === 'auto_id' && (
                <input
                  type="text"
                  readOnly
                  disabled
                  value={isEditing ? currentVal : '(Gerado automaticamente ao salvar)'}
                  className="w-full text-xs p-2.5 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg shadow-3xs cursor-not-allowed font-mono font-medium"
                  id={`field-${headerName}`}
                />
              )}

              {/* RENDER - DEFAULT SIMPLE TEXT */}
              {cfg.type === 'text' && (
                <input
                  type="text"
                  value={currentVal}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                  placeholder={`Preencher ${headerName}`}
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-lg shadow-3xs focus:outline-hidden focus:ring-1 focus:ring-emerald-500 transition-all text-slate-800"
                  id={`field-${headerName}`}
                />
              )}
            </div>
          );
        })}

        {/* Action Button Container */}
        <div className="pt-4 border-t border-slate-200 flex items-center gap-2 shrink-0">
          <button
            type="submit"
            disabled={saving}
            className={`flex-1 text-center font-bold text-xs py-2.5 px-4 rounded-lg flex items-center justify-center gap-1.5 transition-all shadow-xs ${
              isEditing 
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            } disabled:opacity-55`}
            id="btn-save-row"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Gravando...' : isEditing ? 'Salvar Alterações' : 'Salvar no Banco'}
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 hover:text-slate-800 hover:bg-slate-50 font-semibold text-xs rounded-lg transition"
              id="btn-sidebar-cancel"
            >
              Voltar
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
