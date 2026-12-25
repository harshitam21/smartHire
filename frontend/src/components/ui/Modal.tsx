import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export default function Modal({
  open,
  onClose,
  title,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div
        className={`bg-white rounded-3xl ${maxWidthClass} w-full p-6 sm:p-7 space-y-5 shadow-2xl max-h-[88vh] overflow-y-auto`}
      >
        {(title || onClose) && (
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            {title ? <h2 className="text-xl font-bold text-slate-900">{title}</h2> : <span />}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
