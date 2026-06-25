import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

const INITIAL_STATE: State = { hasError: false, error: null };

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    (this as any).state = INITIAL_STATE;
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary] Erro não capturado:', error, info.componentStack);
  }

  render(): ReactNode {
    const state = (this as any).state as State;
    const props = (this as any).props as Props;

    if (state.hasError) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
          <div className="text-center max-w-md mx-auto p-8 bg-white rounded-2xl shadow-lg border border-slate-200">
            <div className="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7 text-red-500" />
            </div>
            <h1 className="text-xl font-black text-slate-800 mb-2">Algo deu errado</h1>
            <p className="text-sm text-slate-500 mb-4">Ocorreu um erro inesperado na aplicação.</p>
            {state.error && (
              <p className="text-xs text-slate-400 font-mono bg-slate-50 rounded-lg p-3 mb-6 text-left break-all">
                {state.error.message}
              </p>
            )}
            <button
              onClick={() => { window.location.href = '/'; }}
              className="flex items-center gap-2 mx-auto bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm transition"
            >
              <RefreshCw className="w-4 h-4" />
              Reiniciar Aplicação
            </button>
          </div>
        </div>
      );
    }

    return props.children;
  }
}
