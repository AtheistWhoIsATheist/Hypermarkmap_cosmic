import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  FileText,
  FolderOpen,
  Search,
  RefreshCw,
  ExternalLink,
  Trash2,
  Download,
  Upload,
  Plus,
  CheckCircle2,
  AlertCircle,
  FileCode,
  FileSpreadsheet,
  File,
  HardDrive,
  LogOut,
  Sparkles,
  Share2
} from 'lucide-react';
import {
  googleSignIn,
  logout,
  getCurrentUser,
  subscribeAuthState,
  getAccessToken
} from '../services/workspace/authService';
import {
  listDriveFiles,
  downloadDriveFileContent,
  trashDriveFile,
  deleteDriveFile,
  GOOGLE_DOCS_MIME,
  type DriveFile
} from '../services/workspace/driveService';
import {
  getGoogleDoc,
  parseGoogleDocToMarkdown,
  createGoogleDoc,
  exportKnowledgeGraphToGoogleDoc
} from '../services/workspace/docsService';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmModal } from './ConfirmModal';
import { processIngestionBatch } from '../services/ingestion/IngestionService';
import { GraphStorage } from '../storage/GraphStorage';
import type { EpistemicTopologyNode } from './GroundedEpistemicTopologyData';
import type { GraphNode, GraphEdge, IngestionBatchItem } from '../types/graph';
import type { User } from 'firebase/auth';
import { sanitizeExternalUrl } from '../utils/url';

interface GoogleWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onIngestionComplete?: (results?: IngestionBatchItem[]) => void;
  selectedNode?: EpistemicTopologyNode | null;
  baselineTree?: EpistemicTopologyNode;
  ingestedGraph?: { nodes: GraphNode[]; edges: GraphEdge[] };
}

type TabType = 'drive' | 'export' | 'create';

export const GoogleWorkspaceModal: React.FC<GoogleWorkspaceModalProps> = ({
  isOpen,
  onClose,
  onIngestionComplete,
  selectedNode,
  baselineTree,
  ingestedGraph
}) => {
  const [user, setUser] = useState<User | null>(() => getCurrentUser());
  const [hasToken, setHasToken] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabType>('drive');

  // Drive Browser State
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'docs' | 'text' | 'pdf' | 'csv' | 'json'>('docs');
  const [fileActionError, setFileActionError] = useState<string | null>(null);
  const [fileActionSuccess, setFileActionSuccess] = useState<string | null>(null);

  // Ingesting from Drive State
  const [ingestingFileId, setIngestingFileId] = useState<string | null>(null);

  // Destructive Confirmation State (MANDATORY per skill)
  const [fileToDelete, setFileToDelete] = useState<DriveFile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Export to Docs State
  const [exportTitle, setExportTitle] = useState(
    `Nihiltheism Epistemic Dossier — ${new Date().toISOString().slice(0, 10)}`
  );
  const [exportScope, setExportScope] = useState<'all' | 'selected' | 'ingested'>('all');
  const [isExporting, setIsExporting] = useState(false);
  const [exportedDocLink, setExportedDocLink] = useState<{ id: string; url: string; title: string } | null>(null);

  // Create New Doc State
  const [newDocTitle, setNewDocTitle] = useState('New Philosophical Inquiry');
  const [isCreatingDoc, setIsCreatingDoc] = useState(false);
  const [createdDocLink, setCreatedDocLink] = useState<{ id: string; url: string; title: string } | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = subscribeAuthState((u, token) => {
      if (!mountedRef.current) return;
      setUser(u);
      setHasToken(Boolean(token));
    });
    return unsubscribe;
  }, []);

  // Fetch Drive Files when user is authenticated
  const fetchFiles = useCallback(async () => {
    if (!hasToken) return;
    setIsLoadingFiles(true);
    setFileActionError(null);
    try {
      const result = await listDriveFiles({
        query: searchQuery,
        mimeTypeFilter: filterType,
        pageSize: 30
      });
      if (!mountedRef.current) return;
      setFiles(result.files);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      console.error('[GoogleWorkspaceModal] Error loading Drive files:', err);
      const msg = err instanceof Error ? err.message : 'Failed to load files from Google Drive';
      setFileActionError(msg);
    } finally {
      if (mountedRef.current) {
        setIsLoadingFiles(false);
      }
    }
  }, [hasToken, searchQuery, filterType]);

  useEffect(() => {
    if (isOpen && hasToken && activeTab === 'drive') {
      fetchFiles();
    }
  }, [isOpen, hasToken, activeTab, fetchFiles]);

  // Escape key dismissal when no child confirmation modal or active network write is in flight
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      if (fileToDelete || isDeleting || isExporting || isCreatingDoc || ingestingFileId) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, fileToDelete, isDeleting, isExporting, isCreatingDoc, ingestingFileId, onClose]);

  const handleLogin = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (!mountedRef.current) return;
      if (result) {
        setUser(result.user);
        setHasToken(true);
      }
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      console.error('[GoogleWorkspaceModal] Login error:', err);
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      if (mountedRef.current) {
        setIsSigningIn(false);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      if (!mountedRef.current) return;
      setUser(null);
      setHasToken(false);
      setFiles([]);
    } catch (err) {
      console.error('[GoogleWorkspaceModal] Logout error:', err);
    }
  };

  // Ingest Google Doc or Drive file directly into Knowledge Graph
  const handleIngestDriveFile = async (file: DriveFile) => {
    setIngestingFileId(file.id);
    setFileActionError(null);
    setFileActionSuccess(null);
    try {
      let fileToIngest: File;

      if (file.mimeType === GOOGLE_DOCS_MIME) {
        // Fetch structured Google Doc AST
        const doc = await getGoogleDoc(file.id);
        const markdown = parseGoogleDocToMarkdown(doc);
        const blob = new Blob([markdown], { type: 'text/markdown' });
        const fileName = (file.name.endsWith('.md') ? file.name : `${file.name}.md`).replace(/\s+/g, '_');
        fileToIngest = new (window as any).File([blob], fileName, { type: 'text/markdown' });
      } else {
        const { content, blob } = await downloadDriveFileContent(file);
        const finalBlob = blob || new Blob([content], { type: file.mimeType || 'text/plain' });
        fileToIngest = new (window as any).File([finalBlob], file.name.replace(/\s+/g, '_'), {
          type: file.mimeType || 'text/plain'
        });
      }

      // Process through ingestion pipeline
      await processIngestionBatch(
        [fileToIngest],
        undefined,
        { processingMode: 'STRUCTURALLY_INGESTED' }
      );

      if (!mountedRef.current) return;
      setFileActionSuccess(`Successfully ingested "${file.name}" into Knowledge Graph with SourceSpan provenance.`);
      onIngestionComplete?.();
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      console.error('[GoogleWorkspaceModal] Ingestion error:', err);
      setFileActionError(err instanceof Error ? err.message : 'Failed to ingest file into Knowledge Graph');
    } finally {
      if (mountedRef.current) {
        setIngestingFileId(null);
      }
    }
  };

  // Perform Destructive Delete (after user confirmation)
  const handleConfirmDelete = async () => {
    if (!fileToDelete) return;
    setIsDeleting(true);
    setFileActionError(null);
    try {
      await trashDriveFile(fileToDelete.id);
      if (!mountedRef.current) return;
      setFiles((prev) => prev.filter((f) => f.id !== fileToDelete.id));
      setFileActionSuccess(`Moved "${fileToDelete.name}" to Google Drive trash.`);
      setFileToDelete(null);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      console.error('[GoogleWorkspaceModal] Delete error:', err);
      setFileActionError(err instanceof Error ? err.message : 'Failed to delete file');
    } finally {
      if (mountedRef.current) {
        setIsDeleting(false);
      }
    }
  };

  // Export Knowledge Graph to Google Doc
  const handleExportToGoogleDoc = async () => {
    setIsExporting(true);
    setFileActionError(null);
    setExportedDocLink(null);

    try {
      const allBaselineNodes: EpistemicTopologyNode[] = [];
      const collectNodes = (node?: EpistemicTopologyNode) => {
        if (!node) return;
        allBaselineNodes.push(node);
        node.children?.forEach(collectNodes);
      };
      if (baselineTree) collectNodes(baselineTree);

      const ingestedNodes = ingestedGraph?.nodes || [];
      const ingestedEdges = ingestedGraph?.edges || [];

      let targetNodes: Array<EpistemicTopologyNode | GraphNode> = [];

      if (exportScope === 'selected' && selectedNode) {
        targetNodes = [selectedNode];
      } else if (exportScope === 'ingested') {
        targetNodes = ingestedNodes.length > 0 ? ingestedNodes : allBaselineNodes.slice(0, 20);
      } else {
        targetNodes = [...allBaselineNodes, ...ingestedNodes];
      }

      const result = await exportKnowledgeGraphToGoogleDoc({
        title: exportTitle.trim() || 'Nihiltheism Knowledge Graph Dossier',
        nodes: targetNodes,
        edges: ingestedEdges
      });

      if (!mountedRef.current) return;
      setExportedDocLink({
        id: result.documentId,
        url: result.webViewLink,
        title: result.title
      });
      setFileActionSuccess(`Google Doc created: "${result.title}"`);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      console.error('[GoogleWorkspaceModal] Export error:', err);
      setFileActionError(err instanceof Error ? err.message : 'Failed to export to Google Docs');
    } finally {
      if (mountedRef.current) {
        setIsExporting(false);
      }
    }
  };

  // Create new Blank Google Doc
  const handleCreateNewDoc = async () => {
    setIsCreatingDoc(true);
    setFileActionError(null);
    setCreatedDocLink(null);
    try {
      const doc = await createGoogleDoc(newDocTitle.trim() || 'Philosophical Manuscript Draft');
      if (!mountedRef.current) return;
      const webViewLink = `https://docs.google.com/document/d/${doc.documentId}/edit`;
      setCreatedDocLink({
        id: doc.documentId,
        url: webViewLink,
        title: doc.title || newDocTitle
      });
      setFileActionSuccess(`Created Google Doc: "${doc.title || newDocTitle}"`);
      if (hasToken) fetchFiles();
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      console.error('[GoogleWorkspaceModal] Create Doc error:', err);
      setFileActionError(err instanceof Error ? err.message : 'Failed to create Google Doc');
    } finally {
      if (mountedRef.current) {
        setIsCreatingDoc(false);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Google Workspace Hub: Drive and Docs"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0d1015]/80 backdrop-blur-md animate-in fade-in duration-200"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-4xl max-h-[92vh] bg-[#181c24]/95 border border-[#b4c0d0]/22 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.62)] flex flex-col overflow-hidden text-[#e6ecf5]"
        >
          {/* Header */}
          <header className="px-6 py-4 bg-[#1b2029]/90 border-b border-[#b4c0d0]/14 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#242b37] border border-[#b4c0d0]/28 flex items-center justify-center text-[#cbd5e1]">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-sans font-semibold text-base text-[#e6ecf5] flex items-center gap-2">
                  <span>Google Workspace Integration</span>
                  <span className="font-sans text-[11px] font-medium text-[#cbd5e1] px-2 py-0.5 rounded bg-[#242b37] border border-[#b4c0d0]/20">
                    Drive & Docs
                  </span>
                </h2>
                <p className="text-xs text-[#9aa6b8] mt-0.5">
                  Browse Google Drive, import Google Docs into the library, and export philosophical research dossiers.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {user && (
                <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#242b37] border border-[#b4c0d0]/18 text-xs">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-5 h-5 rounded-full"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-[#2c3442] text-[10px] flex items-center justify-center font-bold text-[#e6ecf5]">
                      {(user.displayName || user.email || 'U')[0].toUpperCase()}
                    </div>
                  )}
                  <span className="text-[#cbd5e1] font-medium truncate max-w-[120px]">
                    {user.displayName || user.email}
                  </span>
                  <button
                    onClick={handleLogout}
                    title="Sign Out"
                    className="text-[#9aa6b8] hover:text-[#e29b9b] ml-1 p-0.5 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] border border-transparent hover:border-[#b4c0d0]/20 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Navigation Tabs */}
          <div className="px-6 py-2.5 bg-[#1b2029]/60 border-b border-[#b4c0d0]/14 flex items-center justify-between gap-4 overflow-x-auto shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('drive')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'drive'
                    ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/32'
                    : 'text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37]'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5 text-[#cbd5e1]" />
                <span>Google Drive Browser</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('export')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'export'
                    ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/32'
                    : 'text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-[#7e97b0]" />
                <span>Export Map to Google Docs</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'create'
                    ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/32'
                    : 'text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37]'
                }`}
              >
                <Plus className="w-3.5 h-3.5 text-[#c89b54]" />
                <span>Create New Google Doc</span>
              </button>
            </div>

            {hasToken && activeTab === 'drive' && (
              <button
                onClick={fetchFiles}
                disabled={isLoadingFiles}
                className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition disabled:opacity-50 cursor-pointer"
                title="Refresh Drive Files"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          {/* Banner Notifications */}
          {fileActionSuccess && (
            <div className="mx-6 mt-3 p-3 rounded-lg bg-[#1e2c26] border border-[#6d9b85]/45 text-[#cfe4d9] text-xs flex items-center justify-between animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#6d9b85] shrink-0" />
                <span>{fileActionSuccess}</span>
              </div>
              <button
                onClick={() => setFileActionSuccess(null)}
                className="text-[#6d9b85] hover:text-[#e6ecf5] text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {fileActionError && (
            <div className="mx-6 mt-3 p-3 rounded-lg bg-[#2a1c1e] border border-[#b85c5c]/45 text-[#e6b3b3] text-xs flex items-center justify-between animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#b85c5c] shrink-0" />
                <span>{fileActionError}</span>
              </div>
              <button
                onClick={() => setFileActionError(null)}
                className="text-[#b85c5c] hover:text-[#e6ecf5] text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Modal Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 overscroll-contain">
            {!hasToken ? (
              /* Signed Out State / Google Sign-in Call to Action */
              <div className="p-8 rounded-2xl bg-[#1b2029] border border-[#b4c0d0]/16 text-center flex flex-col items-center justify-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-[#242b37] border border-[#b4c0d0]/28 flex items-center justify-center text-[#cbd5e1]">
                  <HardDrive className="w-8 h-8" />
                </div>
                <div className="max-w-md space-y-1.5">
                  <h3 className="text-lg font-semibold text-[#e6ecf5]">Connect Google Drive & Google Docs</h3>
                  <p className="text-xs text-[#9aa6b8] leading-relaxed">
                    With your permission, this application connects to Google Drive to browse manuscripts,
                    import Google Docs into your library, and export philosophical research dossiers.
                  </p>
                </div>

                {authError && (
                  <p className="text-xs text-[#e6b3b3] bg-[#2a1c1e] px-3 py-1.5 rounded-lg border border-[#b85c5c]/40">
                    {authError}
                  </p>
                )}

                <div className="pt-2">
                  <GoogleSignInButton
                    onClick={handleLogin}
                    isLoading={isSigningIn}
                    label="Sign in with Google to Connect Workspace"
                  />
                </div>
              </div>
            ) : (
              /* Signed In State */
              <>
                {/* TAB 1: DRIVE BROWSER */}
                {activeTab === 'drive' && (
                  <div className="space-y-4">
                    {/* Search and Filters */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                      {/* Filter Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { id: 'docs', label: 'Google Docs', icon: FileText },
                          { id: 'text', label: 'Markdown & Text', icon: FileCode },
                          { id: 'pdf', label: 'PDFs', icon: File },
                          { id: 'csv', label: 'CSVs', icon: FileSpreadsheet },
                          { id: 'all', label: 'All Files', icon: FolderOpen }
                        ].map((chip) => {
                          const IconComp = chip.icon;
                          const active = filterType === chip.id;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => setFilterType(chip.id as any)}
                              className={`px-2.5 py-1 rounded-md text-xs font-sans transition flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/32 font-medium'
                                  : 'bg-[#1b2029] text-[#9aa6b8] hover:text-[#e6ecf5] border border-[#b4c0d0]/14'
                              }`}
                            >
                              <IconComp className="w-3 h-3" />
                              <span>{chip.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Search Bar */}
                      <div className="relative min-w-[200px]">
                        <Search className="w-3.5 h-3.5 text-[#9aa6b8] absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search Drive files…"
                          className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#1b2029] border border-[#b4c0d0]/18 rounded-lg text-[#e6ecf5] placeholder-[#6b778a] focus:outline-none focus:border-[#b4c0d0]/45 transition"
                        />
                      </div>
                    </div>

                    {/* Files List */}
                    {isLoadingFiles ? (
                      <div className="p-12 text-center text-[#9aa6b8] flex flex-col items-center justify-center space-y-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-[#cbd5e1]" />
                        <span className="text-xs font-sans">Loading Google Drive files…</span>
                      </div>
                    ) : files.length === 0 ? (
                      <div className="p-10 rounded-xl bg-[#1b2029] border border-[#b4c0d0]/16 text-center space-y-2">
                        <FolderOpen className="w-8 h-8 text-[#6b778a] mx-auto" />
                        <p className="text-xs text-[#cbd5e1] font-medium">No files found matching criteria</p>
                        <p className="text-xs text-[#9aa6b8]">
                          Try switching filters or search terms, or create a new philosophical document in Google Docs.
                        </p>
                      </div>
                    ) : (
                      <div className="border border-[#b4c0d0]/16 rounded-xl overflow-hidden divide-y divide-[#b4c0d0]/12 bg-[#1b2029]">
                        {files.map((file) => {
                          const isDoc = file.mimeType === GOOGLE_DOCS_MIME;
                          const isIngesting = ingestingFileId === file.id;

                          return (
                            <div
                              key={file.id}
                              className="p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-[#242b37]/60 transition group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                    isDoc
                                      ? 'bg-[#222b36] text-[#7e97b0] border-[#7e97b0]/40'
                                      : 'bg-[#242b37] text-[#cbd5e1] border-[#b4c0d0]/20'
                                  }`}
                                >
                                  {isDoc ? <FileText className="w-4 h-4" /> : <File className="w-4 h-4" />}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-[#e6ecf5] truncate group-hover:text-white transition">
                                      {file.name}
                                    </span>
                                    {isDoc && (
                                      <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-[#222b36] text-[#cbd5e1] border border-[#7e97b0]/30">
                                        Google Doc
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-sans text-[#9aa6b8] flex items-center gap-2 mt-0.5 tabular-nums">
                                    {file.modifiedTime && (
                                      <span>
                                        Modified: {new Date(file.modifiedTime).toLocaleDateString()}
                                      </span>
                                    )}
                                    {file.size && (
                                      <span>• {(parseInt(file.size, 10) / 1024).toFixed(1)} KB</span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                                {/* Import Action */}
                                <button
                                  type="button"
                                  onClick={() => handleIngestDriveFile(file)}
                                  disabled={isIngesting}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#cfe4d9] bg-[#1e2c26] hover:bg-[#263830] border border-[#6d9b85]/45 flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                                  title="Import document content into the knowledge map"
                                >
                                  {isIngesting ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5" />
                                  )}
                                  <span>{isIngesting ? 'Importing…' : 'Import to Map'}</span>
                                </button>

                                {/* Open Link */}
                                {(() => {
                                  const safeDriveHref = sanitizeExternalUrl(file.webViewLink);
                                  return safeDriveHref ? (
                                    <a
                                      href={safeDriveHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition"
                                      title="Open in Google Drive / Docs"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  ) : null;
                                })()}

                                {/* Delete / Trash Button */}
                                <button
                                  type="button"
                                  onClick={() => setFileToDelete(file)}
                                  className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e29b9b] hover:bg-[#2a1c1e] transition cursor-pointer"
                                  title="Move file to Google Drive trash"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: EXPORT KNOWLEDGE GRAPH TO GOOGLE DOCS */}
                {activeTab === 'export' && (
                  <div className="space-y-5">
                    <div className="p-4 rounded-xl bg-[#1b2029] border border-[#b4c0d0]/16 space-y-3">
                      <h4 className="text-xs font-semibold text-[#e6ecf5] flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#7e97b0]" />
                        <span>Export Research Dossier to Google Docs</span>
                      </h4>
                      <p className="text-xs text-[#9aa6b8]">
                        Generates a new Google Doc in your Google Drive containing structured sections,
                        definitions, verbatim passages, and philosophical connections.
                      </p>

                      <div className="space-y-1.5 pt-2">
                        <label className="text-xs font-medium text-[#cbd5e1] block">Document Title</label>
                        <input
                          type="text"
                          value={exportTitle}
                          onChange={(e) => setExportTitle(e.target.value)}
                          placeholder="e.g. Nihiltheism Research Dossier"
                          className="w-full px-3 py-2 text-xs bg-[#12151a] border border-[#b4c0d0]/18 rounded-lg text-[#e6ecf5] placeholder-[#6b778a] focus:outline-none focus:border-[#b4c0d0]/45"
                        />
                      </div>

                      <div className="space-y-1.5 pt-2">
                        <label className="text-xs font-medium text-[#cbd5e1] block">Export Scope</label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {[
                            {
                              id: 'all',
                              title: 'Complete Map',
                              desc: 'All library notes and imported works'
                            },
                            {
                              id: 'ingested',
                              title: 'Imported Library Only',
                              desc: 'Only uploaded documents and notes'
                            },
                            {
                              id: 'selected',
                              title: 'Selected Note Dossier',
                              desc: selectedNode ? `Focus: "${selectedNode.title}"` : 'Select a note on the map first'
                            }
                          ].map((option) => (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => setExportScope(option.id as any)}
                              disabled={option.id === 'selected' && !selectedNode}
                              className={`p-3 rounded-lg text-left border transition text-xs cursor-pointer ${
                                exportScope === option.id
                                  ? 'bg-[#2c3442] text-[#e6ecf5] border-[#b4c0d0]/38'
                                  : 'bg-[#12151a] text-[#9aa6b8] border-[#b4c0d0]/14 hover:text-[#e6ecf5]'
                              } disabled:opacity-40`}
                            >
                              <div className="font-semibold text-[#e6ecf5]">{option.title}</div>
                              <div className="text-[11px] text-[#9aa6b8] mt-1">{option.desc}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={handleExportToGoogleDoc}
                          disabled={isExporting}
                          className="px-4 py-2 rounded-lg text-xs font-semibold text-[#e6ecf5] bg-[#2c3442] hover:bg-[#364052] border border-[#b4c0d0]/35 flex items-center gap-2 active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                          {isExporting ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                          <span>{isExporting ? 'Creating Google Doc…' : 'Export to Google Docs'}</span>
                        </button>

                        {(() => {
                          const safeExportHref = exportedDocLink ? sanitizeExternalUrl(exportedDocLink.url) : null;
                          return exportedDocLink && safeExportHref ? (
                            <a
                              href={safeExportHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#cfe4d9] bg-[#1e2c26] border border-[#6d9b85]/45 flex items-center gap-1.5 hover:bg-[#263830] transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open "{exportedDocLink.title}" in Docs</span>
                            </a>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: CREATE NEW GOOGLE DOC */}
                {activeTab === 'create' && (
                  <div className="p-4 rounded-xl bg-[#1b2029] border border-[#b4c0d0]/16 space-y-4">
                    <h4 className="text-xs font-semibold text-[#e6ecf5] flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[#c89b54]" />
                      <span>Create New Google Doc in Google Drive</span>
                    </h4>
                    <p className="text-xs text-[#9aa6b8]">
                      Initialize a new research draft or chapter manuscript in Google Docs. Once created, you
                      can write your philosophical notes and import them back into this map at any time.
                    </p>

                    <div className="space-y-1.5 pt-1">
                      <label className="text-xs font-medium text-[#cbd5e1] block">Manuscript Title</label>
                      <input
                        type="text"
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        placeholder="e.g. Chapter 18: The Trans-Nihiltheistic Turn"
                        className="w-full px-3 py-2 text-xs bg-[#12151a] border border-[#b4c0d0]/18 rounded-lg text-[#e6ecf5] placeholder-[#6b778a] focus:outline-none focus:border-[#b4c0d0]/45"
                      />
                    </div>

                    <div className="pt-2 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={handleCreateNewDoc}
                        disabled={isCreatingDoc}
                        className="px-4 py-2 rounded-lg text-xs font-semibold text-[#e6ecf5] bg-[#2c3442] hover:bg-[#364052] border border-[#b4c0d0]/35 flex items-center gap-2 active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isCreatingDoc ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>{isCreatingDoc ? 'Creating Doc…' : 'Create Google Doc'}</span>
                      </button>

                      {(() => {
                        const safeCreatedHref = createdDocLink ? sanitizeExternalUrl(createdDocLink.url) : null;
                        return createdDocLink && safeCreatedHref ? (
                          <a
                            href={safeCreatedHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#ead4ac] bg-[#2b2419] border border-[#c89b54]/45 flex items-center gap-1.5 hover:bg-[#362d1f] transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open "{createdDocLink.title}" in Docs</span>
                          </a>
                        ) : null;
                      })()}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mandatory User Confirmation Modal for Destructive Delete (Invariant per Workspace Skill) */}
      <ConfirmModal
        isOpen={Boolean(fileToDelete)}
        title="Move File to Google Drive Trash?"
        message={`Are you sure you want to move "${fileToDelete?.name}" to your Google Drive trash? You can restore it later from your Google Drive Trash folder.`}
        itemDetails={fileToDelete ? [`${fileToDelete.name} (${fileToDelete.mimeType})`] : []}
        confirmLabel="Move to Trash"
        confirmVariant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setFileToDelete(null)}
      />
    </>
  );
};
