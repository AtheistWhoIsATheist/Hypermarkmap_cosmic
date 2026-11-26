/**
 * JOURNAL314 Ω³ — Isolated 3d-force-graph Dynamic Loader Adapter
 *
 * Local Vite / npm build imports the bundled `3d-force-graph` package.
 * To deploy in a browser-native ESM sandbox (e.g., zo.space without local
 * node_modules), swap ONLY the single import line below to:
 *   const mod = await import(/* @vite-ignore *\/ 'https://esm.sh/3d-force-graph@1.79.0?bundle&deps=three@0.172.0');
 */

export type ForceGraph3DFactory = (configOptions?: Record<string, unknown>) => (domElement: HTMLElement) => any;

export async function loadForceGraph3D(): Promise<ForceGraph3DFactory> {
  const mod = await import('3d-force-graph');
  const factory = (mod as unknown as { default?: unknown }).default ?? mod;
  if (typeof factory !== 'function') {
    throw new Error('3d-force-graph module did not export a callable constructor.');
  }
  return factory as ForceGraph3DFactory;
}
