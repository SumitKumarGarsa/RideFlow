import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useRiderStore } from '../../context/RiderStoreContext';

export default function ToastHost() {
  const { toasts, dismissToast } = useRiderStore();

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[1200] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none">
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const Icon =
            t.tone === 'transit'
              ? CheckCircle2
              : t.tone === 'danger'
              ? AlertCircle
              : Info;
          const iconColor =
            t.tone === 'transit'
              ? 'text-transit'
              : t.tone === 'danger'
              ? 'text-danger'
              : t.tone === 'signal'
              ? 'text-signal-dot'
              : 'text-[var(--ink-soft)]';

          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl rf-panel shadow-sheet text-[13px] font-medium"
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
              <span className="flex-1 text-[var(--ink)]">{t.message}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] p-0.5 rounded"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
