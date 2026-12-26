import assert from 'node:assert/strict';
import {
  computePinchTransform,
  evaluateDrawerSwipe,
  isTapGesture,
  stepPanInertia,
  TAP_MOVE_THRESHOLD_PX,
} from '../src/utils/gestureController.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running cross-platform gesture controller tests...');

test('isTapGesture enforces the 6px tap-vs-drag threshold', () => {
  assert.equal(TAP_MOVE_THRESHOLD_PX, 6);
  assert.equal(isTapGesture(0), true);
  assert.equal(isTapGesture(5.9), true);
  assert.equal(isTapGesture(6), true);
  assert.equal(isTapGesture(6.1), false);
  assert.equal(isTapGesture(24), false);
});

test('computePinchTransform preserves exact world anchor under pinch midpoint (zero focal-point drift)', () => {
  const initial = { x: 120, y: 80, scale: 1.0 };
  const prevA = { x: 200, y: 300 };
  const prevB = { x: 300, y: 300 };
  // Midpoint is (250, 300); fingers spread symmetrically by 1.2x
  const nextA = { x: 190, y: 300 };
  const nextB = { x: 310, y: 300 };

  const worldMidBeforeX = (250 - initial.x) / initial.scale;
  const worldMidBeforeY = (300 - initial.y) / initial.scale;

  const next = computePinchTransform(initial, prevA, prevB, nextA, nextB);
  assert.ok(Math.abs(next.scale - 1.2) < 1e-6);

  const worldMidAfterX = (250 - next.x) / next.scale;
  const worldMidAfterY = (300 - next.y) / next.scale;

  assert.ok(Math.abs(worldMidAfterX - worldMidBeforeX) < 1e-6);
  assert.ok(Math.abs(worldMidAfterY - worldMidBeforeY) < 1e-6);
});

test('computePinchTransform supports simultaneous two-finger pan and zoom', () => {
  const initial = { x: 0, y: 0, scale: 1.0 };
  const prevA = { x: 100, y: 100 };
  const prevB = { x: 200, y: 100 };
  // Same finger distance (no zoom), shifted right by 40px and down by 25px
  const nextA = { x: 140, y: 125 };
  const nextB = { x: 240, y: 125 };

  const next = computePinchTransform(initial, prevA, prevB, nextA, nextB);
  assert.ok(Math.abs(next.scale - 1.0) < 1e-6);
  assert.ok(Math.abs(next.x - 40) < 1e-6);
  assert.ok(Math.abs(next.y - 25) < 1e-6);
});

test('computePinchTransform clamps scale strictly inside [0.1, 4.0]', () => {
  const zoomedIn = computePinchTransform(
    { x: 0, y: 0, scale: 3.9 },
    { x: 100, y: 100 },
    { x: 200, y: 100 },
    { x: 50, y: 100 },
    { x: 250, y: 100 }
  );
  assert.equal(zoomedIn.scale, 4.0);

  const zoomedOut = computePinchTransform(
    { x: 0, y: 0, scale: 0.11 },
    { x: 50, y: 100 },
    { x: 250, y: 100 },
    { x: 125, y: 100 },
    { x: 175, y: 100 }
  );
  assert.equal(zoomedOut.scale, 0.1);
});

test('stepPanInertia decays smoothly and halts cleanly below stop threshold', () => {
  let vx = 14;
  let vy = -6;
  let steps = 0;
  let active = true;
  while (active && steps < 120) {
    const res = stepPanInertia(vx, vy, 16.6667);
    vx = res.nextVx;
    vy = res.nextVy;
    active = res.active;
    steps += 1;
  }
  assert.equal(active, false);
  assert.ok(steps > 10 && steps < 80, `Expected smooth inertia duration, got ${steps} steps`);
});

test('evaluateDrawerSwipe protects vertical reading scroll and recognizes intentional horizontal dismiss', () => {
  // Diagonal / mostly vertical scroll must lock to vertical-scroll
  const vertical = evaluateDrawerSwipe(18, 42, 'right', 88);
  assert.equal(vertical.intent, 'vertical-scroll');
  assert.equal(vertical.shouldDismiss, false);

  // Small horizontal nudge stays undecided
  const tiny = evaluateDrawerSwipe(6, 2, 'right', 88);
  assert.equal(tiny.intent, 'undecided');

  // Intentional right swipe past threshold dismisses right drawer
  const dismissRight = evaluateDrawerSwipe(96, 12, 'right', 88);
  assert.equal(dismissRight.intent, 'horizontal-dismiss');
  assert.equal(dismissRight.shouldDismiss, true);
  assert.equal(dismissRight.offsetPx, 96);

  // Intentional left swipe dismisses left drawer
  const dismissLeft = evaluateDrawerSwipe(-102, -8, 'left', 88);
  assert.equal(dismissLeft.intent, 'horizontal-dismiss');
  assert.equal(dismissLeft.shouldDismiss, true);
  assert.equal(dismissLeft.offsetPx, -102);

  // Opposite horizontal direction does not dismiss
  const wrongWay = evaluateDrawerSwipe(-95, 4, 'right', 88);
  assert.equal(wrongWay.shouldDismiss, false);
});

console.log(`All ${passed} gesture controller tests passed.`);
