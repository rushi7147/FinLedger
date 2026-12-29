import { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Smartphone,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCurrency, paiseToInputValue } from '../utils/formatters';
import {
  GENERIC_ANDROID_UPI_INTENT,
  GENERIC_UPI_SCHEME_URI,
  prefersAndroidIntentSyntax,
} from '../utils/upiIntent';

export default function UpiPaymentModal({
  isOpen,
  onClose,
  initialMerchant = null,
  linkedTransaction = null,
  onPaymentUpdated,
}) {
  const { toast } = useToast();
  const [merchants, setMerchants] = useState([]);
  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);

  const [form, setForm] = useState({
    merchantId: '',
    merchantName: '',
    amount: '',
    description: '',
    createExpenseIfMissing: false,
    categoryId: '',
    walletId: '',
  });

  const [attemptData, setAttemptData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setAttemptData(null);
    setIdempotencyKey(`upi-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

    Promise.all([api.get('/merchants'), api.get('/categories?type=EXPENSE'), api.get('/wallets')])
      .then(([mRes, cRes, wRes]) => {
        setMerchants(mRes.data.merchants || []);
        const cats = cRes.data.categories || [];
        const wals = wRes.data.wallets || [];
        setCategories(cats);
        setWallets(wals);

        setForm({
          merchantId: initialMerchant?.id || linkedTransaction?.merchantId || '',
          merchantName: initialMerchant?.name || linkedTransaction?.merchantName || linkedTransaction?.merchant?.name || '',
          amount: linkedTransaction?.amountPaise ? paiseToInputValue(linkedTransaction.amountPaise) : '',
          description: linkedTransaction?.description || (initialMerchant ? `Payment to ${initialMerchant.name}` : ''),
          createExpenseIfMissing: !linkedTransaction,
          categoryId: cats[0]?.id || '',
          walletId: wals[0]?.id || '',
        });
      })
      .catch(() => toast('Failed to load payment options', 'error'));
  }, [isOpen, initialMerchant, linkedTransaction, toast]);

  const handleMerchantSelect = (merchantId) => {
    const m = merchants.find((x) => x.id === merchantId);
    if (!m) {
      setForm((prev) => ({ ...prev, merchantId: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      merchantId: m.id,
      merchantName: m.name,
      description: prev.description || `Payment to ${m.name}`,
    }));
  };

  const handleInitiate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/payments/initiate', {
        transactionId: linkedTransaction?.id || null,
        merchantId: form.merchantId || null,
        merchantName: form.merchantName,
        amount: Number(form.amount),
        description: form.description,
        upiApp: 'OTHER',
        idempotencyKey,
        createExpenseIfMissing: !linkedTransaction && form.createExpenseIfMissing,
        categoryId: form.categoryId || null,
        walletId: form.walletId || null,
      });

      setAttemptData({
        paymentAttempt: data.paymentAttempt,
        requiresRecipientDetails: Boolean(data.requiresRecipientDetails),
        androidIntentUri: data.androidIntentUri || GENERIC_ANDROID_UPI_INTENT,
        fallbackSchemeUri: data.fallbackSchemeUri || GENERIC_UPI_SCHEME_URI,
      });
      onPaymentUpdated?.();
      toast('Pending expense payment recorded.');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to record payment attempt', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkStatus = async (status) => {
    if (!attemptData) return;
    setLoading(true);
    try {
      const { data } = await api.post(`/payments/${attemptData.paymentAttempt.id}/status`, {
        status,
        reason: `Marked ${status.toLowerCase()} by user`,
      });
      setAttemptData((prev) => ({ ...prev, paymentAttempt: data.paymentAttempt }));
      onPaymentUpdated?.();
      toast(`Payment status updated to ${status}.`, 'info');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update status', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Personal UPI Expense Tracking"
      subtitle="Save and update UPI transaction outcomes without storing UPI IDs"
      maxWidth="max-w-lg"
    >
      {!attemptData ? (
        <form onSubmit={handleInitiate} className="space-y-4">
          {merchants.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Select Saved Merchant
              </label>
              <select
                value={form.merchantId}
                onChange={(e) => handleMerchantSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">-- Enter custom merchant name --</option>
                {merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}{m.categoryHint ? ` (${m.categoryHint})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Merchant Name *
              </label>
              <input
                type="text"
                required
                value={form.merchantName}
                onChange={(e) => setForm({ ...form, merchantName: e.target.value })}
                placeholder="e.g., Reliance Store"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Amount (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Description *
            </label>
            <input
              type="text"
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Expense description"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {!linkedTransaction && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.createExpenseIfMissing}
                  onChange={(e) => setForm({ ...form, createExpenseIfMissing: e.target.checked })}
                />
                Create a Pending Expense record linked to this attempt
              </label>

              {form.createExpenseIfMissing && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.walletId}
                    onChange={(e) => setForm({ ...form, walletId: e.target.value })}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a] disabled:opacity-60"
            >
              <Smartphone className="w-4 h-4" />
              {loading ? 'Saving...' : 'Pay UPI'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {attemptData.paymentAttempt.merchantName}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Ref: <span className="font-mono font-medium">{attemptData.paymentAttempt.trRef}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(attemptData.paymentAttempt.amountPaise)}
              </p>
              <div className="mt-1">
                <StatusBadge status={attemptData.paymentAttempt.status} />
              </div>
            </div>
          </div>

          {!attemptData.paymentAttempt.upiUri && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>App Launch Only (No Merchant UPI ID):</strong> A merchant-directed payment cannot be pre-addressed from the merchant name alone. Opening the UPI chooser launches your UPI app without pre-filling a merchant payee.
              </span>
            </div>
          )}

          <div className="space-y-2">
            <a
              href={
                prefersAndroidIntentSyntax()
                  ? attemptData.androidIntentUri || GENERIC_ANDROID_UPI_INTENT
                  : attemptData.fallbackSchemeUri || attemptData.paymentAttempt.upiUri || GENERIC_UPI_SCHEME_URI
              }
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E3A5F] text-white text-sm font-medium hover:bg-[#162d4a]"
            >
              <Smartphone className="w-4 h-4" />
              Open Android UPI App Chooser
            </a>
            <a
              href={attemptData.fallbackSchemeUri || attemptData.paymentAttempt.upiUri || GENERIC_UPI_SCHEME_URI}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Fallback: Open via standard upi://pay link
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap gap-2">
              {['PENDING', 'UNVERIFIED'].includes(attemptData.paymentAttempt.status) && (
                <>
                  <button
                    type="button"
                    onClick={() => handleMarkStatus('UNVERIFIED')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white"
                  >
                    Paid (Unverified)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkStatus('COMPLETED')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Succeeded
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkStatus('FAILED')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Failed
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkStatus('CANCELLED')}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-700"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
