import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, X, RefreshCw, CheckCircle2 } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  itemDetails?: string[];
  confirmLabel?: string;
  confirmVariant?: 'danger' | 'warning' | 'primary';
  icon?: React.ReactNode;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  itemDetails,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  icon,
  isLoading = false,
  onConfirm,
  onCancel
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && !isLoading) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const variantStyles = {
    danger: {
      border: 'border-[#b85c5c]/40',
      shadow: 'shadow-[0_18px_48px_rgba(0,0,0,0.58)]',
      iconBg: 'bg-[#2a1c1e] border-[#b85c5c]/45 text-[#e29b9b]',
      title: 'text-[#e6ecf5]',
      btn: 'bg-[#944747] hover:bg-[#a85252] text-[#f8fafc] border border-[#b85c5c]/50'
    },
    warning: {
      border: 'border-[#c89b54]/40',
      shadow: 'shadow-[0_18px_48px_rgba(0,0,0,0.58)]',
      iconBg: 'bg-[#262118] border-[#c89b54]/45 text-[#e8cf9d]',
      title: 'text-[#e6ecf5]',
      btn: 'bg-[#9e7a40] hover:bg-[#b28a49] text-[#f8fafc] border border-[#c89b54]/50'
    },
    primary: {
      border: 'border-[#b4c0d0]/28',
      shadow: 'shadow-[0_18px_48px_rgba(0,0,0,0.58)]',
      iconBg: 'bg-[#242b37] border-[#b4c0d0]/30 text-[#cbd5e1]',
      title: 'text-[#e6ecf5]',
      btn: 'bg-[#2c3442] hover:bg-[#364052] text-[#e6ecf5] border border-[#b4c0d0]/35'
    }
  }[confirmVariant];

  const defaultIcon = icon || (
    confirmVariant === 'danger' ? (
      <Trash2 className="w-5 h-5" />
    ) : confirmVariant === 'warning' ? (
      <AlertTriangle className="w-5 h-5" />
    ) : (
      <RefreshCw className="w-5 h-5" />
    )
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1015]/80 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md bg-[#181c24] border ${variantStyles.border} rounded-2xl ${variantStyles.shadow} p-5 text-[#e6ecf5] flex flex-col space-y-4`}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${variantStyles.iconBg}`}>
              {defaultIcon}
            </div>
            <div>
              <h3 id="confirm-modal-title" className={`font-sans font-semibold text-base ${variantStyles.title}`}>
                {title}
              </h3>
              <p className="text-xs text-[#9aa6b8] mt-0.5">Please confirm before continuing</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="p-1 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition cursor-pointer"
            aria-label="Dismiss confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#c5d0df] leading-relaxed font-sans">{message}</p>

        {itemDetails && itemDetails.length > 0 && (
          <div className="p-3 rounded-xl bg-[#1b2029] border border-[#b4c0d0]/16 max-h-32 overflow-y-auto space-y-1 custom-scrollbar">
            {itemDetails.map((item, idx) => (
              <div key={idx} className="text-xs font-sans text-[#c5d0df] flex items-center gap-2 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7e97b0] shrink-0" />
                <span className="truncate">{item}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#b4c0d0]/14">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-[#cbd5e1] hover:text-[#e6ecf5] bg-[#1b2029] hover:bg-[#242b37] border border-[#b4c0d0]/18 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer ${variantStyles.btn}`}
          >
            {isLoading ? (
              <span className="animate-spin mr-1">◌</span>
            ) : null}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
