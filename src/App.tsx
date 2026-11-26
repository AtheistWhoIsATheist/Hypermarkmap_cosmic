import React, { Component, Suspense, lazy, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { CosmicForceAtlas } from './components/CosmicForceAtlas';

const ARCHITECT_PATH = '/architect';

const ArchitectShell = lazy(() =>
  import('./app/ArchitectShell').then((module) => ({ default: module.ArchitectShell })),
);

function isArchitectRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === ARCHITECT_PATH || path === `${ARCHITECT_PATH}/`;
}

function ArchitectFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#040609] text-slate-400">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#d8a657]/30 border-t-[#d8a657]" />
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">
          Loading Architect workbench…
        </p>
      </div>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[Cosmic Force Atlas] Uncaught rendering exception:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#040609] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
          <div className="p-4 rounded-full bg-[#1a130b] border border-[#d98a4a]/40 text-[#d98a4a] mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-xl atlas-serif font-semibold text-slate-100 mb-2">
            JOURNAL314 Ω³ — Cosmic Force Atlas Interrupted
          </h1>
          <p className="text-xs font-mono text-slate-400 max-w-md mb-6">
            {this.state.error?.message || 'An unexpected rendering error occurred within the 3D canvas.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#0d1c29] hover:bg-[#13293d] border border-sky-400/40 text-sky-200 text-xs font-mono uppercase tracking-[0.16em] flex items-center gap-2 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>REINITIALIZE ATLAS</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  if (isArchitectRoute()) {
    return (
      <main className="w-screen h-screen overflow-y-auto bg-[#040609] text-slate-100">
        <ErrorBoundary>
          <Suspense fallback={<ArchitectFallback />}>
            <ArchitectShell />
          </Suspense>
        </ErrorBoundary>
      </main>
    );
  }

  return (
    <main className="w-screen h-screen overflow-hidden bg-[#040609]">
      <ErrorBoundary>
        <CosmicForceAtlas />
      </ErrorBoundary>
    </main>
  );
}
