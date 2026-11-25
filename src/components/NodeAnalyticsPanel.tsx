import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3, Info } from 'lucide-react';
import type { EpistemicTopologyNode } from '../types';
import type { GraphEdge, SourceDocument } from '../types/graph';
import {
  evaluateNodeMetric,
  getMetricAdapters,
  type BundledEdgeLike,
  type BuiltInMetricId,
  type CitationProvenanceSeries,
  type CitationRelationTrendSeries,
  type EpistemicWeightSeries,
  type GraphAnalyticsContext
} from '../utils/nodeMetrics';

export interface NodeAnalyticsPanelProps {
  node: EpistemicTopologyNode | null;
  allNodesMap?: Map<string, EpistemicTopologyNode>;
  edges?: ReadonlyArray<GraphEdge>;
  bundledEdges?: ReadonlyArray<BundledEdgeLike>;
  ingestedDocuments?: ReadonlyArray<SourceDocument>;
  initialMetricId?: BuiltInMetricId | string;
}

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  title: string;
  primaryValue: string;
  subtitle?: string;
  sources?: string[];
}

const EMPTY_NODES_MAP = new Map<string, EpistemicTopologyNode>();
const EMPTY_EDGES: ReadonlyArray<GraphEdge> = [];
const EMPTY_DOCS: ReadonlyArray<SourceDocument> = [];

const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

function getTransitionDuration(): number {
  if (typeof window === 'undefined' || !window.matchMedia) return 220;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
}

function resolveNodeAccentColor(node: EpistemicTopologyNode | null): string {
  if (!node) return '#22d3ee';
  if (node.color && /^#[0-9a-fA-F]{3,8}$/.test(node.color)) return node.color;
  if (node.nodeKind === 'document-hub') return '#34d399';
  if (node.nodeKind === 'unresolved-reference') return '#fbbf24';
  if (node.nodeKind === 'section' || node.nodeKind === 'concept') return '#818cf8';
  if (node.type === 'paradox') return '#f43f5e';
  return '#22d3ee';
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

export const NodeAnalyticsPanel: React.FC<NodeAnalyticsPanelProps> = ({
  node,
  allNodesMap,
  edges,
  bundledEdges,
  ingestedDocuments,
  initialMetricId = 'citation_provenance'
}) => {
  const adapters = useMemo(() => getMetricAdapters(), []);
  const [activeMetricId, setActiveMetricId] = useState<string>(initialMetricId);
  const [trendModeOverride, setTrendModeOverride] = useState<'years' | 'relations' | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(340);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    title: '',
    primaryValue: ''
  });

  const chartWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const accentColor = useMemo(() => resolveNodeAccentColor(node), [node]);

  // Reset only the trend sub-mode override when focusing a different node; preserve activeMetricId
  useEffect(() => {
    setTrendModeOverride(null);
    setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, [node?.id]);

  // Observe responsive container width inside the inspector drawer
  useEffect(() => {
    const el = chartWrapRef.current;
    if (!el) return;

    const updateWidth = (nextWidth: number) => {
      const clamped = Math.max(240, Math.floor(nextWidth));
      setContainerWidth((prev) => (Math.abs(prev - clamped) > 2 ? clamped : prev));
    };

    updateWidth(el.clientWidth || 340);

    if (typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => updateWidth(rect.width));
    });

    observer.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  // Build read-only graph context snapshot (never mutates upstream stores)
  const graphContext = useMemo<GraphAnalyticsContext>(
    () => ({
      allNodesMap: allNodesMap ?? EMPTY_NODES_MAP,
      edges: edges ?? EMPTY_EDGES,
      documents: ingestedDocuments ?? EMPTY_DOCS,
      bundledEdges
    }),
    [allNodesMap, edges, ingestedDocuments, bundledEdges]
  );

  // Extract & sanitize active metric for the focused node
  const evaluation = useMemo(
    () => evaluateNodeMetric<unknown>(activeMetricId, node, graphContext),
    [activeMetricId, node, graphContext]
  );

  const activeAdapter = evaluation.adapter ?? adapters[0] ?? null;

  // Determine effective trend sub-mode (Publication Years vs Relational Degree)
  const effectiveTrendMode = useMemo<'years' | 'relations'>(() => {
    if (activeAdapter?.chartKind !== 'trend_area_line' || !evaluation.data) {
      return 'years';
    }
    const series = evaluation.data as CitationRelationTrendSeries;
    if (trendModeOverride === 'years' && series.citationYears.length > 0) return 'years';
    if (trendModeOverride === 'relations' && series.relationDegrees.length > 0) return 'relations';
    return series.defaultMode;
  }, [activeAdapter?.chartKind, evaluation.data, trendModeOverride]);

  // Isolated D3.js rendering effect with full transition & selection cleanup
  useEffect(() => {
    const svgEl = svgRef.current;
    const wrapEl = chartWrapRef.current;
    if (!svgEl || !wrapEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').interrupt();
    svg.selectAll('*').remove();

    if (!node || !activeAdapter || evaluation.isEmpty || !evaluation.data) {
      return;
    }

    const width = Math.max(240, containerWidth);
    const duration = getTransitionDuration();

    const positionTooltip = (
      event: MouseEvent,
      payload: Omit<TooltipState, 'visible' | 'x' | 'y'>
    ) => {
      const rect = wrapEl.getBoundingClientRect();
      const rawX = event.clientX - rect.left;
      const rawY = event.clientY - rect.top;
      const clampedX = Math.min(Math.max(12, rawX + 12), Math.max(12, width - 196));
      const clampedY = Math.max(8, rawY - 12);
      setTooltip({
        visible: true,
        x: clampedX,
        y: clampedY,
        ...payload
      });
    };

    const hideTooltip = () => {
      setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };

    // ----------------------------------------------------------------------
    // CHART 1: Citation & Provenance Breakdown (D3 Donut + Horizontal Bar)
    // ----------------------------------------------------------------------
    if (activeAdapter.chartKind === 'bar_donut') {
      const series = evaluation.data as CitationProvenanceSeries;
      const height = 166;
      svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

      const compact = width < 310;
      const donutRadius = compact ? 42 : 48;
      const innerRadius = compact ? 25 : 29;
      const donutCx = donutRadius + 14;
      const donutCy = height / 2;

      const pieGen = d3
        .pie<CitationProvenanceSeries['items'][number]>()
        .value((d) => d.value)
        .sort(null)
        .padAngle(0.035);

      const arcGen = d3
        .arc<d3.PieArcDatum<CitationProvenanceSeries['items'][number]>>()
        .innerRadius(innerRadius)
        .outerRadius(donutRadius)
        .cornerRadius(3);

      const hoverArcGen = d3
        .arc<d3.PieArcDatum<CitationProvenanceSeries['items'][number]>>()
        .innerRadius(innerRadius)
        .outerRadius(donutRadius + 3)
        .cornerRadius(3);

      const donutGroup = svg.append('g').attr('transform', `translate(${donutCx},${donutCy})`);

      // Subtle track ring
      donutGroup
        .append('circle')
        .attr('r', (innerRadius + donutRadius) / 2)
        .attr('fill', 'none')
        .attr('stroke', '#1e293b')
        .attr('stroke-width', donutRadius - innerRadius);

      const nonZeroItems = series.items.filter((d) => d.value > 0);
      const arcs = donutGroup
        .selectAll('path.slice')
        .data(pieGen(nonZeroItems), (d) => (d as d3.PieArcDatum<CitationProvenanceSeries['items'][number]>).data.key)
        .join('path')
        .attr('class', 'slice')
        .attr('fill', (d) => d.data.color)
        .attr('fill-opacity', 0.88)
        .attr('stroke', '#0B0E14')
        .attr('stroke-width', 1.5)
        .style('cursor', 'pointer')
        .on('mousemove', function (event: MouseEvent, d) {
          d3.select(this).attr('fill-opacity', 1).attr('d', hoverArcGen(d) || '');
          const share = series.total > 0 ? Math.round((d.data.value / series.total) * 100) : 0;
          positionTooltip(event, {
            title: d.data.label,
            primaryValue: `${d.data.value} (${share}%)`,
            subtitle: `${d.data.sources.length} source record${d.data.sources.length === 1 ? '' : 's'}`,
            sources: d.data.sources.slice(0, 4)
          });
        })
        .on('mouseleave', function (_event: MouseEvent, d) {
          d3.select(this).attr('fill-opacity', 0.88).attr('d', arcGen(d) || '');
          hideTooltip();
        });

      if (duration > 0) {
        arcs
          .transition()
          .duration(duration)
          .attrTween('d', (d) => {
            const interp = d3.interpolate({ startAngle: d.startAngle, endAngle: d.startAngle }, d);
            return (t) => arcGen(interp(t)) || '';
          });
      } else {
        arcs.attr('d', arcGen);
      }

      // Centered total readout
      donutGroup
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('dy', '-0.1em')
        .attr('fill', '#f8fafc')
        .attr('font-family', MONO_FONT)
        .attr('font-size', compact ? '15px' : '17px')
        .attr('font-weight', '600')
        .text(String(series.total));

      donutGroup
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('dy', '1.15em')
        .attr('fill', '#94a3b8')
        .attr('font-family', MONO_FONT)
        .attr('font-size', '9px')
        .attr('letter-spacing', '0.06em')
        .text('TOTAL');

      // Right-hand Horizontal Breakdown Bars
      const barLeft = donutCx + donutRadius + 20;
      const barRight = 32;
      const barAvailWidth = Math.max(70, width - barLeft - barRight);
      const maxVal = Math.max(1, d3.max(series.items, (d) => d.value) ?? 1);

      const xScale = d3.scaleLinear().domain([0, maxVal]).range([0, barAvailWidth]);
      const yScale = d3
        .scaleBand<string>()
        .domain(series.items.map((d) => d.key))
        .range([20, height - 16])
        .padding(0.36);

      const barGroup = svg.append('g').attr('transform', `translate(${barLeft},0)`);
      const barHeight = Math.min(12, Math.max(8, yScale.bandwidth() * 0.48));

      const rows = barGroup
        .selectAll('g.prov-row')
        .data(series.items, (d) => (d as CitationProvenanceSeries['items'][number]).key)
        .join('g')
        .attr('class', 'prov-row')
        .attr('transform', (d) => `translate(0,${yScale(d.key) ?? 0})`)
        .style('cursor', 'pointer')
        .on('mousemove', (event: MouseEvent, d) => {
          const share = series.total > 0 ? Math.round((d.value / series.total) * 100) : 0;
          positionTooltip(event, {
            title: d.label,
            primaryValue: `${d.value} (${share}%)`,
            subtitle: d.value === 0 ? 'No linked records' : 'Attributed sources',
            sources: d.sources.slice(0, 4)
          });
        })
        .on('mouseleave', hideTooltip);

      // Category label above track
      rows
        .append('text')
        .attr('x', 0)
        .attr('y', -4)
        .attr('fill', '#cbd5e1')
        .attr('font-family', MONO_FONT)
        .attr('font-size', '10px')
        .text((d) => (compact ? d.shortLabel : d.label));

      // Background track
      rows
        .append('rect')
        .attr('x', 0)
        .attr('y', 2)
        .attr('width', barAvailWidth)
        .attr('height', barHeight)
        .attr('rx', 3)
        .attr('fill', '#1e293b')
        .attr('fill-opacity', 0.75);

      // Filled value bar
      const rects = rows
        .append('rect')
        .attr('x', 0)
        .attr('y', 2)
        .attr('width', 0)
        .attr('height', barHeight)
        .attr('rx', 3)
        .attr('fill', (d) => d.color)
        .attr('fill-opacity', 0.9);

      if (duration > 0) {
        rects.transition().duration(duration).attr('width', (d) => (d.value > 0 ? Math.max(4, xScale(d.value)) : 0));
      } else {
        rects.attr('width', (d) => (d.value > 0 ? Math.max(4, xScale(d.value)) : 0));
      }

      // Right-aligned tabular count
      rows
        .append('text')
        .attr('x', barAvailWidth + 8)
        .attr('y', barHeight)
        .attr('fill', (d) => (d.value > 0 ? '#f1f5f9' : '#64748b'))
        .attr('font-family', MONO_FONT)
        .attr('font-size', '11px')
        .attr('font-weight', '600')
        .text((d) => String(d.value));
    }

    // ----------------------------------------------------------------------
    // CHART 2: Epistemic Weight Profile (D3 Horizontal Comparative Bars)
    // ----------------------------------------------------------------------
    else if (activeAdapter.chartKind === 'comparative_bar') {
      const series = evaluation.data as EpistemicWeightSeries;
      const height = 186;
      svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

      const margin = { top: 18, right: 20, bottom: 28, left: 16 };
      const innerW = Math.max(120, width - margin.left - margin.right);
      const innerH = height - margin.top - margin.bottom;

      const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

      const xScale = d3.scaleLinear().domain([0, 1]).range([0, innerW]);
      const yScale = d3
        .scaleBand<string>()
        .domain(series.items.map((d) => d.key))
        .range([0, innerH])
        .padding(0.28);

      // Subtle vertical gridlines at 0.00, 0.25, 0.50, 0.75, 1.00
      const ticks = [0, 0.25, 0.5, 0.75, 1];
      g.append('g')
        .selectAll('line.grid')
        .data(ticks)
        .join('line')
        .attr('class', 'grid')
        .attr('x1', (t) => xScale(t))
        .attr('x2', (t) => xScale(t))
        .attr('y1', 0)
        .attr('y2', innerH)
        .attr('stroke', '#1e293b')
        .attr('stroke-dasharray', (t) => (t === 0 || t === 1 ? 'none' : '2,2'));

      // Bottom axis
      const xAxis = d3
        .axisBottom(xScale)
        .tickValues(ticks)
        .tickFormat((v) => Number(v).toFixed(2))
        .tickSize(4);

      const xAxisG = g
        .append('g')
        .attr('transform', `translate(0,${innerH})`)
        .call(xAxis);

      xAxisG.select('.domain').attr('stroke', '#334155');
      xAxisG.selectAll('.tick line').attr('stroke', '#334155');
      xAxisG
        .selectAll('.tick text')
        .attr('fill', '#94a3b8')
        .attr('font-family', MONO_FONT)
        .attr('font-size', '9.5px');

      const barH = 11;

      const rows = g
        .selectAll('g.weight-row')
        .data(series.items, (d) => (d as EpistemicWeightSeries['items'][number]).key)
        .join('g')
        .attr('class', 'weight-row')
        .attr('transform', (d) => `translate(0,${(yScale(d.key) ?? 0) + 12})`)
        .style('cursor', 'pointer')
        .on('mousemove', (event: MouseEvent, d) => {
          const delta = d.value - d.corpusMean;
          const deltaStr =
            d.unscored || d.corpusScoredCount === 0
              ? 'Unscored comparison'
              : `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} vs corpus mean (${d.corpusMean.toFixed(2)})`;
          positionTooltip(event, {
            title: d.label,
            primaryValue: d.unscored ? '0.00 (unscored)' : d.value.toFixed(2),
            subtitle: deltaStr,
            sources: [
              d.detail,
              `Corpus scored: ${d.corpusScoredCount}/${series.corpusSize} nodes`
            ]
          });
        })
        .on('mouseleave', hideTooltip);

      // Metric title left
      rows
        .append('text')
        .attr('x', 0)
        .attr('y', -4)
        .attr('fill', '#cbd5e1')
        .attr('font-family', MONO_FONT)
        .attr('font-size', '10px')
        .text((d) => d.label);

      // Value & unscored indicator right
      rows
        .append('text')
        .attr('x', innerW)
        .attr('y', -4)
        .attr('text-anchor', 'end')
        .attr('fill', (d) => (d.unscored ? '#64748b' : '#f1f5f9'))
        .attr('font-family', MONO_FONT)
        .attr('font-size', '10px')
        .text((d) =>
          d.unscored
            ? '0.00 · unscored'
            : d.origin === 'derived'
            ? `${d.value.toFixed(2)} · derived`
            : d.value.toFixed(2)
        );

      // Background track
      rows
        .append('rect')
        .attr('x', 0)
        .attr('y', 1)
        .attr('width', innerW)
        .attr('height', barH)
        .attr('rx', 3)
        .attr('fill', '#0f172a')
        .attr('stroke', '#1e293b')
        .attr('stroke-width', 1);

      // Focused node bar
      const bars = rows
        .append('rect')
        .attr('x', 0)
        .attr('y', 1)
        .attr('width', 0)
        .attr('height', barH)
        .attr('rx', 3)
        .attr('fill', (d) => d.color)
        .attr('fill-opacity', (d) => (d.unscored ? 0.2 : 0.88));

      if (duration > 0) {
        bars.transition().duration(duration).attr('width', (d) => xScale(d.value));
      } else {
        bars.attr('width', (d) => xScale(d.value));
      }

      // Corpus mean reference marker (amber vertical bar + diamond)
      rows.each(function (d) {
        if (d.corpusScoredCount <= 0) return;
        const rowG = d3.select(this);
        const mx = xScale(d.corpusMean);

        rowG
          .append('line')
          .attr('x1', mx)
          .attr('x2', mx)
          .attr('y1', -1)
          .attr('y2', barH + 3)
          .attr('stroke', '#f59e0b')
          .attr('stroke-width', 1.75);

        rowG
          .append('path')
          .attr('d', d3.symbol().type(d3.symbolDiamond).size(24))
          .attr('transform', `translate(${mx},${barH / 2 + 1})`)
          .attr('fill', '#f59e0b')
          .attr('stroke', '#0B0E14')
          .attr('stroke-width', 1);
      });
    }

    // ----------------------------------------------------------------------
    // CHART 3: Citation & Relation Trend (D3 Area/Line OR In/Out Degree Bars)
    // ----------------------------------------------------------------------
    else if (activeAdapter.chartKind === 'trend_area_line') {
      const series = evaluation.data as CitationRelationTrendSeries;

      if (effectiveTrendMode === 'years' && series.citationYears.length > 0) {
        const height = 184;
        svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

        const margin = { top: 16, right: 16, bottom: 28, left: 32 };
        const innerW = Math.max(120, width - margin.left - margin.right);
        const innerH = height - margin.top - margin.bottom;

        const pts = series.citationYears;
        const minYear = pts[0].year;
        const maxYear = pts[pts.length - 1].year;
        const domainMin = minYear === maxYear ? minYear - 5 : minYear;
        const domainMax = minYear === maxYear ? maxYear + 5 : maxYear;

        const maxCount = Math.max(1, d3.max(pts, (d) => d.count) ?? 1);

        const xScale = d3.scaleLinear().domain([domainMin, domainMax]).range([0, innerW]);
        const yScale = d3.scaleLinear().domain([0, maxCount]).nice(4).range([innerH, 0]);

        const defs = svg.append('defs');
        const gradId = `cit-area-grad-${node.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const grad = defs
          .append('linearGradient')
          .attr('id', gradId)
          .attr('x1', '0%')
          .attr('y1', '0%')
          .attr('x2', '0%')
          .attr('y2', '100%');
        grad.append('stop').attr('offset', '0%').attr('stop-color', accentColor).attr('stop-opacity', 0.38);
        grad.append('stop').attr('offset', '100%').attr('stop-color', accentColor).attr('stop-opacity', 0.02);

        const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

        // Horizontal gridlines
        const yTicks = yScale.ticks(Math.min(4, maxCount + 1)).filter((v) => Number.isInteger(v));
        g.append('g')
          .selectAll('line.hgrid')
          .data(yTicks)
          .join('line')
          .attr('x1', 0)
          .attr('x2', innerW)
          .attr('y1', (d) => yScale(d))
          .attr('y2', (d) => yScale(d))
          .attr('stroke', '#1e293b')
          .attr('stroke-dasharray', '2,2');

        // Axes
        const xAxis = d3
          .axisBottom(xScale)
          .ticks(Math.min(5, Math.max(2, pts.length)))
          .tickFormat((v) => String(Math.round(Number(v))))
          .tickSize(4);

        const yAxis = d3
          .axisLeft(yScale)
          .tickValues(yTicks)
          .tickFormat((v) => String(Math.round(Number(v))))
          .tickSize(0);

        const xAxisG = g.append('g').attr('transform', `translate(0,${innerH})`).call(xAxis);
        xAxisG.select('.domain').attr('stroke', '#334155');
        xAxisG.selectAll('.tick line').attr('stroke', '#334155');
        xAxisG.selectAll('.tick text').attr('fill', '#94a3b8').attr('font-family', MONO_FONT).attr('font-size', '9.5px');

        const yAxisG = g.append('g').call(yAxis);
        yAxisG.select('.domain').remove();
        yAxisG.selectAll('.tick text').attr('fill', '#94a3b8').attr('font-family', MONO_FONT).attr('font-size', '9.5px').attr('dx', '-4');

        // Area + Line when >= 2 points; vertical stem + highlight when single year
        if (pts.length >= 2) {
          const areaGen = d3
            .area<CitationRelationTrendSeries['citationYears'][number]>()
            .x((d) => xScale(d.year))
            .y0(innerH)
            .y1((d) => yScale(d.count))
            .curve(d3.curveMonotoneX);

          const lineGen = d3
            .line<CitationRelationTrendSeries['citationYears'][number]>()
            .x((d) => xScale(d.year))
            .y((d) => yScale(d.count))
            .curve(d3.curveMonotoneX);

          const areaPath = g
            .append('path')
            .datum(pts)
            .attr('fill', `url(#${gradId})`)
            .attr('d', areaGen)
            .attr('opacity', 0);

          const linePath = g
            .append('path')
            .datum(pts)
            .attr('fill', 'none')
            .attr('stroke', accentColor)
            .attr('stroke-width', 2)
            .attr('d', lineGen);

          if (duration > 0) {
            areaPath.transition().duration(duration).attr('opacity', 1);
            const totalLen = linePath.node()?.getTotalLength() ?? 0;
            if (totalLen > 0) {
              linePath
                .attr('stroke-dasharray', `${totalLen} ${totalLen}`)
                .attr('stroke-dashoffset', totalLen)
                .transition()
                .duration(duration)
                .attr('stroke-dashoffset', 0);
            }
          } else {
            areaPath.attr('opacity', 1);
          }
        } else {
          // Single dated citation year: render crisp stem to baseline
          const p = pts[0];
          g.append('line')
            .attr('x1', xScale(p.year))
            .attr('x2', xScale(p.year))
            .attr('y1', innerH)
            .attr('y2', yScale(p.count))
            .attr('stroke', accentColor)
            .attr('stroke-width', 2)
            .attr('stroke-opacity', 0.65);
        }

        // Interactive data points
        const dots = g
          .selectAll('circle.yr-dot')
          .data(pts, (d) => String((d as CitationRelationTrendSeries['citationYears'][number]).year))
          .join('circle')
          .attr('class', 'yr-dot')
          .attr('cx', (d) => xScale(d.year))
          .attr('cy', (d) => yScale(d.count))
          .attr('r', 0)
          .attr('fill', '#0B0E14')
          .attr('stroke', accentColor)
          .attr('stroke-width', 2)
          .style('cursor', 'pointer')
          .on('mousemove', function (event: MouseEvent, d) {
            d3.select(this).attr('r', 5.5).attr('fill', accentColor);
            positionTooltip(event, {
              title: `Year ${d.year}`,
              primaryValue: `${d.count} citation${d.count === 1 ? '' : 's'}`,
              subtitle: `Cumulative: ${d.cumulative}`,
              sources: d.sources.slice(0, 4)
            });
          })
          .on('mouseleave', function () {
            d3.select(this).attr('r', 3.75).attr('fill', '#0B0E14');
            hideTooltip();
          });

        if (duration > 0) {
          dots.transition().duration(duration).attr('r', 3.75);
        } else {
          dots.attr('r', 3.75);
        }
      } else if (series.relationDegrees.length > 0) {
        // Relational Degree Breakdown: In-Edges vs Out-Edges grouped by relationType
        const visibleRows = series.relationDegrees.slice(0, 6);
        const rowHeight = 32;
        const margin = { top: 12, right: 26, bottom: 26, left: 86 };
        const height = Math.max(146, margin.top + margin.bottom + visibleRows.length * rowHeight);
        svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

        const innerW = Math.max(100, width - margin.left - margin.right);
        const innerH = height - margin.top - margin.bottom;

        const maxDeg = Math.max(
          1,
          d3.max(visibleRows, (d) => Math.max(d.inCount, d.outCount)) ?? 1
        );

        const xScale = d3.scaleLinear().domain([0, maxDeg]).nice(4).range([0, innerW]);
        const yScale = d3
          .scaleBand<string>()
          .domain(visibleRows.map((d) => d.relationType))
          .range([0, innerH])
          .padding(0.24);

        const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

        const xTicks = xScale.ticks(Math.min(4, maxDeg + 1)).filter((v) => Number.isInteger(v));
        g.append('g')
          .selectAll('line.vgrid')
          .data(xTicks)
          .join('line')
          .attr('x1', (t) => xScale(t))
          .attr('x2', (t) => xScale(t))
          .attr('y1', 0)
          .attr('y2', innerH)
          .attr('stroke', '#1e293b')
          .attr('stroke-dasharray', '2,2');

        const xAxisG = g
          .append('g')
          .attr('transform', `translate(0,${innerH})`)
          .call(
            d3
              .axisBottom(xScale)
              .tickValues(xTicks)
              .tickFormat((v) => String(Math.round(Number(v))))
              .tickSize(4)
          );
        xAxisG.select('.domain').attr('stroke', '#334155');
        xAxisG.selectAll('.tick line').attr('stroke', '#334155');
        xAxisG.selectAll('.tick text').attr('fill', '#94a3b8').attr('font-family', MONO_FONT).attr('font-size', '9.5px');

        const subBarH = Math.max(6, Math.min(9, yScale.bandwidth() / 2 - 2));

        const groups = g
          .selectAll('g.rel-row')
          .data(visibleRows, (d) => (d as CitationRelationTrendSeries['relationDegrees'][number]).relationType)
          .join('g')
          .attr('class', 'rel-row')
          .attr('transform', (d) => `translate(0,${yScale(d.relationType) ?? 0})`)
          .style('cursor', 'pointer')
          .on('mousemove', (event: MouseEvent, d) => {
            const sourceLines: string[] = [];
            if (d.inSources.length > 0) {
              sourceLines.push(`In: ${d.inSources.slice(0, 2).join(', ')}${d.inSources.length > 2 ? ` +${d.inSources.length - 2}` : ''}`);
            }
            if (d.outTargets.length > 0) {
              sourceLines.push(`Out: ${d.outTargets.slice(0, 2).join(', ')}${d.outTargets.length > 2 ? ` +${d.outTargets.length - 2}` : ''}`);
            }
            positionTooltip(event, {
              title: d.label,
              primaryValue: `${d.inCount} in · ${d.outCount} out`,
              subtitle: `Total degree: ${d.total}`,
              sources: sourceLines
            });
          })
          .on('mouseleave', hideTooltip);

        // Relation type label on left
        groups
          .append('text')
          .attr('x', -8)
          .attr('y', yScale.bandwidth() / 2 + 3)
          .attr('text-anchor', 'end')
          .attr('fill', '#cbd5e1')
          .attr('font-family', MONO_FONT)
          .attr('font-size', '9.5px')
          .text((d) => truncateText(d.label, 11));

        // Incoming bar (emerald)
        const inBars = groups
          .append('rect')
          .attr('x', 0)
          .attr('y', 1)
          .attr('width', 0)
          .attr('height', subBarH)
          .attr('rx', 2)
          .attr('fill', '#34d399')
          .attr('fill-opacity', 0.9);

        // Outgoing bar (cyan)
        const outBars = groups
          .append('rect')
          .attr('x', 0)
          .attr('y', subBarH + 3)
          .attr('width', 0)
          .attr('height', subBarH)
          .attr('rx', 2)
          .attr('fill', '#22d3ee')
          .attr('fill-opacity', 0.9);

        if (duration > 0) {
          inBars.transition().duration(duration).attr('width', (d) => (d.inCount > 0 ? Math.max(3, xScale(d.inCount)) : 0));
          outBars.transition().duration(duration).attr('width', (d) => (d.outCount > 0 ? Math.max(3, xScale(d.outCount)) : 0));
        } else {
          inBars.attr('width', (d) => (d.inCount > 0 ? Math.max(3, xScale(d.inCount)) : 0));
          outBars.attr('width', (d) => (d.outCount > 0 ? Math.max(3, xScale(d.outCount)) : 0));
        }

        // Total count annotation on right
        groups
          .append('text')
          .attr('x', innerW + 6)
          .attr('y', yScale.bandwidth() / 2 + 3)
          .attr('fill', '#94a3b8')
          .attr('font-family', MONO_FONT)
          .attr('font-size', '9.5px')
          .text((d) => String(d.total));
      }
    }

    return () => {
      svg.selectAll('*').interrupt();
      svg.selectAll('*').remove();
      setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };
  }, [
    node,
    activeAdapter,
    evaluation.isEmpty,
    evaluation.data,
    containerWidth,
    effectiveTrendMode,
    accentColor
  ]);

  const trendData =
    activeAdapter?.chartKind === 'trend_area_line' && evaluation.data
      ? (evaluation.data as CitationRelationTrendSeries)
      : null;

  const weightData =
    activeAdapter?.chartKind === 'comparative_bar' && evaluation.data
      ? (evaluation.data as EpistemicWeightSeries)
      : null;

  return (
    <section
      className="space-y-2.5"
      aria-label="Node Quantitative Analytics"
      data-testid="node-analytics-panel"
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800/60 pb-1.5">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <BarChart3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          Quantitative Analytics
        </span>
        <span className="text-[10px] text-slate-500 font-mono tabular-nums truncate">
          {activeAdapter?.shortLabel ?? 'D3'}
        </span>
      </div>

      {/* Pluggable Metric Adapter Switcher */}
      <div
        role="tablist"
        aria-label="Epistemic metric views"
        className="grid grid-cols-3 gap-1 bg-slate-900/80 p-1 rounded-lg border border-slate-800/80"
      >
        {adapters.map((adapter) => {
          const isActive = adapter.id === activeAdapter?.id;
          return (
            <button
              key={adapter.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveMetricId(adapter.id)}
              className={`px-2 py-1 rounded-md font-mono text-[10px] tracking-wide whitespace-nowrap transition cursor-pointer focus:outline-none focus:ring-1 focus:ring-cyan-500/60 ${
                isActive
                  ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-700/60'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-slate-800/60'
              }`}
              title={adapter.label}
            >
              {adapter.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Chart Surface */}
      <div
        ref={chartWrapRef}
        className="relative w-full rounded-lg bg-[#0B0E14]/90 border border-slate-800/80 p-3 overflow-hidden"
      >
        {/* Contextual Sub-header & Legends */}
        {node && !evaluation.isEmpty && (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[10px] font-mono text-slate-400">
            <span className="text-slate-300 truncate">{activeAdapter?.label}</span>

            {weightData && (
              <div className="flex items-center gap-2.5 text-[10px] text-slate-400 whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-2 h-2 rounded-xs bg-cyan-400" />
                  Node
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-2 h-2 rotate-45 bg-amber-400" />
                  Corpus Mean
                </span>
              </div>
            )}

            {trendData && (
              <div className="flex items-center gap-1">
                {trendData.citationYears.length > 0 && trendData.relationDegrees.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setTrendModeOverride('years')}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono whitespace-nowrap transition cursor-pointer ${
                        effectiveTrendMode === 'years'
                          ? 'bg-slate-800 text-cyan-300 border border-cyan-800/70'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      Years ({trendData.totalDatedCitations})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrendModeOverride('relations')}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono whitespace-nowrap transition cursor-pointer ${
                        effectiveTrendMode === 'relations'
                          ? 'bg-slate-800 text-cyan-300 border border-cyan-800/70'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      Edges ({trendData.totalInEdges + trendData.totalOutEdges})
                    </button>
                  </>
                ) : (
                  <span className="text-slate-500 tabular-nums">
                    {effectiveTrendMode === 'years'
                      ? `${trendData.totalDatedCitations} dated`
                      : `${trendData.totalInEdges} in · ${trendData.totalOutEdges} out`}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Empty State 1: No focused node */}
        {!node ? (
          <div className="py-8 px-3 text-center space-y-1.5">
            <Info className="w-4 h-4 text-slate-500 mx-auto" />
            <p className="text-xs font-mono text-slate-400">
              Select an epistemic node to inspect metrics.
            </p>
          </div>
        ) : evaluation.isEmpty ? (
          /* Empty State 2: Node has zero quantitative data for active metric */
          <div className="py-7 px-3 text-center space-y-1.5" data-testid="analytics-empty-state">
            <Info className="w-4 h-4 text-slate-500 mx-auto" />
            <p className="text-xs font-mono text-slate-300">
              No quantitative data recorded for this node.
            </p>
            <p className="text-[11px] text-slate-500">
              {activeAdapter?.id === 'citation_provenance'
                ? 'Attach primary citations or ingest source documents to populate provenance metrics.'
                : 'No dated citations or relational edges are linked to this coordinate yet.'}
            </p>
          </div>
        ) : (
          <>
            {/* Isolated D3 SVG Mount */}
            <svg
              ref={svgRef}
              role="img"
              aria-label={`${activeAdapter?.label ?? 'Node analytics'} chart for ${node.title}`}
              className="block w-full overflow-visible select-none"
            />

            {/* Footer Legend for Relational Degree or Unscored Weights */}
            {trendData && effectiveTrendMode === 'relations' && (
              <div className="mt-1.5 pt-1.5 border-t border-slate-800/70 flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-2 h-2 rounded-xs bg-emerald-400" />
                    In ({trendData.totalInEdges})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-2 h-2 rounded-xs bg-cyan-400" />
                    Out ({trendData.totalOutEdges})
                  </span>
                </div>
                <span className="text-slate-500">
                  {trendData.relationDegrees.length} relation type{trendData.relationDegrees.length === 1 ? '' : 's'}
                </span>
              </div>
            )}

            {weightData && (
              <div className="mt-1 pt-1.5 border-t border-slate-800/70 flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                <span>
                  {weightData.scoredDimensions}/3 scored on node
                </span>
                <span>
                  Corpus n={weightData.corpusSize}
                </span>
              </div>
            )}
          </>
        )}

        {/* Scoped Floating Hover Tooltip */}
        {tooltip.visible && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-30 max-w-[210px] rounded-md bg-slate-950/95 border border-cyan-500/40 px-2.5 py-2 shadow-lg backdrop-blur-sm text-[11px]"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <div className="font-mono font-semibold text-slate-100 leading-tight">
              {tooltip.title}
            </div>
            <div className="font-mono text-cyan-300 tabular-nums mt-0.5">
              {tooltip.primaryValue}
            </div>
            {tooltip.subtitle && (
              <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                {tooltip.subtitle}
              </div>
            )}
            {tooltip.sources && tooltip.sources.length > 0 && (
              <ul className="mt-1.5 pt-1 border-t border-slate-800 space-y-0.5 text-[10px] text-slate-300 font-mono">
                {tooltip.sources.map((src, i) => (
                  <li key={i} className="truncate">
                    · {src}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
