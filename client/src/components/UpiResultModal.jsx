import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Ban,
  AlertTriangle,
  ShieldAlert,
  Smartphone,
  ExternalLink,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/formatters';
import { GENERIC_ANDROID_UPI_INTENT, GENERIC_UPI_SCHEME_URI } from '../utils/upiIntent';

export default function UpiResultModal({
  paymentAttemptId = null,
  idempotencyKey = null,
  unavailable = false,
  unsupportedDevice = false,
  requiresRecipientDetails = false,
  launchMode = 'GENERIC_CHOOSER',
  androidIntentUri = null,
  fallbackSchemeUri = null,
  optimisticSummary = null,
  onClose,
  onUpdated,
}) {
  const { toast } = useToast();
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [serverUrls, setServerUrls] = useState({ intent: null, scheme: null });

  const fetchStatus = useCallback(async () => {
    if (!paymentAttemptId && !idempotencyKey) return;
    setLoading(true);
    try {
      const endpoint = paymentAttemptId
        ? `/payments/${paymentAttemptId}`
        : `/payments/by-idempotency/${encodeURIComponent(idempotencyKey)}`;
      const { data } = await api.get(endpoint);
      setAttempt(data.paymentAttempt);
      setServerUrls({
        intent: data.androidIntentUri || null,
        scheme: data.fallbackSchemeUri || null,
      });
    } catch {
      // Wait briefly if keepalive POST is still completing in background
      if (!paymentAttemptId && idempotencyKey) {
        setTimeout(async () => {
          try {
            const { data } = await api.get(`/payments/by-idempotency/${encodeURIComponent(idempotencyKey)}`);
            setAttempt(data.paymentAttempt);
            setServerUrls({
              intent: data.androidIntentUri || null,
              scheme: data.fallbackSchemeUri || null,
            });
          } catch {
            // Keep optimistic summary visible; user can still retry fetch
          } finally {
            setLoading(false);
          }
        }, 700);
        return;
      }
      toast('Could not load transaction details', 'error');
    }
    setLoading(false);
  }, [paymentAttemptId, idempotencyKey, toast]);

  useEffect(() => {
    if (paymentAttemptId || idempotencyKey) {
      fetchStatus();
    }
  }, [paymentAttemptId, idempotencyKey, fetchStatus]);

  const handleSetResult = async (status) => {
    if (updating) return;
    let targetId = attempt?.id || paymentAttemptId;
    if (!targetId && idempotencyKey) {
      try {
        const { data } = await api.get(`/payments/by-idempotency/${encodeURIComponent(idempotencyKey)}`);
        targetId = data.paymentAttempt?.id;
        setAttempt(data.paymentAttempt);
      } catch {
        toast('Still saving pending transaction, please tap again in a second.', 'info');
        return;
      }
    }
    if (!targetId) return;

    setUpdating(true);
    try {
      const { data } = await api.post(`/payments/${targetId}/status`, {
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

  if (!paymentAttemptId && !idempotencyKey) return null;

  const displayTx = attempt || optimisticSummary;
  const effectiveIntentUrl =
    serverUrls.intent || androidIntentUri || GENERIC_ANDROID_UPI_INTENT;
  const effectiveSchemeUrl =
    serverUrls.scheme || fallbackSchemeUri || attempt?.upiUri || GENERIC_UPI_SCHEME_URI;
  const isMerchantAddressed =
    Boolean(attempt?.upiUri) || (!requiresRecipientDetails && launchMode === 'MERCHANT_ADDRESSED');

  return (
    <Modal
      isOpen
      onClose={handleCloseKeepPending}
      title="Confirm UPI Payment"
      subtitle={displayTx?.trRef ? `Ref: ${displayTx.trRef}` : 'Saving pending transaction...'}
      maxWidth="max-w-md"
    >
      {!displayTx && loading ? (
        <div className="py-8 text-center text-sm text-slate-500">Loading transaction details...</div>
      ) : !displayTx ? (
        <div className="py-6 text-center text-sm text-red-600">Transaction record not found.</div>
      ) : (
        <div className="space-y-4">
          {/* Preserved Pending Transaction Summary */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {displayTx.merchantName}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{displayTx.description}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(displayTx.amountPaise)}
              </p>
              <div className="mt-1">
                <StatusBadge status={displayTx.status || 'PENDING'} />
              </div>
            </div>
          </div>

          {unsupportedDevice && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <p>
                Direct UPI app launching requires a compatible Android mobile browser. Your transaction is saved as <strong>Pending</strong>.
              </p>
            </div>
          )}

          {!unsupportedDevice && unavailable && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p>
                  No compatible UPI application opened automatically. If UPI apps (Google Pay, PhonePe, Paytm, BHIM) are installed on this phone, tap a direct launcher below.
                </p>
              </div>
            </div>
          )}

          {!isMerchantAddressed && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <p>
                <strong>App Launch Only (No Merchant UPI ID):</strong> A merchant-directed UPI payment cannot be pre-addressed from the merchant name alone because no valid recipient UPI ID is configured. Opening the UPI app chooser only opens your UPI app — pay the merchant there, then confirm the result below.
              </p>
            </div>
          )}

          {!unsupportedDevice && (
            <div className="space-y-2">
              <a
                href={effectiveIntentUrl}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#1E3A5F] dark:text-blue-400 dark:border-blue-500 text-xs font-semibold hover:bg-[#1E3A5F]/10"
              >
                <Smartphone className="w-4 h-4" />
                Open Android UPI App Chooser
              </a>
              <a
                href={effectiveSchemeUrl}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Fallback: Open via standard upi://pay link
              </a>
            </div>
          )}

          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
            <span>
              Returning from a UPI app does not confirm payment. Choose the actual outcome below to save or update this expense.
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
