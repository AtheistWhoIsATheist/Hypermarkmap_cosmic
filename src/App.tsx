import React, { Component, Suspense, lazy, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { TopologyVisualizer } from './components/TopologyVisualizer';

const ARCHITECT_PATH = '/architect';
const ATLAS3D_PATH = '/atlas3d';

const ArchitectShell = lazy(() =>
  import('./app/ArchitectShell').then((module) => ({ default: module.ArchitectShell })),
);

const CosmicForceAtlas = lazy(() =>
  import('./components/CosmicForceAtlas').then((module) => ({ default: module.CosmicForceAtlas })),
);

function getNormalizedPath(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname.replace(/\/+$/, '') || '/';
}

function RouteFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#12151a] text-[#cbd5e1]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#b4c0d0]/25 border-t-[#cbd5e1]" />
        <p className="font-sans text-xs tracking-wide text-[#9aa6b8]">
          {label}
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
    console.error('[JOURNAL314 Hypermap] Uncaught rendering exception:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#12151a] text-[#e6ecf5] flex flex-col items-center justify-center p-6 text-center">
          <div className="p-4 rounded-full bg-[#1b2029] border border-[#b4c0d0]/28 text-[#cbd5e1] mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-semibold text-[#e6ecf5] mb-2">
            JOURNAL314 Ω — Workspace Interrupted
          </h1>
          <p className="text-xs font-sans text-[#9aa6b8] max-w-md mb-6">
            {this.state.error?.message || 'An unexpected rendering error occurred within the workspace.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/32 text-[#e6ecf5] text-xs font-medium flex items-center gap-2 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reload Workspace</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const path = getNormalizedPath();

  if (path === ARCHITECT_PATH) {
    return (
      <main className="w-screen h-screen overflow-y-auto bg-[#12151a] text-[#e6ecf5]">
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback label="Loading System Console…" />}>
            <ArchitectShell />
          </Suspense>
        </ErrorBoundary>
      </main>
    );
  }

  if (path === ATLAS3D_PATH) {
    return (
      <main className="w-screen h-screen overflow-hidden bg-[#12151a]">
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback label="Loading 3D Map…" />}>
            <CosmicForceAtlas />
          </Suspense>
        </ErrorBoundary>
      </main>
    );
  }

  return (
    <main className="w-screen h-screen overflow-hidden bg-[#12151a]">
      <ErrorBoundary>
        <TopologyVisualizer
          onOpenArchitect={() => {
            window.location.href = ARCHITECT_PATH;
          }}
        />
      </ErrorBoundary>
    </main>
  );
}
