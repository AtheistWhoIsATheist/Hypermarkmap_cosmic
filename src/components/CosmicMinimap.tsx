import React, { useRef, useEffect, useCallback } from 'react';
import type { PositionedVisualNode, ViewportCamera } from '../utils/graphSpatialEngine';
import { SCHOLARLY_TOOLTIPS } from '../utils/scholarlyLabels';

interface CosmicMinimapProps {
  nodes: PositionedVisualNode[];
  viewport: ViewportCamera;
  canvasWidth: number;
  canvasHeight: number;
  onPanToWorld: (worldX: number, worldY: number) => void;
  className?: string;
}

export const CosmicMinimap: React.FC<CosmicMinimapProps> = ({
  nodes,
  viewport,
  canvasWidth,
  canvasHeight,
  onPanToWorld,
  className = ''
}) => {
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);

  const bounds = React.useMemo(() => {
    if (!nodes || nodes.length === 0) {
      return { minX: -600, maxX: 600, minY: -400, maxY: 400, width: 1200, height: 800 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const node of nodes) {
      if (Number.isFinite(node.x) && Number.isFinite(node.y)) {
        if (node.x < minX) minX = node.x;
        if (node.x > maxX) maxX = node.x;
        if (node.y < minY) minY = node.y;
        if (node.y > maxY) maxY = node.y;
      }
    }

    if (!Number.isFinite(minX)) {
      return { minX: -600, maxX: 600, minY: -400, maxY: 400, width: 1200, height: 800 };
    }

    const pad = 120;
    minX -= pad;
    maxX += pad;
    minY -= pad;
    maxY += pad;

    return {
      minX,
      maxX,
      minY,
      maxY,
      width: Math.max(200, maxX - minX),
      height: Math.max(200, maxY - minY)
    };
  }, [nodes]);

  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Smoky gunmetal backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#12151a');
    bgGrad.addColorStop(1, '#181c24');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle hairline grid
    ctx.strokeStyle = 'rgba(180, 192, 208, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 20; x < w; x += 20) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 15; y < h; y += 15) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    const scaleX = (w - 16) / bounds.width;
    const scaleY = (h - 16) / bounds.height;
    const mapScale = Math.min(scaleX, scaleY);

    const offsetX = 8 + (w - 16 - bounds.width * mapScale) / 2;
    const offsetY = 8 + (h - 16 - bounds.height * mapScale) / 2;

    const worldToMap = (wx: number, wy: number) => ({
      mx: offsetX + (wx - bounds.minX) * mapScale,
      my: offsetY + (wy - bounds.minY) * mapScale
    });

    // Mineral note dots
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) continue;
      const { mx, my } = worldToMap(node.x, node.y);

      let dotColor = '#7e97b0';
      let dotR = 1.5;

      if (node.isClusterHub || node.nodeKind === 'document-hub') {
        dotColor = '#6d9b85';
        dotR = 2.8;
      } else if (node.nodeKind === 'section') {
        dotColor = '#cbd5e1';
        dotR = 2.1;
      } else if (node.nodeKind === 'unresolved-reference') {
        dotColor = '#c89b54';
        dotR = 1.8;
      } else if (node.color?.includes('#b85c5c')) {
        dotColor = '#b85c5c';
        dotR = 1.9;
      }

      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(mx, my, dotR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Viewport rectangle
    const safeScale = Number.isFinite(viewport.scale) && viewport.scale > 0 ? viewport.scale : 0.85;
    const safeW = canvasWidth > 0 ? canvasWidth : 1000;
    const safeH = canvasHeight > 0 ? canvasHeight : 700;

    const viewWorldLeft = -viewport.x / safeScale;
    const viewWorldTop = -viewport.y / safeScale;
    const viewWorldRight = viewWorldLeft + safeW / safeScale;
    const viewWorldBottom = viewWorldTop + safeH / safeScale;

    const topLeft = worldToMap(viewWorldLeft, viewWorldTop);
    const bottomRight = worldToMap(viewWorldRight, viewWorldBottom);

    const boxX = Math.max(2, Math.min(w - 6, topLeft.mx));
    const boxY = Math.max(2, Math.min(h - 6, topLeft.my));
    const boxW = Math.max(8, Math.min(w - 4, bottomRight.mx - topLeft.mx));
    const boxH = Math.max(8, Math.min(h - 4, bottomRight.my - topLeft.my));

    ctx.fillStyle = 'rgba(203, 213, 225, 0.08)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = '#c89b54';
    ctx.lineWidth = 1.8;
    const arm = 3;
    ctx.beginPath();
    ctx.moveTo(boxX, boxY + arm);
    ctx.lineTo(boxX, boxY);
    ctx.lineTo(boxX + arm, boxY);
    ctx.stroke();
  }, [nodes, viewport, canvasWidth, canvasHeight, bounds]);

  const handleMinimapInteraction = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = minimapCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const w = canvas.width;
      const h = canvas.height;
      const clickX = (e.clientX - rect.left) * (w / rect.width);
      const clickY = (e.clientY - rect.top) * (h / rect.height);

      const scaleX = (w - 16) / bounds.width;
      const scaleY = (h - 16) / bounds.height;
      const mapScale = Math.min(scaleX, scaleY);
      if (!Number.isFinite(mapScale) || mapScale <= 0) return;

      const offsetX = 8 + (w - 16 - bounds.width * mapScale) / 2;
      const offsetY = 8 + (h - 16 - bounds.height * mapScale) / 2;

      const worldX = bounds.minX + (clickX - offsetX) / mapScale;
      const worldY = bounds.minY + (clickY - offsetY) / mapScale;
      if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return;

      onPanToWorld(worldX, worldY);
    },
    [bounds, onPanToWorld]
  );

  return (
    <div
      className={`relative rounded-xl overflow-hidden border border-[#b4c0d0]/20 shadow-[0_10px_28px_rgba(0,0,0,0.52)] bg-[#181c24]/88 backdrop-blur-md ${className}`}
      title={SCHOLARLY_TOOLTIPS.overviewMap}
    >
      <div className="flex items-center justify-between px-2.5 py-1 bg-[#1b2029]/90 border-b border-[#b4c0d0]/12 text-[10px] font-sans text-[#9aa6b8]">
        <span className="flex items-center gap-1.5 text-[#e6ecf5] font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#cbd5e1]" />
          Overview Map
        </span>
        <span className="text-[#6b778a] text-[10px]">{nodes.length.toLocaleString()} notes</span>
      </div>
      <canvas
        ref={minimapCanvasRef}
        width={180}
        height={110}
        onPointerDown={(e) => {
          isDraggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          handleMinimapInteraction(e);
        }}
        onPointerMove={(e) => {
          if (isDraggingRef.current) {
            handleMinimapInteraction(e);
          }
        }}
        onPointerUp={(e) => {
          isDraggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={(e) => {
          isDraggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className="w-[180px] h-[110px] block cursor-crosshair active:cursor-grabbing"
      />
    </div>
  );
};
