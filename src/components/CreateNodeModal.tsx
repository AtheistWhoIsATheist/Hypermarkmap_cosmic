import React, { useState, useEffect, useRef } from 'react';
import { PlusCircle, X, Sparkles, Layers, Link as LinkIcon, AlertCircle } from 'lucide-react';
import type { EpistemicTopologyNode } from '../types';

export interface CreateNodeFormData {
  title: string;
  category: 'concept' | 'baseline' | 'supernode' | 'tension' | 'unresolved';
  description: string;
  parentId?: string;
}

export interface CreateNodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateNodeFormData) => void;
  availableNodes: Array<{ id: string; title: string }>;
  defaultParentId?: string;
}

const CATEGORY_OPTIONS: Array<{
  id: CreateNodeFormData['category'];
  name: string;
  color: string;
  accentBg: string;
  borderColor: string;
}> = [
  {
    id: 'concept',
    name: 'Core Concept',
    color: '#cbd5e1',
    accentBg: 'bg-[#2c3442] text-[#e6ecf5]',
    borderColor: 'border-[#b4c0d0]/35'
  },
  {
    id: 'baseline',
    name: 'Foundational Principle',
    color: '#7e97b0',
    accentBg: 'bg-[#222b36] text-[#d5e1ee]',
    borderColor: 'border-[#7e97b0]/45'
  },
  {
    id: 'supernode',
    name: 'Source Document',
    color: '#6d9b85',
    accentBg: 'bg-[#1e2c26] text-[#cfe4d9]',
    borderColor: 'border-[#6d9b85]/45'
  },
  {
    id: 'tension',
    name: 'Philosophical Tension',
    color: '#b85c5c',
    accentBg: 'bg-[#2c1f21] text-[#e6b3b3]',
    borderColor: 'border-[#b85c5c]/45'
  },
  {
    id: 'unresolved',
    name: 'Open Question',
    color: '#c89b54',
    accentBg: 'bg-[#2b2419] text-[#ead4ac]',
    borderColor: 'border-[#c89b54]/45'
  }
];

export const CreateNodeModal: React.FC<CreateNodeModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  availableNodes,
  defaultParentId
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CreateNodeFormData['category']>('concept');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string>(defaultParentId || '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setCategory('concept');
      setDescription('');
      setParentId(defaultParentId || '');
      setErrorMessage(null);
      const focusTimer = setTimeout(() => {
        titleInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(focusTimer);
    }
  }, [isOpen, defaultParentId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage('Please enter a note title.');
      titleInputRef.current?.focus();
      return;
    }

    onSubmit({
      title: trimmedTitle,
      category,
      description: description.trim(),
      parentId: parentId || undefined
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-node-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1015]/80 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#181c24] border border-[#b4c0d0]/22 rounded-2xl shadow-[0_18px_52px_rgba(0,0,0,0.6)] p-6 text-[#e6ecf5] flex flex-col space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-[#b4c0d0]/14">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#242b37] border border-[#b4c0d0]/28 text-[#cbd5e1] flex items-center justify-center shrink-0">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 id="create-node-modal-title" className="font-sans font-semibold text-base text-[#e6ecf5]">
                New Philosophical Note
              </h3>
              <p className="text-xs text-[#9aa6b8] mt-0.5">
                Add a concept, work, or question directly onto the map
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition cursor-pointer"
            aria-label="Dismiss modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Note Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#cbd5e1] flex items-center justify-between">
              <span>Title *</span>
              {errorMessage && (
                <span className="text-[11px] text-[#e29b9b] flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errorMessage}
                </span>
              )}
            </label>
            <input
              ref={titleInputRef}
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="e.g. Apophatic Horizon of Consciousness"
              className={`w-full px-3 py-2 rounded-xl text-sm text-[#e6ecf5] placeholder-[#6b778a] bg-[#1b2029] border transition outline-none ${
                errorMessage
                  ? 'border-[#b85c5c] focus:ring-1 focus:ring-[#b85c5c]'
                  : 'border-[#b4c0d0]/18 focus:border-[#b4c0d0]/45'
              }`}
            />
          </div>

          {/* Note Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#9aa6b8]" />
              Note Role
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id)}
                  className={`p-2 rounded-xl border text-xs font-sans transition text-left flex items-center gap-2 cursor-pointer ${
                    category === opt.id
                      ? `${opt.accentBg} ${opt.borderColor} font-semibold shadow-sm`
                      : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5] hover:border-[#b4c0d0]/28'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: opt.color }}
                  />
                  <span className="truncate">{opt.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Parent Link */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-[#9aa6b8]" />
              Connect to Parent Note (Optional)
            </label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs font-sans text-[#e6ecf5] bg-[#1b2029] border border-[#b4c0d0]/18 focus:border-[#b4c0d0]/45 outline-none transition cursor-pointer"
            >
              <option value="">None (Unlinked Note)</option>
              {availableNodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title}
                </option>
              ))}
            </select>
          </div>

          {/* Notes / Summary */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#cbd5e1]">
              Primary Passage or Summary
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write a concise thesis, quotation, or philosophical note…"
              className="w-full px-3 py-2 rounded-xl text-xs text-[#e6ecf5] placeholder-[#6b778a] bg-[#1b2029] border border-[#b4c0d0]/18 focus:border-[#b4c0d0]/45 outline-none transition resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#b4c0d0]/14">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[#cbd5e1] hover:text-[#e6ecf5] bg-[#1b2029] hover:bg-[#242b37] border border-[#b4c0d0]/18 transition cursor-pointer active:scale-95"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[#e6ecf5] bg-[#2c3442] hover:bg-[#364052] border border-[#b4c0d0]/35 transition cursor-pointer active:scale-95 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Create Note</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
