import { X } from 'lucide-react';
import { useEffect } from 'react';
import { Sidebar } from './sidebar';

export interface MobileNavProps {
  open: boolean;
  onClose: () => void;
}

export function MobileNav({ open, onClose }: MobileNavProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex lg:hidden">
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-ink/40"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        className="relative z-10 flex h-full"
      >
        <Sidebar onNavigate={onClose} />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="ml-2 mt-3 flex h-9 w-9 items-center justify-center rounded-lg bg-surface text-ink shadow-subtle"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
