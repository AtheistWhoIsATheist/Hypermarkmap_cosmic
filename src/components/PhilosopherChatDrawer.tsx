/**
 * JOURNAL314 Ω — Nihiltheistic Philosophical Companion Drawer
 * (src/components/PhilosopherChatDrawer.tsx)
 *
 * Floating smoky gunmetal glassmorphic dialogue workstation bidirectionally coupled
 * to the Hypermarkmap Canvas & SQLite Knowledge Graph via streaming SSE (/api/kg/chat).
 *
 * Design & Security Invariants:
 * - Zero purple/violet/magenta hues (obsidian void, smoky gunmetal, cyan glow, antique gold, burnished amber).
 * - Zero raw HTML injection (`dangerouslySetInnerHTML` strictly forbidden; pure AST React rendering).
 * - Strict keyboard shortcut isolation (`data-chat-drawer="true"` + composer `stopPropagation`).
 * - Responsive spatial arbitration (`< 1320px` docks above inspector instead of colliding with left rail).
 * - Zero in-app API key input UI (routes setup guidance to Settings > Secrets).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import type { BundledVisualEdge, PositionedVisualNode } from '../utils/graphSpatialEngine';
import type { EpistemicTopologyNode } from './GroundedEpistemicTopologyData';
import type { KgNodeRecord, KgQuoteRecord } from '../../shared/kgTypes';
import type {
  ChatDeltaEvent,
  ChatErrorPayload,
  ChatRequestEnvelope,
  ChatRetrievalEvent,
  ChatVerifiedPayload,
  ModelTierId,
  PersistedChatMessage,
  ScholarlyRoleId,
  VerifiedCitation,
  WorkspaceGraphMode,
} from '../../shared/chatTypes';
import type { ProcessingIntensity } from '../../shared/philovoidTypes';
import {
  formatThreadAsMarkdown,
  generateQuickInquiryChips,
  loadPersistedChatState,
  parseMessageSegments,
  prepareHistoryForRequest,
  savePersistedChatState,
  serializeGraphContext,
  type InlineAstToken,
  type MessageBlockAst,
} from '../services/chatContextService';
import {
  formatReasoningTier,
  SCHOLARLY_TOOLTIPS,
} from '../utils/scholarlyLabels';

export interface IncomingCompanionPrompt {
  id: string;
  prompt: string;
  targetTitle?: string;
}

export interface PhilosopherChatDrawerProps {
  selectedNode: EpistemicTopologyNode | PositionedVisualNode | null;
  selectedKgNode?: KgNodeRecord | null;
  graphNodes: PositionedVisualNode[];
  graphEdges: BundledVisualEdge[];
  allKgQuotes?: KgQuoteRecord[];
  activeMode: WorkspaceGraphMode;
  includeWikiVault: boolean;
  includeLayerB: boolean;
  showIsolatedNodes: boolean;
  activeCollapseDepth: number | null;
  searchQuery: string;
  totalNodeCount: number;
  coreBackboneCount?: number;
  verifiedQuoteCount?: number;
  rightPanelOpen: boolean;
  reducedMotion?: boolean;
  onFocusNode: (nodeId: string) => void;
  incomingCompanionPrompt?: IncomingCompanionPrompt | null;
  onConsumeCompanionPrompt?: () => void;
}

const ROLE_OPTIONS: Array<{ id: ScholarlyRoleId; label: string; hint: string }> = [
  {
    id: 'synthesis',
    label: 'Synthesis',
    hint: 'Constructive Nihiltheistic synthesis grounded in Journal314 & REN',
  },
  {
    id: 'critic',
    label: 'Critic',
    hint: 'Adversarial philosophical stress-testing, counter-arguments, and warrant review',
  },
  {
    id: 'cartographer',
    label: 'Cartographer',
    hint: 'Map navigation, bridge concepts, unlinked notes, and next reading paths',
  },
];

const MODEL_TIER_OPTIONS: Array<{ id: ModelTierId; label: string; modelHint: string }> = (
  ['fast', 'general', 'pro', 'deep'] as const
).map((id) => {
  const info = formatReasoningTier(id);
  return { id, label: info.label, modelHint: info.description };
});

const INTENSITY_OPTIONS: Array<{ id: ProcessingIntensity; label: string; hint: string }> = [
  { id: 'focused', label: 'Concise', hint: 'Focused grounded inquiry with minimal overhead' },
  { id: 'comprehensive', label: 'Balanced', hint: 'Full dialectical synthesis with counter-witnesses' },
  { id: 'max_depth', label: 'Deep', hint: 'Maximum depth: formalization, epistemic review, and counter-arguments' },
];

interface ActiveErrorBanner {
  message: string;
  setupHint?: string;
  retryPrompt: string;
}

function makeMessageId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatGroundingLabel(mode: ChatVerifiedPayload['groundingMode'] | undefined): string {
  switch (mode) {
    case 'selected_node_and_corpus':
      return 'Selected Note + Library';
    case 'selected_node_only':
      return 'Selected Note';
    case 'corpus_search':
      return 'Library Search';
    case 'client_index':
      return 'Active Map Index';
    case 'backbone_fallback':
      return 'Core Library';
    default:
      return 'Library Context';
  }
}

export const PhilosopherChatDrawer: React.FC<PhilosopherChatDrawerProps> = ({
  selectedNode,
  selectedKgNode,
  graphNodes,
  graphEdges,
  allKgQuotes,
  activeMode,
  includeWikiVault,
  includeLayerB,
  showIsolatedNodes,
  activeCollapseDepth,
  searchQuery,
  totalNodeCount,
  coreBackboneCount,
  verifiedQuoteCount,
  rightPanelOpen,
  reducedMotion = false,
  onFocusNode,
  incomingCompanionPrompt = null,
  onConsumeCompanionPrompt,
}) => {
  const initialPersisted = useMemo(() => loadPersistedChatState(), []);

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<PersistedChatMessage[]>(initialPersisted.messages);
  const [roleMode, setRoleMode] = useState<ScholarlyRoleId>(initialPersisted.roleMode);
  const [modelTier, setModelTier] = useState<ModelTierId>(initialPersisted.modelTier);
  const [processingIntensity, setProcessingIntensity] = useState<ProcessingIntensity>('comprehensive');
  const [expandedGovernanceIds, setExpandedGovernanceIds] = useState<Record<string, boolean>>({});
  const [includeSelectedNode, setIncludeSelectedNode] = useState<boolean>(true);
  const [draft, setDraft] = useState<string>('');
  const [pendingDraftConflict, setPendingDraftConflict] = useState<{
    prompt: string;
    targetTitle?: string;
  } | null>(null);

  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [liveRetrieval, setLiveRetrieval] = useState<ChatRetrievalEvent | null>(null);
  const [errorBanner, setErrorBanner] = useState<ActiveErrorBanner | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState<boolean>(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftRef = useRef<string>(draft);
  draftRef.current = draft;
  const lastPrefilledPromptRef = useRef<string>('');
  const lastConsumedPromptIdRef = useRef<string | null>(null);

  // Open Companion and load verified evidence prompt without silently overwriting unrelated user drafts
  useEffect(() => {
    if (!incomingCompanionPrompt) return;
    if (incomingCompanionPrompt.id === lastConsumedPromptIdRef.current) return;
    lastConsumedPromptIdRef.current = incomingCompanionPrompt.id;

    setIsOpen(true);
    const currentTrimmed = draftRef.current.trim();
    const prevPrefillTrimmed = lastPrefilledPromptRef.current.trim();

    if (!currentTrimmed || (prevPrefillTrimmed && currentTrimmed === prevPrefillTrimmed)) {
      setDraft(incomingCompanionPrompt.prompt);
      lastPrefilledPromptRef.current = incomingCompanionPrompt.prompt;
      setPendingDraftConflict(null);
    } else {
      setPendingDraftConflict({
        prompt: incomingCompanionPrompt.prompt,
        targetTitle: incomingCompanionPrompt.targetTitle,
      });
    }

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
    onConsumeCompanionPrompt?.();
  }, [incomingCompanionPrompt, onConsumeCompanionPrompt]);

  // Track viewport width for safe < 1320px spatial arbitration
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Abort in-flight request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Persist finalized conversation state safely to localStorage
  useEffect(() => {
    if (isStreaming) return;
    savePersistedChatState({ messages, roleMode, modelTier });
  }, [messages, roleMode, modelTier, isStreaming]);

  // Auto-scroll reading well when messages update
  useEffect(() => {
    if (!isOpen) return;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isOpen, liveRetrieval, errorBanner]);

  // Auto-resize composer textarea cleanly up to 112px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(112, Math.max(38, el.scrollHeight))}px`;
  }, [draft, isOpen]);

  // Serialize active workspace context memoized on graph/selection changes
  const serializedContext = useMemo(
    () =>
      serializeGraphContext({
        selectedNode,
        selectedKgNode,
        graphNodes,
        graphEdges,
        allKgQuotes,
        activeMode,
        includeWikiVault,
        includeLayerB,
        showIsolatedNodes,
        activeCollapseDepth,
        searchQuery,
        totalNodeCount,
        coreBackboneCount,
        verifiedQuoteCount,
      }),
    [
      selectedNode,
      selectedKgNode,
      graphNodes,
      graphEdges,
      allKgQuotes,
      activeMode,
      includeWikiVault,
      includeLayerB,
      showIsolatedNodes,
      activeCollapseDepth,
      searchQuery,
      totalNodeCount,
      coreBackboneCount,
      verifiedQuoteCount,
    ]
  );

  const effectiveSelectedContext = includeSelectedNode ? serializedContext.selectedNodeContext : null;

  const quickChips = useMemo(
    () => generateQuickInquiryChips(effectiveSelectedContext),
    [effectiveSelectedContext]
  );

  const shouldShiftLeft = rightPanelOpen && viewportWidth >= 1320;

  const handleStopStreaming = useCallback(() => {
    const ctrl = abortControllerRef.current;
    if (ctrl) {
      ctrl.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const submitPrompt = useCallback(
    async (rawText: string, options: { isRetry?: boolean } = {}) => {
      const cleanPrompt = rawText.trim();
      if (!cleanPrompt || isStreaming) return;

      setErrorBanner(null);
      setLiveRetrieval(null);

      const focusedNodeId = effectiveSelectedContext?.id;
      const focusedNodeLabel = effectiveSelectedContext?.label;

      let nextHistory: PersistedChatMessage[];
      if (options.isRetry && messages.length > 0 && messages[messages.length - 1].role === 'user') {
        nextHistory = [...messages];
      } else {
        const userMessage: PersistedChatMessage = {
          id: makeMessageId('user'),
          role: 'user',
          content: cleanPrompt,
          timestamp: new Date().toISOString(),
          focusedNodeId,
          focusedNodeLabel,
        };
        nextHistory = [...messages, userMessage];
      }

      const assistantMsgId = makeMessageId('assistant');
      const placeholderAssistant: PersistedChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
        roleMode,
        modelTier,
      };

      setMessages([...nextHistory, placeholderAssistant]);
      if (!options.isRetry) {
        setDraft('');
        lastPrefilledPromptRef.current = '';
        setPendingDraftConflict(null);
      }
      setIsStreaming(true);
      setStreamingMessageId(assistantMsgId);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const requestEnvelope: ChatRequestEnvelope = {
        messages: prepareHistoryForRequest(nextHistory),
        selectedNodeContext: effectiveSelectedContext,
        includeSelectedNode: Boolean(effectiveSelectedContext),
        activeMode,
        includeWikiVault,
        activeFilters: serializedContext.activeFilters,
        clientNodeIndex: activeMode === 'sqlite' ? undefined : serializedContext.clientNodeIndex,
        roleMode,
        modelTier,
        processingIntensity,
        stream: true,
      };

      let accumulatedText = '';
      let verifiedApplied = false;

      const updateAssistantMessage = (updater: (prev: PersistedChatMessage) => PersistedChatMessage) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? updater(m) : m))
        );
      };

      try {
        const res = await fetch('/api/kg/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream, application/json',
          },
          body: JSON.stringify(requestEnvelope),
          signal: controller.signal,
        });

        const contentType = res.headers.get('content-type') || '';

        if (!res.ok) {
          let errPayload: Partial<ChatErrorPayload> = {};
          try {
            errPayload = (await res.json()) as Partial<ChatErrorPayload>;
          } catch {
            errPayload = { error: `Companion request failed (${res.status}).` };
          }
          setMessages(nextHistory);
          setErrorBanner({
            message: errPayload.error || `Companion request failed (${res.status}).`,
            setupHint: errPayload.setupHint,
            retryPrompt: cleanPrompt,
          });
          return;
        }

        if (contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = '';

          const processFrame = (rawFrame: string) => {
            const lines = rawFrame.split(/\r?\n/);
            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length === 0) return;
            const rawData = dataLines.join('\n');
            let parsed: any;
            try {
              parsed = JSON.parse(rawData);
            } catch {
              return;
            }

            if (eventName === 'retrieval') {
              const ev = parsed as ChatRetrievalEvent;
              setLiveRetrieval(ev);
              updateAssistantMessage((prev) => ({
                ...prev,
                retrievedCount: ev.retrievedCount,
                quoteCount: ev.quoteCount,
                groundingMode: ev.groundingMode,
              }));
            } else if (eventName === 'delta') {
              const ev = parsed as ChatDeltaEvent;
              if (typeof ev.text === 'string' && ev.text.length > 0) {
                accumulatedText += ev.text;
                updateAssistantMessage((prev) => ({
                  ...prev,
                  content: accumulatedText,
                }));
              }
            } else if (eventName === 'verified') {
              const payload = parsed as ChatVerifiedPayload;
              verifiedApplied = true;
              accumulatedText = payload.reply;
              updateAssistantMessage((prev) => ({
                ...prev,
                content: payload.reply,
                citedNodes: payload.citedNodes,
                quoteAudit: payload.quoteAudit,
                retrievedCount: payload.retrievedCount,
                quoteCount: payload.quoteCount,
                modelUsed: payload.modelUsed,
                roleMode: payload.roleMode,
                modelTier: payload.modelTier,
                groundingMode: payload.groundingMode,
                fallbackNotice: payload.fallbackNotice,
                governanceReport: payload.governanceReport,
                stopped: false,
              }));
            } else if (eventName === 'error') {
              const errEv = parsed as Partial<ChatErrorPayload>;
              if (accumulatedText.trim().length > 0) {
                updateAssistantMessage((prev) => ({
                  ...prev,
                  content: accumulatedText,
                  stopped: true,
                }));
              } else {
                setMessages(nextHistory);
              }
              setErrorBanner({
                message: errEv.error || 'Streaming dialogue interrupted.',
                setupHint: errEv.setupHint,
                retryPrompt: cleanPrompt,
              });
            }
          };

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              sseBuffer += decoder.decode(value, { stream: true });
              let boundary = sseBuffer.indexOf('\n\n');
              while (boundary !== -1) {
                const frame = sseBuffer.slice(0, boundary).trim();
                sseBuffer = sseBuffer.slice(boundary + 2);
                if (frame) processFrame(frame);
                boundary = sseBuffer.indexOf('\n\n');
              }
            }
            const trailing = sseBuffer.trim();
            if (trailing) processFrame(trailing);
          } finally {
            reader.releaseLock();
          }

          if (!verifiedApplied && accumulatedText.trim().length === 0) {
            setMessages(nextHistory);
          }
        } else {
          // JSON fallback transport
          const payload = (await res.json()) as ChatVerifiedPayload;
          verifiedApplied = true;
          updateAssistantMessage((prev) => ({
            ...prev,
            content: payload.reply,
            citedNodes: payload.citedNodes,
            quoteAudit: payload.quoteAudit,
            retrievedCount: payload.retrievedCount,
            quoteCount: payload.quoteCount,
            modelUsed: payload.modelUsed,
            roleMode: payload.roleMode,
            modelTier: payload.modelTier,
            groundingMode: payload.groundingMode,
            fallbackNotice: payload.fallbackNotice,
            governanceReport: payload.governanceReport,
            stopped: false,
          }));
        }
      } catch (err: unknown) {
        const isAbort =
          (err instanceof DOMException && err.name === 'AbortError') ||
          controller.signal.aborted;

        if (isAbort) {
          if (accumulatedText.trim().length > 0) {
            updateAssistantMessage((prev) => ({
              ...prev,
              content: accumulatedText,
              stopped: true,
            }));
          } else {
            setMessages(nextHistory);
          }
        } else {
          if (accumulatedText.trim().length > 0) {
            updateAssistantMessage((prev) => ({
              ...prev,
              content: accumulatedText,
              stopped: true,
            }));
          } else {
            setMessages(nextHistory);
          }
          setErrorBanner({
            message:
              err instanceof Error
                ? err.message
                : 'Unable to reach /api/kg/chat. Verify the server is running.',
            retryPrompt: cleanPrompt,
          });
        }
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);
        setStreamingMessageId(null);
        setLiveRetrieval(null);
      }
    },
    [
      isStreaming,
      effectiveSelectedContext,
      messages,
      roleMode,
      modelTier,
      processingIntensity,
      activeMode,
      includeWikiVault,
      serializedContext.activeFilters,
      serializedContext.clientNodeIndex,
    ]
  );

  const handleCopyMarkdown = useCallback(async () => {
    if (messages.length === 0) return;
    const md = formatThreadAsMarkdown(messages);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  }, [messages]);

  const handleExportMarkdown = useCallback(() => {
    if (messages.length === 0) return;
    const md = formatThreadAsMarkdown(messages);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `journal314-companion-${stamp}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [messages]);

  const handleClearThread = useCallback(() => {
    handleStopStreaming();
    setMessages([]);
    setErrorBanner(null);
    setLiveRetrieval(null);
    savePersistedChatState({ messages: [], roleMode, modelTier });
  }, [handleStopStreaming, roleMode, modelTier]);

  const handleDrawerKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
    }
  }, []);

  const handleComposerKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void submitPrompt(draft);
      }
    },
    [draft, submitPrompt]
  );

  const renderInlineTokens = (tokens: InlineAstToken[], msgId: string, blockIdx: number) =>
    tokens.map((tok, idx) => {
      const key = `${msgId}_${blockIdx}_${idx}`;
      switch (tok.type) {
        case 'bold':
          return (
            <strong key={key} className="font-semibold text-[#e6ecf5]">
              {tok.value}
            </strong>
          );
        case 'italic':
          return (
            <em key={key} className="italic text-[#cbd5e1]">
              {tok.value}
            </em>
          );
        case 'code':
          return (
            <code
              key={key}
              className="font-mono text-[11.5px] px-1 py-0.5 rounded bg-[#1b2029] text-[#cbd5e1] border border-[#b4c0d0]/18"
            >
              {tok.value}
            </code>
          );
        case 'citation':
          return (
            <button
              key={key}
              type="button"
              onClick={() => onFocusNode(tok.nodeId)}
              title={`Locate and inspect note: ${tok.label}`}
              className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/28 hover:border-[#cbd5e1]/55 text-[#e6ecf5] text-[12px] font-medium align-baseline transition-colors cursor-pointer"
            >
              <Compass className="w-3 h-3 text-[#c89b54] shrink-0" />
              <span>{tok.label}</span>
            </button>
          );
        case 'unverified_tag':
          return (
            <span
              key={key}
              className="inline-flex items-center ml-1 px-1.5 py-0.5 rounded bg-[#c89b54]/14 border border-[#c89b54]/35 text-[#e6c88f] text-[10px] font-mono uppercase tracking-wider"
            >
              {tok.value}
            </span>
          );
        case 'unindexed_tag':
          return (
            <span
              key={key}
              className="inline-flex items-center ml-1 px-1.5 py-0.5 rounded bg-[#242b37] border border-[#b4c0d0]/20 text-[#9aa6b8] text-[10px] font-mono"
            >
              [unindexed]
            </span>
          );
        case 'text':
        default:
          return <React.Fragment key={key}>{tok.value}</React.Fragment>;
      }
    });

  const renderMessageBlocks = (msg: PersistedChatMessage) => {
    const blocks: MessageBlockAst[] = parseMessageSegments(msg.content, msg.citedNodes || []);
    if (blocks.length === 0) return null;

    return (
      <div className="space-y-2 text-[13px] leading-[1.6] text-[#d6e0ec]">
        {blocks.map((block, bIdx) => {
          const bKey = `${msg.id}_b_${bIdx}`;
          if (block.type === 'heading') {
            return (
              <h4
                key={bKey}
                className="font-serif text-[13.5px] font-semibold text-[#e6ecf5] tracking-wide pt-1"
              >
                {renderInlineTokens(block.tokens, msg.id, bIdx)}
              </h4>
            );
          }
          if (block.type === 'blockquote') {
            return (
              <blockquote
                key={bKey}
                className="pl-3 pr-2 py-1.5 rounded-md bg-[#1b2029]/90 border-l-2 border-[#c89b54]/55 font-serif italic text-[12.5px] text-[#e6ecf5]"
              >
                <span className="text-[#c89b54] font-serif mr-1.5 not-italic">“</span>
                {renderInlineTokens(block.tokens, msg.id, bIdx)}
              </blockquote>
            );
          }
          if (block.type === 'list_item') {
            return (
              <div key={bKey} className="flex items-start gap-2 pl-1">
                <span className="text-[#c89b54] font-mono text-[11px] mt-[3px] shrink-0 select-none">
                  {block.marker}
                </span>
                <p className="flex-1">{renderInlineTokens(block.tokens, msg.id, bIdx)}</p>
              </div>
            );
          }
          return (
            <p key={bKey} className="whitespace-pre-wrap break-words">
              {renderInlineTokens(block.tokens, msg.id, bIdx)}
            </p>
          );
        })}
      </div>
    );
  };

  const shiftClass = shouldShiftLeft ? '-translate-x-[424px] z-30' : 'translate-x-0 z-40';
  const motionClass = reducedMotion ? '' : 'transition-transform duration-200 ease-out';
  const modeDisplayLabel =
    activeMode === 'sqlite' ? 'Library' : activeMode === 'markdown' ? 'Markdown' : 'Sample';

  // Collapsed Floating Launcher
  if (!isOpen) {
    return (
      <div
        data-chat-drawer="true"
        className={`fixed bottom-[4.5rem] right-4 ${shiftClass} ${motionClass}`}
      >
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            window.setTimeout(() => textareaRef.current?.focus(), 60);
          }}
          aria-label="Open Philosophical Companion"
          title={SCHOLARLY_TOOLTIPS.companionTrigger}
          className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#181c24]/90 hover:bg-[#242b37]/95 text-[#e6ecf5] border border-[#b4c0d0]/22 hover:border-[#cbd5e1]/45 backdrop-blur-[18px] shadow-[0_14px_38px_rgba(0,0,0,0.58)] transition-colors cursor-pointer"
        >
          <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-[#12151a] border border-[#c89b54]/45 font-serif text-[14px] font-semibold text-[#c89b54]">
            Ω
          </span>
          <div className="flex flex-col items-start text-left">
            <span className="text-[12px] font-semibold tracking-wide text-[#e6ecf5] leading-none">
              Philosophical Companion
            </span>
            <span className="text-[10px] font-sans text-[#9aa6b8] leading-tight mt-0.5 max-w-[168px] truncate">
              {selectedNode
                ? selectedNode.title
                : `${modeDisplayLabel} · ${totalNodeCount.toLocaleString()} notes`}
            </span>
          </div>
          {messages.length > 0 && (
            <span
              title={SCHOLARLY_TOOLTIPS.companionBadge}
              className="ml-0.5 px-1.5 py-0.5 rounded bg-[#242b37] border border-[#b4c0d0]/25 font-mono text-[10px] text-[#e6ecf5]"
            >
              {messages.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <section
      data-chat-drawer="true"
      aria-label="JOURNAL314 Ω Philosophical Companion"
      onKeyDown={handleDrawerKeyDown}
      className={`fixed bottom-[4.5rem] right-4 w-[min(410px,calc(100vw-2rem))] h-[min(540px,calc(100vh-11rem))] flex flex-col rounded-2xl bg-[#181c24]/92 backdrop-blur-[18px] border border-[#b4c0d0]/20 ${
        rightPanelOpen && viewportWidth < 1320
          ? 'shadow-[0_28px_84px_rgba(0,0,0,0.82)]'
          : 'shadow-[0_24px_64px_-12px_rgba(0,0,0,0.72)]'
      } text-[#e6ecf5] overflow-hidden ${shiftClass} ${motionClass}`}
    >
      {/* Top Header */}
      <header className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#b4c0d0]/14 bg-[#1b2029]/95 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-[#12151a] border border-[#c89b54]/45 font-serif text-[14px] font-semibold text-[#c89b54] shrink-0">
            Ω
          </span>
          <div className="min-w-0">
            <h2 className="font-serif text-[13.5px] font-semibold tracking-wide text-[#e6ecf5] truncate leading-tight">
              Ω Philosophical Companion
            </h2>
            <p className="font-sans text-[10.5px] text-[#9aa6b8] truncate leading-tight">
              JOURNAL314 · {modeDisplayLabel}
              {activeMode === 'sqlite' && includeWikiVault ? ' + Wiki Vault' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            disabled={messages.length === 0}
            title="Copy conversation as Markdown"
            aria-label="Copy conversation as Markdown"
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {copiedMarkdown ? (
              <Check className="w-3.5 h-3.5 text-[#6d9b85]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={messages.length === 0}
            title="Export conversation (.md)"
            aria-label="Export conversation as Markdown file"
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClearThread}
            disabled={messages.length === 0 && !errorBanner}
            title="Clear dialogue"
            aria-label="Clear dialogue"
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#c89b54] hover:bg-[#242b37] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="Collapse Companion (Esc)"
            aria-label="Collapse Companion"
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition-colors cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Role & Model Tier Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#b4c0d0]/12 bg-[#181c24]/95 shrink-0">
        <div
          role="group"
          aria-label="Scholarly Role"
          className="flex items-center rounded-lg bg-[#12151a] p-0.5 border border-[#b4c0d0]/14"
        >
          {ROLE_OPTIONS.map((role) => {
            const active = roleMode === role.id;
            return (
              <button
                key={role.id}
                type="button"
                title={role.hint}
                onClick={() => setRoleMode(role.id)}
                className={`px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2c3442] text-[#e6c88f] border border-[#c89b54]/40'
                    : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                }`}
              >
                {role.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Reasoning Depth"
          className="flex items-center rounded-lg bg-[#12151a] p-0.5 border border-[#b4c0d0]/14"
        >
          {MODEL_TIER_OPTIONS.map((tier) => {
            const active = modelTier === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                title={tier.modelHint}
                onClick={() => setModelTier(tier.id)}
                className={`px-1.5 py-1 rounded-md font-sans text-[10px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/40'
                    : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Grounding Context Strip */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 border-b border-[#b4c0d0]/12 bg-[#1b2029]/90 text-[11px] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <BookOpen className="w-3.5 h-3.5 text-[#cbd5e1] shrink-0" />
          {liveRetrieval ? (
            <span className="font-sans text-[11px] text-[#e6ecf5] truncate">
              Grounded: {liveRetrieval.retrievedCount} notes · {liveRetrieval.quoteCount} quotes
            </span>
          ) : effectiveSelectedContext ? (
            <span className="text-[#e6ecf5] truncate" title={effectiveSelectedContext.label}>
              <span className="text-[#9aa6b8] text-[10px] mr-1">Focus:</span>
              {effectiveSelectedContext.label}
              {effectiveSelectedContext.degree === 0 ? (
                <span className="ml-1 text-[10px] text-[#c89b54]">(unlinked)</span>
              ) : null}
            </span>
          ) : (
            <span className="text-[#9aa6b8] truncate text-[11px]">
              Visible map · {graphNodes.length.toLocaleString()} of {totalNodeCount.toLocaleString()} notes
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Response Depth"
            className="flex items-center rounded bg-[#12151a] p-0.5 border border-[#b4c0d0]/14"
          >
            {INTENSITY_OPTIONS.map((opt) => {
              const active = processingIntensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.hint}
                  onClick={() => setProcessingIntensity(opt.id)}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2c3442] text-[#e6c88f] border border-[#c89b54]/35'
                      : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {serializedContext.selectedNodeContext && (
            <label
              className="flex items-center gap-1 text-[10.5px] text-[#9aa6b8] shrink-0 cursor-pointer select-none"
              title="Anchor answers to the currently selected note"
            >
              <input
                type="checkbox"
                checked={includeSelectedNode}
                onChange={(e) => setIncludeSelectedNode(e.target.checked)}
                className="accent-[#cbd5e1] w-3 h-3 rounded cursor-pointer"
              />
              <span>Focus</span>
            </label>
          )}
        </div>
      </div>

      {/* Recessed Smoky Reading Well */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-[#12151a]/95"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-between py-2">
            <div className="space-y-2">
              <p className="font-serif text-[14px] text-[#e6ecf5] leading-snug">
                {effectiveSelectedContext
                  ? `Exploring “${effectiveSelectedContext.label}”`
                  : 'Philosophical Library Inquiry'}
              </p>
              <p className="text-[12px] leading-relaxed text-[#9aa6b8]">
                Ask for philosophical synthesis, counter-arguments from the 53-thinker Journal314 canon, or verified textual passages. Click any cited note to locate and inspect it directly on the map.
              </p>
            </div>

            <div className="space-y-1.5 pt-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6b778a]">
                Suggested Questions
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {quickChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => void submitPrompt(chip.prompt)}
                    className="text-left px-2.5 py-2 rounded-lg bg-[#1b2029] hover:bg-[#242b37] border border-[#b4c0d0]/14 hover:border-[#cbd5e1]/35 text-[11.5px] text-[#d6e0ec] hover:text-[#e6ecf5] transition-colors cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isActiveStreamMsg = isStreaming && msg.id === streamingMessageId;
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex flex-col items-end space-y-1">
                  {msg.focusedNodeLabel && (
                    <span className="text-[10px] text-[#9aa6b8] max-w-[85%] truncate">
                      Focused: {msg.focusedNodeLabel}
                    </span>
                  )}
                  <div className="max-w-[88%] px-3 py-2 rounded-xl bg-[#242b37] border border-[#b4c0d0]/22 text-[12.5px] leading-relaxed text-[#e6ecf5] whitespace-pre-wrap break-words">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const citations: VerifiedCitation[] = msg.citedNodes || [];

            return (
              <article
                key={msg.id}
                className="space-y-2 pb-3 border-b border-slate-400/10 last:border-b-0"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#6b778a]">
                  <span className="text-[#c89b54] uppercase tracking-wider">
                    Ω · {msg.roleMode || roleMode}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {msg.stopped && (
                      <span className="px-1.5 py-0.5 rounded bg-[#c89b54]/15 border border-[#c89b54]/35 text-[#e6c88f] text-[9.5px]">
                        [Stopped]
                      </span>
                    )}
                    {typeof msg.retrievedCount === 'number' && (
                      <span>
                        {msg.retrievedCount} notes · {msg.quoteCount ?? 0} quotes
                      </span>
                    )}
                    {msg.modelUsed && (
                      <span className="text-[#9aa6b8]">{msg.modelUsed}</span>
                    )}
                  </div>
                </div>

                {msg.content ? (
                  renderMessageBlocks(msg)
                ) : isActiveStreamMsg ? (
                  <div className="flex items-center gap-2 py-1 text-[12px] text-[#9aa6b8]">
                    <Loader2 className="w-3.5 h-3.5 text-[#cbd5e1] animate-spin shrink-0" />
                    <span>
                      {liveRetrieval
                        ? `Synthesizing across ${liveRetrieval.retrievedCount} retrieved notes…`
                        : 'Retrieving library context & verified passages…'}
                    </span>
                  </div>
                ) : null}

                {isActiveStreamMsg && msg.content && (
                  <div className="flex items-center gap-1.5 text-[10.5px] text-[#9aa6b8]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Writing…</span>
                  </div>
                )}

                {msg.fallbackNotice && (
                  <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-[#c89b54]/10 border border-[#c89b54]/30 text-[11px] text-[#e6c88f]">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{msg.fallbackNotice}</span>
                  </div>
                )}

                {msg.quoteAudit && msg.quoteAudit.unverifiedCount > 0 && (
                  <div className="flex items-start gap-1.5 px-2 py-1 rounded-lg bg-[#c89b54]/10 border border-[#c89b54]/25 text-[10.5px] text-[#e6c88f]">
                    <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>
                      {msg.quoteAudit.unverifiedCount} quoted span
                      {msg.quoteAudit.unverifiedCount === 1 ? '' : 's'} not matched verbatim in retrieved library.
                    </span>
                  </div>
                )}

                {citations.length > 0 && (
                  <div className="pt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium text-[#6b778a] mr-0.5">
                      Cited Notes:
                    </span>
                    {citations.map((cit) => (
                      <button
                        key={`${msg.id}_cit_${cit.id}`}
                        type="button"
                        onClick={() => onFocusNode(cit.id)}
                        title={`Locate ${cit.label}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1b2029] hover:bg-[#242b37] border border-[#b4c0d0]/22 hover:border-[#cbd5e1]/45 text-[11px] text-[#e6ecf5] transition-colors cursor-pointer"
                      >
                        <Compass className="w-3 h-3 text-[#c89b54] shrink-0" />
                        <span className="max-w-[160px] truncate">{cit.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {!isActiveStreamMsg && msg.governanceReport && !msg.governanceReport.firewallAudit.passed && (
                  <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-[#c89b54]/12 border border-[#c89b54]/35 text-[10.5px] text-[#e6c88f]">
                    <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{msg.governanceReport.firewallAudit.summary}</span>
                  </div>
                )}

                {!isActiveStreamMsg && (msg.groundingMode || msg.governanceReport) && (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#6b778a]">
                      <span>
                        Grounded in: {formatGroundingLabel(msg.groundingMode)}
                        {msg.governanceReport
                          ? ` · ${msg.governanceReport.counterEvidenceCount} counter-witnesses`
                          : ''}
                      </span>
                      {msg.governanceReport && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGovernanceIds((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="text-[#9aa6b8] hover:text-[#e6ecf5] cursor-pointer"
                        >
                          {expandedGovernanceIds[msg.id] ? 'Hide Checks' : 'Method Checks'}
                        </button>
                      )}
                    </div>

                    {msg.governanceReport && expandedGovernanceIds[msg.id] && (
                      <div className="p-2 rounded-lg bg-[#1b2029] border border-[#b4c0d0]/16 space-y-1.5 text-[10px] font-mono text-[#9aa6b8]">
                        <div className="flex items-center justify-between text-[#e6ecf5]">
                          <span>{msg.governanceReport.primaryMethod}</span>
                          <span className="text-[#c89b54]">{msg.governanceReport.processingIntensity}</span>
                        </div>
                        <div className="text-[#6b778a]">
                          Active modules: {msg.governanceReport.activatedModules.join(', ')}
                        </div>
                        {msg.governanceReport.firewallAudit.violations.length > 0 && (
                          <div className="space-y-1 pt-1 border-t border-[#b4c0d0]/12 text-[#e6c88f]">
                            {msg.governanceReport.firewallAudit.violations.map((v, idx) => (
                              <div key={idx}>
                                [{v.axiomRef}] {v.code}: {v.remediation}
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="pt-1 border-t border-[#b4c0d0]/12 grid grid-cols-2 gap-1">
                          {msg.governanceReport.completionGates.gates.map((g) => (
                            <div key={g.id} className="flex items-center justify-between gap-1 truncate">
                              <span className="truncate text-[#9aa6b8]">{g.id.split('_')[0]}</span>
                              <span
                                className={
                                  g.status === 'SATISFIED'
                                    ? 'text-[#6d9b85]'
                                    : g.status === 'UNSATISFIED'
                                    ? 'text-[#c89b54]'
                                    : 'text-[#6b778a]'
                                }
                              >
                                {g.status === 'NOT_APPLICABLE' ? 'N/A' : g.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}

        {/* Structured Error Banner with Retry */}
        {errorBanner && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-[#b85c5c]/14 border border-[#b85c5c]/40 space-y-1.5"
          >
            <div className="flex items-start gap-2 text-[12px] text-[#e8b4b4]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0 flex-1">
                <p className="leading-snug">{errorBanner.message}</p>
                {errorBanner.setupHint && (
                  <p className="text-[11px] text-[#e6ecf5]/85">{errorBanner.setupHint}</p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="px-2 py-1 rounded-md text-[10.5px] text-[#9aa6b8] hover:text-[#e6ecf5] cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => void submitPrompt(errorBanner.retryPrompt, { isRetry: true })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/25 text-[11px] font-medium text-[#e6ecf5] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Composer */}
      <footer className="p-2.5 border-t border-[#b4c0d0]/14 bg-[#1b2029]/95 shrink-0 space-y-2">
        {pendingDraftConflict && (
          <div
            role="status"
            className="rounded-lg bg-[#242b37] border border-[#c89b54]/45 px-2.5 py-2 space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold text-[#e6ecf5]">
                  Passage prompt ready
                  {pendingDraftConflict.targetTitle ? ` — ${pendingDraftConflict.targetTitle}` : ''}
                </div>
                <p className="text-[10px] text-[#9aa6b8] leading-snug mt-0.5">
                  Your current draft was preserved. Replace it or append the verified passage prompt.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setPendingDraftConflict(null)}
                className="px-2 py-1 rounded text-[10px] text-[#9aa6b8] hover:text-[#e6ecf5] cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextPrompt = pendingDraftConflict.prompt;
                  setDraft((prev) => `${prev.trimEnd()}\n\n${nextPrompt}`);
                  setPendingDraftConflict(null);
                  textareaRef.current?.focus();
                }}
                className="px-2 py-1 rounded bg-[#1b2029] hover:bg-[#2c3442] border border-[#b4c0d0]/22 text-[10px] font-medium text-[#e6ecf5] cursor-pointer"
              >
                Append
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextPrompt = pendingDraftConflict.prompt;
                  setDraft(nextPrompt);
                  lastPrefilledPromptRef.current = nextPrompt;
                  setPendingDraftConflict(null);
                  textareaRef.current?.focus();
                }}
                className="px-2 py-1 rounded bg-[#c89b54]/20 hover:bg-[#c89b54]/30 border border-[#c89b54]/50 text-[10px] font-medium text-[#f3dfb8] cursor-pointer"
              >
                Replace Draft
              </button>
            </div>
          </div>
        )}
        <div className="flex items-end gap-2 rounded-xl bg-[#12151a] border border-[#b4c0d0]/20 focus-within:border-[#cbd5e1]/55 px-2.5 py-1.5 transition-colors">
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            disabled={isStreaming}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={
              effectiveSelectedContext
                ? `Ask about “${effectiveSelectedContext.label.slice(0, 32)}”, compare thinkers, or test a warrant…`
                : 'Ask a philosophical question, compare thinkers, or test a warrant…'
            }
            aria-label="Message the Philosophical Companion"
            className="flex-1 resize-none bg-transparent text-[12.5px] leading-snug text-[#e6ecf5] placeholder-[#6b778a] focus:outline-none py-1 max-h-[112px]"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              title="Stop streaming (keeps partial reply)"
              aria-label="Stop streaming"
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#c89b54]/20 hover:bg-[#c89b54]/32 border border-[#c89b54]/45 text-[#e6c88f] shrink-0 transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void submitPrompt(draft)}
              disabled={!draft.trim()}
              title="Send message (Enter)"
              aria-label="Send message"
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#242b37] hover:bg-[#2c3442] disabled:opacity-35 disabled:cursor-not-allowed border border-[#cbd5e1]/35 text-[#e6ecf5] shrink-0 transition-colors cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between px-1 pt-1 text-[9.5px] text-[#6b778a]">
          <span>Enter: Send · Shift+Enter: Newline · Esc: Collapse</span>
          <span>Source-verified citations</span>
        </div>
      </footer>
    </section>
  );
};
