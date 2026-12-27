import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Ban,
  AlertTriangle,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/formatters';

export default function UpiResultModal({
  paymentAttemptId,
  unavailable = false,
  unsupportedDevice = false,
  requiresRecipientDetails = false,
  onClose,
  onUpdated,
}) {
  const { toast } = useToast();
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const fetchStatus = useCallback(async () => {
    if (!paymentAttemptId) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/payments/${paymentAttemptId}`);
      setAttempt(data.paymentAttempt);
    } catch {
      toast('Could not load transaction details', 'error');
    } finally {
      setLoading(false);
    }
  }, [paymentAttemptId, toast]);

  useEffect(() => {
    if (paymentAttemptId) {
      fetchStatus();
    }
  }, [paymentAttemptId, fetchStatus]);

  const handleSetResult = async (status) => {
    if (!attempt || updating) return;
    setUpdating(true);
    try {
      const { data } = await api.post(`/payments/${attempt.id}/status`, {
        status,
        reason:
          status === 'FAILED'
            ? 'Payment failed'
            : status === 'CANCELLED'
            ? 'Payment cancelled'
            : undefined,
      });
      setAttempt(data.paymentAttempt);
      sessionStorage.removeItem('finledger_active_upi_tx');
      onUpdated?.();

      if (status === 'COMPLETED') {
        toast('Transaction saved as Paid.');
      } else if (status === 'UNVERIFIED') {
        toast('Transaction saved as Paid (Unverified).');
      } else if (status === 'FAILED') {
        toast('Transaction marked as Failed.', 'info');
      } else {
        toast('Transaction marked as Cancelled.', 'info');
      }
      onClose();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update transaction status', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleCloseKeepPending = () => {
    sessionStorage.removeItem('finledger_active_upi_tx');
    onUpdated?.();
    onClose();
  };

  if (!paymentAttemptId) return null;

  return (
    <Modal
      isOpen
      onClose={handleCloseKeepPending}
      title="Confirm UPI Payment"
      subtitle={attempt ? `Ref: ${attempt.trRef}` : 'Loading transaction...'}
      maxWidth="max-w-md"
    >
      {loading && !attempt ? (
        <div className="py-8 text-center text-sm text-slate-500">Loading transaction details...</div>
      ) : !attempt ? (
        <div className="py-6 text-center text-sm text-red-600">Transaction record not found.</div>
      ) : (
        <div className="space-y-4">
          {/* Preserved Pending Transaction Summary */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {attempt.merchantName}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{attempt.description}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(attempt.amountPaise)}
              </p>
              <div className="mt-1">
                <StatusBadge status={attempt.status} />
              </div>
            </div>
          </div>

          {unsupportedDevice && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <p>
                Direct UPI app launching requires a compatible Android mobile device. Your transaction is saved as <strong>Pending</strong>.
              </p>
            </div>
          )}

          {!unsupportedDevice && (requiresRecipientDetails || !attempt.upiUri) && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <p>
                A direct merchant-directed UPI payment cannot be prepared using the merchant name alone because no valid recipient UPI ID is configured. No invalid payment link was generated. If you paid manually in your UPI app, confirm the result below.
              </p>
            </div>
          )}

          {!unsupportedDevice && unavailable && attempt.upiUri && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p>
                  No compatible UPI application opened automatically. Tap below on Android to open your installed UPI apps (Google Pay, PhonePe, Paytm, BHIM).
                </p>
              </div>
              <a
                href={attempt.upiUri}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700"
              >
                <Smartphone className="w-4 h-4" />
                Open UPI App Chooser
              </a>
            </div>
          )}

          {!unsupportedDevice && !unavailable && attempt.upiUri && attempt.status === 'PENDING' && (
            <a
              href={attempt.upiUri}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#1E3A5F] text-[#1E3A5F] dark:text-blue-400 dark:border-blue-500 text-xs font-medium hover:bg-blue-50 dark:hover:bg-blue-950/30"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Open UPI App Chooser Again
            </a>
          )}

          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
            <span>
              Returning from a UPI app does not verify payment. Select the outcome below to save this transaction.
            </span>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={updating}
              onClick={() => handleSetResult('UNVERIFIED')}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E3A5F] text-white text-sm font-medium hover:bg-[#162d4a] disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {updating ? 'Saving...' : 'Paid (Unverified)'}
            </button>

            <button
              type="button"
              disabled={updating}
              onClick={() => handleSetResult('COMPLETED')}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Payment Succeeded (Confirmed by Me)
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={updating}
                onClick={() => handleSetResult('FAILED')}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium disabled:opacity-60"
              >
                <XCircle className="w-3.5 h-3.5" />
                Payment Failed
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => handleSetResult('CANCELLED')}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium disabled:opacity-60"
              >
                <Ban className="w-3.5 h-3.5" />
                Cancelled
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleCloseKeepPending}
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              Keep as Pending
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
