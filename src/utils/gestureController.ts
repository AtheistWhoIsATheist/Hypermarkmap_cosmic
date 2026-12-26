/**
 * Cross-Platform Gesture Controller (Windows 10 Desktop + iOS Safari / WebKit)
 *
 * Pure, deterministic math for:
 *  1. Multi-touch midpoint-anchored Euclidean pinch-to-zoom + simultaneous two-finger pan
 *  2. 6px tap-vs-drag discrimination so taps select nodes crisply without jitter
 *  3. Smooth inertial pan deceleration after single-finger flicks
 *  4. Horizontal drawer slide-to-dismiss without ever locking vertical iOS scrolling
 */

import { useCallback, useRef, useState } from 'react';
import type React from 'react';

export interface Point2D {
  x: number;
  y: number;
}

export interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
}

export const TAP_MOVE_THRESHOLD_PX = 6;
export const MIN_VIEWPORT_SCALE = 0.1;
export const MAX_VIEWPORT_SCALE = 4.0;
export const INERTIA_FRICTION = 0.91;
export const INERTIA_STOP_SPEED_PX = 0.35;

/**
 * Computes the exact viewport transform when two active touch/pointer contacts
 * move from (prevA, prevB) to (nextA, nextB) in canvas-local CSS pixels.
 *
 * Guarantees zero focal-point drift: the world point directly underneath the
 * previous midpoint remains pinned directly underneath the new midpoint while
 * simultaneously supporting natural two-finger panning.
 */
export function computePinchTransform(
  viewport: ViewportTransform,
  prevA: Point2D,
  prevB: Point2D,
  nextA: Point2D,
  nextB: Point2D,
  minScale: number = MIN_VIEWPORT_SCALE,
  maxScale: number = MAX_VIEWPORT_SCALE
): ViewportTransform {
  const safeScale =
    Number.isFinite(viewport.scale) && viewport.scale > 0 ? viewport.scale : 0.85;
  const safeX = Number.isFinite(viewport.x) ? viewport.x : 0;
  const safeY = Number.isFinite(viewport.y) ? viewport.y : 0;

  const prevMidX = (prevA.x + prevB.x) / 2;
  const prevMidY = (prevA.y + prevB.y) / 2;
  const nextMidX = (nextA.x + nextB.x) / 2;
  const nextMidY = (nextA.y + nextB.y) / 2;

  const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
  const nextDist = Math.hypot(nextB.x - nextA.x, nextB.y - nextA.y);

  // Guard against degenerate zero-distance touches
  const rawRatio = prevDist > 4 && nextDist > 4 ? nextDist / prevDist : 1;
  const clampedRatio = Math.max(0.7, Math.min(1.45, rawRatio));
  const nextScale = Math.max(minScale, Math.min(maxScale, safeScale * clampedRatio));

  // World point anchored under previous midpoint
  const worldAnchorX = (prevMidX - safeX) / safeScale;
  const worldAnchorY = (prevMidY - safeY) / safeScale;

  // Position viewport so worldAnchor sits directly under nextMid
  const nextX = nextMidX - worldAnchorX * nextScale;
  const nextY = nextMidY - worldAnchorY * nextScale;

  return {
    x: Number.isFinite(nextX) ? nextX : safeX,
    y: Number.isFinite(nextY) ? nextY : safeY,
    scale: Number.isFinite(nextScale) ? nextScale : safeScale,
  };
}

/**
 * Returns true when cumulative pointer travel stays strictly within the tap threshold.
 */
export function isTapGesture(
  totalTravelPx: number,
  thresholdPx: number = TAP_MOVE_THRESHOLD_PX
): boolean {
  return Number.isFinite(totalTravelPx) && totalTravelPx <= thresholdPx;
}

/**
 * Advances single-finger pan inertia by one frame (~16.67ms normalized).
 * Returns updated velocity and whether inertia should continue.
 */
export function stepPanInertia(
  vx: number,
  vy: number,
  dtMs: number = 16.6667,
  friction: number = INERTIA_FRICTION,
  stopSpeed: number = INERTIA_STOP_SPEED_PX
): { dx: number; dy: number; nextVx: number; nextVy: number; active: boolean } {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
    return { dx: 0, dy: 0, nextVx: 0, nextVy: 0, active: false };
  }
  const safeDt = Math.max(4, Math.min(48, Number.isFinite(dtMs) ? dtMs : 16.6667));
  const frameScale = safeDt / 16.6667;
  const decay = Math.pow(friction, frameScale);
  const nextVx = vx * decay;
  const nextVy = vy * decay;
  const speed = Math.hypot(nextVx, nextVy);

  if (speed < stopSpeed) {
    return { dx: 0, dy: 0, nextVx: 0, nextVy: 0, active: false };
  }

  return {
    dx: vx * frameScale,
    dy: vy * frameScale,
    nextVx,
    nextVy,
    active: true,
  };
}

export type DrawerSwipeDirection = 'right' | 'left';

export interface DrawerSwipeEvaluation {
  intent: 'undecided' | 'vertical-scroll' | 'horizontal-dismiss';
  offsetPx: number;
  shouldDismiss: boolean;
}

/**
 * Discriminates between vertical reading scroll and horizontal drawer dismissal.
 * Strictly prioritizes vertical scrolling so iOS WebKit scroll feeds never lock up.
 */
export function evaluateDrawerSwipe(
  dx: number,
  dy: number,
  direction: DrawerSwipeDirection,
  dismissThresholdPx: number = 88
): DrawerSwipeEvaluation {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (absX < 10 && absY < 10) {
    return { intent: 'undecided', offsetPx: 0, shouldDismiss: false };
  }

  // Vertical scrolling wins unless horizontal intent is unmistakably dominant
  if (absY >= absX * 0.72) {
    return { intent: 'vertical-scroll', offsetPx: 0, shouldDismiss: false };
  }

  const directedDistance = direction === 'right' ? dx : -dx;
  if (directedDistance <= 0) {
    return { intent: 'undecided', offsetPx: 0, shouldDismiss: false };
  }

  const signedOffset = direction === 'right' ? directedDistance : -directedDistance;
  return {
    intent: 'horizontal-dismiss',
    offsetPx: signedOffset,
    shouldDismiss: directedDistance >= dismissThresholdPx,
  };
}

export interface UseDrawerSlideGestureOptions {
  direction: DrawerSwipeDirection;
  enabled: boolean;
  onDismiss: () => void;
  dismissThresholdPx?: number;
}

export interface UseDrawerSlideGestureResult {
  dragOffsetPx: number;
  isDragging: boolean;
  touchHandlers: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
}

/**
 * Lightweight, scroll-safe horizontal slide-to-dismiss hook for side drawers on touch devices.
 * Never interferes with internal vertical reading lists, text inputs, or horizontal tab strips.
 */
export function useDrawerSlideGesture({
  direction,
  enabled,
  onDismiss,
  dismissThresholdPx = 88,
}: UseDrawerSlideGestureOptions): UseDrawerSlideGestureResult {
  const [dragOffsetPx, setDragOffsetPx] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const originRef = useRef<{ x: number; y: number } | null>(null);
  const lockedIntentRef = useRef<'undecided' | 'vertical-scroll' | 'horizontal-dismiss'>('undecided');
  const lastOffsetRef = useRef<number>(0);

  const reset = useCallback(() => {
    originRef.current = null;
    lockedIntentRef.current = 'undecided';
    lastOffsetRef.current = 0;
    setDragOffsetPx(0);
    setIsDragging(false);
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      // Never hijack horizontal scrolling inside tab strips, inputs, textareas, or sliders
      if (
        target?.closest('[data-horizontal-scroll="true"]') ||
        target?.closest('input, textarea, select')
      ) {
        return;
      }
      const touch = e.touches[0];
      originRef.current = { x: touch.clientX, y: touch.clientY };
      lockedIntentRef.current = 'undecided';
      lastOffsetRef.current = 0;
    },
    [enabled]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || !originRef.current || e.touches.length !== 1) return;
      if (lockedIntentRef.current === 'vertical-scroll') return;

      const touch = e.touches[0];
      const dx = touch.clientX - originRef.current.x;
      const dy = touch.clientY - originRef.current.y;

      const evalResult = evaluateDrawerSwipe(dx, dy, direction, dismissThresholdPx);
      if (lockedIntentRef.current === 'undecided') {
        if (evalResult.intent === 'vertical-scroll') {
          lockedIntentRef.current = 'vertical-scroll';
          return;
        }
        if (evalResult.intent === 'horizontal-dismiss') {
          lockedIntentRef.current = 'horizontal-dismiss';
          setIsDragging(true);
        } else {
          return;
        }
      }

      if (lockedIntentRef.current === 'horizontal-dismiss') {
        const directed = direction === 'right' ? Math.max(0, dx) : Math.min(0, dx);
        lastOffsetRef.current = directed;
        setDragOffsetPx(directed);
      }
    },
    [enabled, direction, dismissThresholdPx]
  );

  const finish = useCallback(() => {
    if (!originRef.current) return;
    const directedDistance =
      direction === 'right' ? lastOffsetRef.current : -lastOffsetRef.current;
    const shouldClose =
      lockedIntentRef.current === 'horizontal-dismiss' &&
      directedDistance >= dismissThresholdPx;
    reset();
    if (shouldClose) {
      onDismiss();
    }
  }, [direction, dismissThresholdPx, onDismiss, reset]);

  return {
    dragOffsetPx,
    isDragging,
    touchHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finish,
      onTouchCancel: reset,
    },
  };
}
