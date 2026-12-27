import { useEffect } from 'react';
import { History, Smartphone, X, ChevronRight } from 'lucide-react';

export default function AddTransactionChoiceModal({ isOpen, onClose, onSelectPrevious, onSelectNewUpi }) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-xl shadow-xl p-5 pb-7 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Add Transaction
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose how you want to record this transaction
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onSelectPrevious}
            className="w-full flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-[#1E3A5F] hover:bg-white dark:hover:bg-slate-800 text-left transition"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#1E3A5F] dark:text-blue-400 shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Previous Transaction
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manual entry for past income or expenses (Cash, UPI, Card, Bank Transfer)
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onSelectNewUpi}
            className="w-full flex items-center justify-between gap-3 p-4 rounded-xl border border-[#1E3A5F]/30 bg-[#1E3A5F]/5 dark:bg-blue-950/30 hover:border-[#1E3A5F] text-left transition"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  New Transaction (Pay UPI)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create a new payment and track UPI payment status safely
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
