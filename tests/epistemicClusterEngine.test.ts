import assert from 'node:assert';
import { MARKMAP_EPITEMIC_TOPOLOGY } from '../src/components/GroundedEpistemicTopologyData';
import { projectViewGraph, type PositionedVisualNode } from '../src/utils/graphSpatialEngine';
import {
  ACTIVE_CLUSTER_DIMENSIONS,
  classifyNodeOriginType,
  CLUSTER_DIMENSION_REGISTRY,
  CLUSTER_NODE_BUDGET,
  composeTransitionForces,
  computeMetadataForceClusters,
  createCanonicalReturnForce,
  createClusterAttractionForce,
  createClusterTransitionController,
  DEFAULT_TRANSITION_DURATION_MS,
  METADATA_CLUSTER_DIMENSIONS,
  resolveNodeMetadataCategory,
  type ActiveClusterDimension,
  type AnimationFrameDriver,
  type ClusterSimNode,
  type ClusterTransitionStateRef
} from '../src/utils/epistemicClusterEngine';
import type { GraphEdge, GraphNode } from '../src/types/graph';

function runEpistemicClusterTests() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`✓ PASS: ${name}`);
    passed += 1;
  };

  const sampleIngestedNodes: GraphNode[] = [
    {
      id: 'ing_doc_1',
      hash: 'h1',
      label: 'Apophatic Treatise',
      title: 'Apophatic Treatise',
      nodeKind: 'document-hub',
      sourceFile: 'apophatic.md',
      mimeType: 'text/markdown',
      content: 'Treatise on apophatic negation.',
      description: 'Treatise on apophatic negation.',
      systemStage: 'Stage III: Apophatic Liminality',
      thematicGroup: 'Apophatic Dynamics',
      citations: [{ id: 'cit_ing_1', sourceTitle: 'Mystical Theology (1946)' }],
      metadata: { Warrant: 'W4' },
      connectedNodeIds: ['markmap_root'],
      createdAt: Date.now(),
      warrant: 'W4',
      confidenceStatus: 'source-explicit',
      isIngested: true,
      documentId: 'doc_apophatic'
    },
    {
      id: 'ing_concept_1',
      hash: 'h2',
      label: 'Kenotic Suspension',
      title: 'Kenotic Suspension',
      nodeKind: 'concept',
      sourceFile: 'apophatic.md',
      mimeType: 'text/markdown',
      content: 'Suspension of ontotheological ground.',
      description: 'Suspension of ontotheological ground.',
      systemStage: 'Stage III: Apophatic Liminality',
      thematicGroup: 'Apophatic Dynamics',
      citations: [],
      metadata: { Warrant: 'W3' },
      connectedNodeIds: ['ing_doc_1', 'markmap_root'],
      createdAt: Date.now(),
      warrant: 'W3',
      confidenceStatus: 'strongly-supported-inference',
      isIngested: true,
      documentId: 'doc_apophatic'
    }
  ];

  const sampleIngestedEdges: GraphEdge[] = [
    {
      id: 'e_ing_1',
      source: 'ing_doc_1',
      target: 'ing_concept_1',
      relationType: 'contains',
      edgeCategory: 'structural'
    },
    {
      id: 'e_ing_2',
      source: 'ing_concept_1',
      target: 'markmap_root',
      relationType: 'develops',
      edgeCategory: 'philosophical'
    }
  ];

  const baseView = projectViewGraph({
    treeData: MARKMAP_EPITEMIC_TOPOLOGY,
    ingestedGraph: { nodes: sampleIngestedNodes, edges: sampleIngestedEdges },
    densityMode: 'full',
    lodTier: 2,
    expandedClusterIds: new Set(['ing_doc_1']),
    searchQuery: '',
    selectedNodeId: null,
    hoveredNodeId: null
  });

  // Snapshot canonical coordinates before any clustering or transition runs
  const canonicalCoordsSnapshot = new Map(
    baseView.positionedNodes.map((n) => [n.id, { x: n.x, y: n.y, clusterId: n.clusterId }])
  );
  const canonicalEdgesSnapshot = new Map(
    baseView.bundledEdges.map((e) => [
      e.id,
      { sx: e.sourceX, sy: e.sourceY, tx: e.targetX, ty: e.targetY }
    ])
  );

  const assertCanonicalUntouched = () => {
    for (const orig of baseView.positionedNodes) {
      const snap = canonicalCoordsSnapshot.get(orig.id)!;
      assert.strictEqual(orig.x, snap.x, `Canonical x mutated for ${orig.id}`);
      assert.strictEqual(orig.y, snap.y, `Canonical y mutated for ${orig.id}`);
      assert.strictEqual(orig.clusterId, snap.clusterId, `Canonical clusterId mutated for ${orig.id}`);
    }
    for (const origEdge of baseView.bundledEdges) {
      const snap = canonicalEdgesSnapshot.get(origEdge.id)!;
      assert.strictEqual(origEdge.sourceX, snap.sx);
      assert.strictEqual(origEdge.sourceY, snap.sy);
      assert.strictEqual(origEdge.targetX, snap.tx);
      assert.strictEqual(origEdge.targetY, snap.ty);
    }
  };

  test('CLUSTER_DIMENSION_REGISTRY exposes originType as default plus all 5 epistemic dimensions', () => {
    assert.strictEqual(ACTIVE_CLUSTER_DIMENSIONS[0].id, 'originType');
    assert.strictEqual(ACTIVE_CLUSTER_DIMENSIONS.length, 6);
    assert(CLUSTER_DIMENSION_REGISTRY.originType, 'Missing originType in registry');
    assert(CLUSTER_DIMENSION_REGISTRY.thematicGroup, 'Missing thematicGroup in registry');
    assert(CLUSTER_DIMENSION_REGISTRY.systemStage, 'Missing systemStage in registry');
    assert(CLUSTER_DIMENSION_REGISTRY.epistemicType, 'Missing epistemicType in registry');
    assert(CLUSTER_DIMENSION_REGISTRY.warrant, 'Missing warrant in registry');
    assert(CLUSTER_DIMENSION_REGISTRY.epistemicStatus, 'Missing epistemicStatus in registry');
  });

  test('originType enforces strict Ingested -> Citation -> Primary -> Unclassified priority', () => {
    // Ingested node that ALSO carries citations must stay 'ingested' (Ingested wins first)
    const ingestedWithCitations = classifyNodeOriginType({
      id: 'ing_x',
      title: 'Ingested Quoted Passage',
      isIngested: true,
      sourceFile: 'notes.md',
      citations: [{ id: 'c1', sourceTitle: 'Being and Time (1927)' }]
    });
    assert.strictEqual(ingestedWithCitations.key, 'ingested');

    // Canonical node carrying citations or quoteText classifies as 'citation' (Citation second)
    const citedCanonical = classifyNodeOriginType({
      id: 'markmap_root',
      title: 'Root With Citations',
      type: 'root',
      citations: [{ id: 'c1', sourceTitle: 'Prolegomena' }]
    });
    assert.strictEqual(citedCanonical.key, 'citation');

    const quoteFragment = classifyNodeOriginType({
      id: 'mm_quote_frag',
      title: 'Quote Fragment',
      type: 'quote'
    });
    assert.strictEqual(quoteFragment.key, 'citation');

    // Uncited canonical node classifies as 'primary' (Primary third)
    const primaryBaseline = classifyNodeOriginType({
      id: 'mm_rc_1',
      title: 'Thought',
      type: 'leaf'
    });
    assert.strictEqual(primaryBaseline.key, 'primary');

    // Bare node lacking explicit origin markers falls back safely to 'unclassified'
    const bareNode = classifyNodeOriginType({
      id: 'orphan_raw_99',
      title: 'Mystery Node'
    });
    assert.strictEqual(bareNode.key, 'unclassified');
  });

  test('Bypass mode ("none") returns canonical layout untouched with zero clusters', () => {
    const res = computeMetadataForceClusters(baseView.positionedNodes, baseView.bundledEdges, {
      dimension: 'none'
    });
    assert.strictEqual(res.positionedNodes, baseView.positionedNodes);
    assert.strictEqual(res.bundledEdges, baseView.bundledEdges);
    assert.strictEqual(res.clusters.length, 0);
  });

  test('All 6 active epistemic dimensions produce finite coordinates, hulls, and zero canonical mutation', () => {
    const activeDims = METADATA_CLUSTER_DIMENSIONS.map((d) => d.id).filter(
      (id): id is ActiveClusterDimension => id !== 'none'
    );
    assert.strictEqual(activeDims.length, 6);

    for (const dim of activeDims) {
      const res = computeMetadataForceClusters(baseView.positionedNodes, baseView.bundledEdges, {
        dimension: dim,
        clusterStrength: 0.65,
        nodeSpacing: 10
      });

      assert.strictEqual(res.positionedNodes.length, baseView.positionedNodes.length);
      assert(res.clusters.length >= 2, `Expected >= 2 clusters for dimension ${dim}`);

      const clusteredById = new Map(res.positionedNodes.map((n) => [n.id, n]));

      for (const node of res.positionedNodes) {
        assert(Number.isFinite(node.x) && Number.isFinite(node.y), `Non-finite coords in ${dim}`);
        assert(res.nodeClusterMap.has(node.id), `Missing cluster mapping for ${node.id}`);
        if (node.parent) {
          const clonedParent = clusteredById.get(node.parent.id);
          assert(clonedParent, `Parent ${node.parent.id} missing`);
          assert.strictEqual(node.parent, clonedParent, 'Parent pointer must reference cloned node');
        }
      }

      for (const edge of res.bundledEdges) {
        const s = clusteredById.get(edge.source);
        const t = clusteredById.get(edge.target);
        if (s && t) {
          assert.strictEqual(edge.sourceX, s.x);
          assert.strictEqual(edge.sourceY, s.y);
          assert.strictEqual(edge.targetX, t.x);
          assert.strictEqual(edge.targetY, t.y);
        }
      }

      for (const c of res.clusters) {
        assert(Number.isFinite(c.centroid.x) && Number.isFinite(c.centroid.y));
        assert(c.radius > 0);
        if (c.count >= 3) {
          assert(c.hull.length >= 3, `Expected convex hull for cluster ${c.label}`);
        }
      }
    }

    assertCanonicalUntouched();
  });

  test('ClusterTransitionController demonstrates progressive multi-tick convergence toward Origin / Type targets', () => {
    const controller = createClusterTransitionController();
    const startSnap = controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.6,
      nodeSpacing: 10
    });

    assert.strictEqual(controller.isRunning(), true);
    assert.strictEqual(startSnap.mode, 'clustered');
    assert(startSnap.clusters.length >= 3, 'Expected primary, citation, and ingested clusters');

    const measureMeanDistToTarget = (
      nodes: PositionedVisualNode[],
      clusters: typeof startSnap.clusters
    ) => {
      const targetByNodeId = new Map<string, { x: number; y: number }>();
      for (const c of clusters) {
        for (const nid of c.nodeIds) {
          targetByNodeId.set(nid, c.targetCentroid);
        }
      }
      let sum = 0;
      let count = 0;
      for (const n of nodes) {
        const t = targetByNodeId.get(n.id);
        if (!t) continue;
        sum += Math.hypot(n.x - t.x, n.y - t.y);
        count += 1;
      }
      return sum / Math.max(1, count);
    };

    const snapAfter1 = controller.stepTick(1);
    const dist1 = measureMeanDistToTarget(snapAfter1.positionedNodes, snapAfter1.clusters);

    const snapAfter25 = controller.stepTick(25);
    const dist25 = measureMeanDistToTarget(snapAfter25.positionedNodes, snapAfter25.clusters);

    assert(
      dist25 < dist1,
      `Expected progressive convergence: dist@25 (${dist25.toFixed(1)}) < dist@1 (${dist1.toFixed(1)})`
    );
    assert(snapAfter25.hullAlpha > snapAfter1.hullAlpha, 'Expected hullAlpha to fade in smoothly');
    assertCanonicalUntouched();
  });

  test('Mid-flight reversal & return to Standard Layout settles smoothly to exact canonical coordinates with hullAlpha=0', () => {
    const controller = createClusterTransitionController();
    controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.7,
      nodeSpacing: 10
    });

    // Advance 10 frames mid-flight, then abruptly reverse to Standard Layout
    const midFlight = controller.stepTick(10);
    const midPosById = new Map(midFlight.positionedNodes.map((n) => [n.id, { x: n.x, y: n.y }]));

    const returnStart = controller.startTransition({
      mode: 'standard',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges
    });

    // Seamless handoff: initial return frame starts from exact mid-flight coordinates (zero teleport)
    for (const n of returnStart.positionedNodes) {
      const mid = midPosById.get(n.id)!;
      assert.strictEqual(n.x, mid.x, `Expected seamless handoff x for ${n.id}`);
      assert.strictEqual(n.y, mid.y, `Expected seamless handoff y for ${n.id}`);
    }

    // Step until settled
    let finalSnap = returnStart;
    for (let i = 0; i < 120 && controller.isRunning(); i++) {
      finalSnap = controller.stepTick(1);
    }

    assert.strictEqual(controller.isRunning(), false, 'Expected standard return to settle');
    assert.strictEqual(finalSnap.hullAlpha, 0, 'Expected cluster hulls to fade out to 0');
    assert.strictEqual(finalSnap.clusters.length, 0);

    // Zero drift: every node matches canonical coordinates exactly
    for (const n of finalSnap.positionedNodes) {
      const snap = canonicalCoordsSnapshot.get(n.id)!;
      assert.strictEqual(n.x, snap.x, `Expected exact canonical x restoration for ${n.id}`);
      assert.strictEqual(n.y, snap.y, `Expected exact canonical y restoration for ${n.id}`);
    }

    // Explicit cancellation safety
    controller.startTransition({
      mode: 'clustered',
      dimension: 'systemStage',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges
    });
    assert.strictEqual(controller.isRunning(), true);
    controller.cancel();
    assert.strictEqual(controller.isRunning(), false);
    assertCanonicalUntouched();
  });

  test('Degenerate single-category graphs and non-finite coordinates are guarded safely', () => {
    // Custom force factories guard against NaN/Infinity without throwing or poisoning velocity
    const simNode: ClusterSimNode = {
      id: 'nan_guard',
      x: Number.NaN,
      y: 10,
      vx: 0,
      vy: 0,
      canonicalX: 50,
      canonicalY: 50,
      radius: 10,
      clusterKey: 'primary'
    };
    const attract = createClusterAttractionForce(new Map([['primary', { x: 100, y: 100 }]]), 0.5);
    attract.initialize!([simNode], () => 0.5);
    attract(0.8);
    assert(Number.isFinite(simNode.vx) && Number.isFinite(simNode.vy));

    const canon = createCanonicalReturnForce(0.4);
    canon.initialize!([simNode], () => 0.5);
    canon(0.8);
    assert(Number.isFinite(simNode.vx) && Number.isFinite(simNode.vy));

    // Single-category graph centers cleanly at (0,0) with zero divide-by-zero
    const singleCategoryNodes: PositionedVisualNode[] = [
      { id: 'mm_s1', title: 'Single A', type: 'concept', x: 10, y: 20, radius: 10 },
      { id: 'mm_s2', title: 'Single B', type: 'concept', x: 40, y: -15, radius: 10 },
      { id: 'mm_s3', title: 'Single C', type: 'concept', x: -30, y: 25, radius: 10 }
    ];
    const singleRes = computeMetadataForceClusters(singleCategoryNodes, [], {
      dimension: 'originType',
      clusterStrength: 0.55,
      nodeSpacing: 10
    });
    assert.strictEqual(singleRes.clusters.length, 1);
    assert.deepStrictEqual(singleRes.clusters[0].targetCentroid, { x: 0, y: 0 });
    for (const n of singleRes.positionedNodes) {
      assert(Number.isFinite(n.x) && Number.isFinite(n.y));
    }

    // Warrant resolution compatibility check
    const warrantRes = resolveNodeMetadataCategory(
      {
        id: 'w_test',
        title: 'Test',
        metadata: [{ label: 'Warrant Classification', value: 'W4 (Directly Attested)' }]
      },
      'warrant'
    );
    assert.strictEqual(warrantRes.key, 'w4');
    assert.strictEqual(warrantRes.label, 'W4 · Attested');
  });

  test('Higher clusterStrength pulls same-category nodes tighter around their category centroids', () => {
    const measureMeanSpread = (strength: number) => {
      const res = computeMetadataForceClusters(baseView.positionedNodes, baseView.bundledEdges, {
        dimension: 'epistemicType',
        clusterStrength: strength,
        nodeSpacing: 10
      });
      const byId = new Map(res.positionedNodes.map((n) => [n.id, n]));
      let totalDist = 0;
      let count = 0;
      for (const cluster of res.clusters) {
        for (const nid of cluster.nodeIds) {
          const n = byId.get(nid)!;
          totalDist += Math.hypot(n.x - cluster.centroid.x, n.y - cluster.centroid.y);
          count += 1;
        }
      }
      return totalDist / Math.max(1, count);
    };

    const looseSpread = measureMeanSpread(0.2);
    const tightSpread = measureMeanSpread(0.9);
    assert(
      tightSpread < looseSpread,
      `Expected tight cluster spread (${tightSpread.toFixed(1)}) < loose spread (${looseSpread.toFixed(1)})`
    );
  });

  test('ClusterTransitionController is bit-identical across independent runs even with coincident coordinates', () => {
    const coincidentNodes: PositionedVisualNode[] = [
      { id: 'mm_dup_1', title: 'Coincident Primary A', type: 'concept', x: 0, y: 0, radius: 12 },
      { id: 'mm_dup_2', title: 'Coincident Primary B', type: 'concept', x: 0, y: 0, radius: 12 },
      {
        id: 'mm_dup_3',
        title: 'Coincident Citation A',
        type: 'quote',
        x: 0,
        y: 0,
        radius: 10,
        citations: [{ id: 'c_dup', sourceTitle: 'Being and Time (1927)' }]
      },
      {
        id: 'ing_dup_1',
        title: 'Coincident Ingested A',
        isIngested: true,
        sourceFile: 'corpus.md',
        x: 0,
        y: 0,
        radius: 14
      }
    ];

    const runOnce = () => {
      const ctrl = createClusterTransitionController();
      ctrl.startTransition({
        mode: 'clustered',
        dimension: 'originType',
        sourceNodes: coincidentNodes,
        sourceEdges: [],
        clusterGravity: 0.65,
        nodeSpacing: 10
      });
      let snap = ctrl.stepTick(15);
      while (ctrl.isRunning()) {
        snap = ctrl.stepTick(1);
      }
      return snap;
    };

    const runA = runOnce();
    const runB = runOnce();

    assert.strictEqual(runA.tickCount, runB.tickCount);
    assert.strictEqual(runA.positionedNodes.length, runB.positionedNodes.length);
    for (let i = 0; i < runA.positionedNodes.length; i++) {
      assert.strictEqual(runA.positionedNodes[i].x, runB.positionedNodes[i].x);
      assert.strictEqual(runA.positionedNodes[i].y, runB.positionedNodes[i].y);
    }
    assert.strictEqual(runA.clusters.length, runB.clusters.length);
    for (let i = 0; i < runA.clusters.length; i++) {
      assert.strictEqual(runA.clusters[i].centroid.x, runB.clusters[i].centroid.x);
      assert.strictEqual(runA.clusters[i].centroid.y, runB.clusters[i].centroid.y);
    }
  });

  test('Topology shrinkage during Standard exit prunes empty envelopes and reset() clears controller state', () => {
    const controller = createClusterTransitionController();
    controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.6
    });
    controller.stepTick(12);

    // Shrink topology by removing all nodes classified in the 'ingested' bucket while exiting to Standard Layout
    const filteredNodes = baseView.positionedNodes.filter(
      (n) => classifyNodeOriginType(n).key !== 'ingested'
    );
    assert(filteredNodes.length < baseView.positionedNodes.length, 'Expected ingested nodes to be removed');
    const filteredIds = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = baseView.bundledEdges.filter(
      (e) => filteredIds.has(e.source) && filteredIds.has(e.target)
    );

    const exitStart = controller.startTransition({
      mode: 'standard',
      dimension: 'originType',
      sourceNodes: filteredNodes,
      sourceEdges: filteredEdges
    });

    for (const env of exitStart.clusters) {
      assert(env.count > 0, `Expected pruned empty cluster envelope, found count=0 for ${env.id}`);
      assert.notStrictEqual(env.key, 'ingested', 'Removed ingested category must not emit phantom envelope');
    }

    const midExit = controller.stepTick(3);
    for (const env of midExit.clusters) {
      assert(env.count > 0, `Expected non-empty fade-out envelope on tick, found count=0 for ${env.id}`);
    }

    controller.reset();
    const afterReset = controller.getSnapshot();
    assert.strictEqual(controller.isRunning(), false);
    assert.strictEqual(afterReset.positionedNodes.length, 0);
    assert.strictEqual(afterReset.clusters.length, 0);
    assert.strictEqual(afterReset.hullAlpha, 0);
    assert.strictEqual(afterReset.tickCount, 0);
    assertCanonicalUntouched();
  });

  test(`High-scale adaptive budget (N = ${CLUSTER_NODE_BUDGET + 100} > ${CLUSTER_NODE_BUDGET}) settles cleanly with finite geometry`, () => {
    const total = CLUSTER_NODE_BUDGET + 100;
    const largeNodes: PositionedVisualNode[] = Array.from({ length: total }, (_, idx) => {
      const mod = idx % 3;
      const angle = idx * 2.3999632;
      const r = 12 * Math.sqrt(idx + 1);
      if (mod === 0) {
        return {
          id: `ing_scale_${idx}`,
          title: `Ingested ${idx}`,
          isIngested: true,
          sourceFile: 'scale.md',
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * r,
          radius: 8
        };
      }
      if (mod === 1) {
        return {
          id: `mm_cit_${idx}`,
          title: `Citation ${idx}`,
          type: 'quote',
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * r,
          radius: 8
        };
      }
      return {
        id: `mm_pri_${idx}`,
        title: `Primary ${idx}`,
        type: 'concept',
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        radius: 8
      };
    });

    const controller = createClusterTransitionController();
    const t0 = performance.now();
    controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: largeNodes,
      sourceEdges: [],
      clusterGravity: 0.6,
      nodeSpacing: 8
    });

    let snap = controller.getSnapshot();
    let safety = 0;
    while (controller.isRunning() && safety < 100) {
      snap = controller.stepTick(1);
      safety += 1;
    }
    const elapsedMs = performance.now() - t0;

    assert.strictEqual(controller.isRunning(), false, 'High-scale simulation must settle within 100 ticks');
    assert(snap.tickCount <= 60, `Expected adaptive alphaDecay=0.08 to settle <= 60 ticks, got ${snap.tickCount}`);
    assert.strictEqual(snap.clusters.length, 3);
    assert.strictEqual(snap.hullAlpha, 1);
    for (const n of snap.positionedNodes) {
      assert(Number.isFinite(n.x) && Number.isFinite(n.y), `Non-finite coordinate on ${n.id}`);
    }
    console.log(
      `    High-scale N=${total}: settled in ${snap.tickCount} ticks (${elapsedMs.toFixed(1)} ms total, ${(elapsedMs / Math.max(1, snap.tickCount)).toFixed(2)} ms/tick)`
    );
  });

  test('composeTransitionForces attaches exact force sets for clustered vs standard layouts', () => {
    const simNodes: ClusterSimNode[] = [
      {
        id: 'n1',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        canonicalX: 10,
        canonicalY: 20,
        radius: 10,
        clusterKey: 'primary'
      }
    ];
    const centroids = new Map([['primary', { x: 200, y: -150 }]]);

    const clusteredSim = composeTransitionForces({
      mode: 'clustered',
      simNodes,
      targetCentroidByKey: centroids,
      clusterGravity: 0.6,
      nodeSpacing: 10,
      forceMult: 1.0
    });
    assert(Boolean(clusteredSim.force('clusterAttraction')), 'Clustered sim missing clusterAttraction');
    assert(Boolean(clusteredSim.force('canonicalTether')), 'Clustered sim missing canonicalTether');
    assert(Boolean(clusteredSim.force('charge')), 'Clustered sim missing charge');
    assert(Boolean(clusteredSim.force('collide')), 'Clustered sim missing collide');
    assert.strictEqual(clusteredSim.force('canonicalReturn'), undefined);

    const standardSim = composeTransitionForces({
      mode: 'standard',
      simNodes,
      targetCentroidByKey: centroids,
      clusterGravity: 0.6,
      nodeSpacing: 10,
      forceMult: 1.0
    });
    assert(Boolean(standardSim.force('canonicalReturn')), 'Standard sim missing canonicalReturn');
    assert(Boolean(standardSim.force('collide')), 'Standard sim missing collide');
    assert.strictEqual(standardSim.force('clusterAttraction'), undefined);
    assert.strictEqual(standardSim.force('charge'), undefined);
  });

  test('ClusterTransitionController maintains in-place ref state via stateRef and bindStateRef', () => {
    const controller = createClusterTransitionController();
    const initialRefObj = controller.stateRef.current;

    const boundRef: ClusterTransitionStateRef = { current: controller.getSnapshot() };
    const unbind = controller.bindStateRef(boundRef);

    controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.6
    });

    // Zero-allocation in-place mutation preserves stateRef.current object identity
    assert.strictEqual(controller.stateRef.current, initialRefObj);
    assert.strictEqual(boundRef.current, initialRefObj);
    assert.strictEqual(boundRef.current.running, true);
    assert.strictEqual(boundRef.current.mode, 'clustered');

    controller.stepTick(8);
    assert.strictEqual(controller.stateRef.current, initialRefObj);
    assert.strictEqual(boundRef.current.tickCount, 8);
    assert(boundRef.current.hullAlpha > 0);

    unbind();
    controller.reset();
    assert.strictEqual(controller.stateRef.current.positionedNodes.length, 0);
    assertCanonicalUntouched();
  });

  test('ClusterTransitionController drives requestAnimationFrame loop cleanly and guards cancelled frames', () => {
    let nextId = 1;
    const queued = new Map<number, FrameRequestCallback>();
    const cancelledIds: number[] = [];

    const mockDriver: AnimationFrameDriver = {
      requestFrame: (cb) => {
        const id = nextId++;
        queued.set(id, cb);
        return id;
      },
      cancelFrame: (id) => {
        cancelledIds.push(id);
        queued.delete(id);
      }
    };

    const controller = createClusterTransitionController(mockDriver);
    let framesSeen = 0;
    let settledCount = 0;

    controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.65,
      autoLoop: true,
      ticksPerFrame: 2,
      onFrame: () => {
        framesSeen += 1;
      },
      onSettled: (snap) => {
        settledCount += 1;
        assert.strictEqual(snap.running, false);
        assert.strictEqual(snap.hullAlpha, 1);
      }
    });

    assert.strictEqual(controller.isAnimating(), true);
    assert.strictEqual(queued.size, 1);

    // Pump deterministic animation frames until settlement
    let guard = 0;
    while (queued.size > 0 && guard < 120) {
      const [id, cb] = queued.entries().next().value as [number, FrameRequestCallback];
      queued.delete(id);
      cb(guard * 16.67);
      guard += 1;
    }

    assert(framesSeen > 0, 'Expected onFrame callbacks during rAF loop');
    assert.strictEqual(settledCount, 1, 'Expected onSettled to fire exactly once');
    assert.strictEqual(controller.isRunning(), false);
    assert.strictEqual(controller.isAnimating(), false);

    // Verify mid-flight cancellation cancels pending frame ID and ignores stale callback execution
    controller.startTransition({
      mode: 'standard',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      autoLoop: true
    });
    assert.strictEqual(controller.isAnimating(), true);
    const [pendingId, staleCallback] = queued.entries().next().value as [number, FrameRequestCallback];
    controller.cancel();

    assert.strictEqual(controller.isAnimating(), false);
    assert(cancelledIds.includes(pendingId), 'Expected cancel() to call cancelFrame on active rafId');

    const tickBeforeStale = controller.stateRef.current.tickCount;
    staleCallback(999);
    assert.strictEqual(
      controller.stateRef.current.tickCount,
      tickBeforeStale,
      'Stale rAF callback from cancelled generation must not advance simulation'
    );
    assertCanonicalUntouched();
  });

  test('Transitions between standard and clustered layouts strictly preserve live node identity without mutating canonical nodes', () => {
    const controller = createClusterTransitionController();
    const initialStandard = controller.startTransition({
      mode: 'standard',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      instant: true
    });

    const initialById = new Map(initialStandard.positionedNodes.map((n) => [n.id, n]));
    const origById = new Map(baseView.positionedNodes.map((n) => [n.id, n]));

    // Live clones must never be the canonical objects themselves
    for (const [id, liveNode] of initialById) {
      assert.notStrictEqual(liveNode, origById.get(id), `Live node ${id} must be isolated from canonical node`);
    }

    const clusteredSnap = controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.65
    });
    controller.stepTick(10);

    for (const n of clusteredSnap.positionedNodes) {
      assert.strictEqual(
        n,
        initialById.get(n.id),
        `Expected preserved PositionedVisualNode object identity on clustered entry for ${n.id}`
      );
    }

    const returnSnap = controller.startTransition({
      mode: 'standard',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges
    });

    for (const n of returnSnap.positionedNodes) {
      assert.strictEqual(
        n,
        initialById.get(n.id),
        `Expected preserved PositionedVisualNode object identity on standard return for ${n.id}`
      );
    }
    assertCanonicalUntouched();
  });

  test('syncForceParameters and syncClusterMemberships synchronize state in-place while preserving node identity', () => {
    const controller = createClusterTransitionController();
    const startSnap = controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.4,
      nodeSpacing: 8
    });
    const liveRefById = new Map(startSnap.positionedNodes.map((n) => [n.id, n]));
    const forceParamsRef = controller.stateRef.current.forceParams;

    // 1. Update force parameters in-place without reallocating nodes or stateRef.forceParams
    const syncedForces = controller.syncForceParameters({
      clusterGravity: 0.85,
      nodeSpacing: 16,
      forceMult: 1.25
    });
    assert.strictEqual(controller.stateRef.current.forceParams, forceParamsRef);
    assert.strictEqual(syncedForces.forceParams.clusterGravity, 0.85);
    assert.strictEqual(syncedForces.forceParams.nodeSpacing, 16);
    assert.strictEqual(syncedForces.forceParams.forceMult, 1.25);

    // 2. Reclassify one primary node as a citation node and synchronize memberships in-place
    const targetPrimary = baseView.positionedNodes.find(
      (n) => classifyNodeOriginType(n).key === 'primary'
    );
    assert(targetPrimary, 'Expected at least one primary node in canonical topology');

    const updatedSourceNodes = baseView.positionedNodes.map((n) =>
      n.id === targetPrimary.id
        ? {
            ...n,
            citations: [{ id: 'cit_live_sync', sourceTitle: 'Religion and Nothingness (1982)' }]
          }
        : n
    );

    const syncedMembers = controller.syncClusterMemberships(
      updatedSourceNodes,
      baseView.bundledEdges
    );

    assert.strictEqual(
      syncedMembers.nodeClusterMap.get(targetPrimary.id),
      'meta_cluster_originType_citation',
      'Updated node must move into citation cluster membership immediately'
    );
    for (const n of syncedMembers.positionedNodes) {
      assert.strictEqual(
        n,
        liveRefById.get(n.id),
        `Expected syncClusterMemberships to preserve object identity for ${n.id}`
      );
    }
    assertCanonicalUntouched();
  });

  test(`ClusterTransitionController enforces the ${DEFAULT_TRANSITION_DURATION_MS}ms animation budget on both cluster entry and standard return`, () => {
    assert.strictEqual(DEFAULT_TRANSITION_DURATION_MS, 200);

    const create60FpsPump = () => {
      let nextId = 1;
      const queued = new Map<number, FrameRequestCallback>();
      const driver: AnimationFrameDriver = {
        requestFrame: (cb) => {
          const id = nextId++;
          queued.set(id, cb);
          return id;
        },
        cancelFrame: (id) => {
          queued.delete(id);
        }
      };
      const pumpUntilSettled = (startTs = 1000) => {
        let frames = 0;
        let lastTs = startTs;
        while (queued.size > 0 && frames < 60) {
          const [id, cb] = queued.entries().next().value as [number, FrameRequestCallback];
          queued.delete(id);
          lastTs = startTs + frames * 16.67;
          cb(lastTs);
          frames += 1;
        }
        return { frames, durationMs: lastTs - startTs };
      };
      return { driver, pumpUntilSettled };
    };

    const { driver, pumpUntilSettled } = create60FpsPump();
    const controller = createClusterTransitionController(driver);

    // 1. Cluster entry within 200ms budget
    let settledEntry = false;
    controller.startTransition({
      mode: 'clustered',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      clusterGravity: 0.65,
      autoLoop: true,
      onSettled: () => {
        settledEntry = true;
      }
    });

    const entryRun = pumpUntilSettled(1000);
    assert.strictEqual(settledEntry, true);
    assert.strictEqual(controller.isRunning(), false);
    assert.strictEqual(controller.stateRef.current.durationBudgetMs, 200);
    assert(
      entryRun.frames <= 14,
      `Expected <= 14 60fps frames for 200ms budget, took ${entryRun.frames} frames (${entryRun.durationMs.toFixed(1)} ms)`
    );
    assert.strictEqual(controller.stateRef.current.hullAlpha, 1);

    // 2. Standard return within 200ms budget with exact zero-drift canonical coordinates
    let settledExit = false;
    controller.startTransition({
      mode: 'standard',
      dimension: 'originType',
      sourceNodes: baseView.positionedNodes,
      sourceEdges: baseView.bundledEdges,
      autoLoop: true,
      onSettled: () => {
        settledExit = true;
      }
    });

    const exitRun = pumpUntilSettled(2000);
    assert.strictEqual(settledExit, true);
    assert.strictEqual(controller.isRunning(), false);
    assert(
      exitRun.frames <= 14,
      `Expected <= 14 60fps frames on standard return for 200ms budget, took ${exitRun.frames} frames (${exitRun.durationMs.toFixed(1)} ms)`
    );
    assert.strictEqual(controller.stateRef.current.hullAlpha, 0);
    for (const n of controller.stateRef.current.positionedNodes) {
      const canon = canonicalCoordsSnapshot.get(n.id)!;
      assert.strictEqual(n.x, canon.x);
      assert.strictEqual(n.y, canon.y);
    }
    assertCanonicalUntouched();
  });

  console.log(`\nALL ${passed} EPISTEMIC CLUSTER ENGINE TESTS PASSED.`);
}

runEpistemicClusterTests();
