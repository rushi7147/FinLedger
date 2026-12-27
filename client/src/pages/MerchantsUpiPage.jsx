import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Smartphone, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';

export default function MerchantsUpiPage({ onLaunchUpi, refreshKey }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [merchants, setMerchants] = useState([]);
  const [payments, setPayments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [merchantModal, setMerchantModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [mForm, setMForm] = useState({ name: '', categoryHint: '', phone: '', notes: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, pRes] = await Promise.all([
        api.get(`/merchants${search ? `?search=${encodeURIComponent(search)}` : ''}`),
        api.get('/payments'),
      ]);
      setMerchants(mRes.data.merchants || []);
      setPayments(pRes.data.payments || []);
    } catch {
      toast('Failed to load merchants and UPI history', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const openAddMerchant = () => {
    setEditing(null);
    setMForm({ name: '', categoryHint: '', phone: '', notes: '' });
    setMerchantModal(true);
  };

  const openEditMerchant = (m) => {
    setEditing(m);
    setMForm({
      name: m.name,
      categoryHint: m.categoryHint || '',
      phone: m.phone || '',
      notes: m.notes || '',
    });
    setMerchantModal(true);
  };

  const saveMerchant = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/merchants/${editing.id}`, mForm);
        toast('Merchant updated.');
      } else {
        await api.post('/merchants', mForm);
        toast('Merchant saved.');
      }
      setMerchantModal(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save merchant', 'error');
    }
  };

  const deleteMerchant = async (id) => {
    if (!window.confirm('Delete this saved merchant?')) return;
    try {
      await api.delete(`/merchants/${id}`);
      toast('Merchant removed.');
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const quickUpdateStatus = async (paymentId, status) => {
    try {
      await api.post(`/payments/${paymentId}/status`, { status });
      toast(`Marked as ${status}.`);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Merchants & UPI</h2>
          <p className="text-xs text-slate-500">
            Manage saved merchants and track personal UPI payment outcomes
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onLaunchUpi({ merchant: null, transaction: null })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-[#1E3A5F] text-[#1E3A5F] dark:text-blue-400 dark:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/30"
          >
            <Smartphone className="w-4 h-4" />
            Track UPI Expense
          </button>
          <button
            onClick={openAddMerchant}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
          >
            <Plus className="w-4 h-4" />
            Add Merchant
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search merchants by name, category, or description..."
          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading merchants...</div>
      ) : merchants.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
          No saved merchants yet. Add a merchant to organize payees and track merchant-wise expenses.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {merchants.map((m) => (
            <div key={m.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{m.name}</h3>
                  {m.categoryHint && (
                    <span className="inline-block mt-1 text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {m.categoryHint}
                    </span>
                  )}
                  {m.notes && (
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{m.notes}</p>
                  )}
                  {m.phone && (
                    <p className="text-[11px] text-slate-400 mt-1">Contact: {m.phone}</p>
                  )}
                </div>
                <div className="flex gap-1">
                  <button onClick={() => openEditMerchant(m)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => deleteMerchant(m.id)} className="p-1.5 rounded hover:bg-red-50 text-red-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Total Paid</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(m.totalPaidPaise, user?.currencyFormat)}
                </span>
              </div>

              <div className="pt-1">
                <button
                  onClick={() => onLaunchUpi({ merchant: m, transaction: null })}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#1E3A5F] text-white text-xs font-medium hover:bg-[#162d4a]"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Pay / Log UPI
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Personal UPI Payment Attempts History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            UPI Payment Attempts
          </h3>
          <p className="text-xs text-slate-500">
            Personal UPI payment tracking — status stays Pending until you confirm the outcome
          </p>
        </div>

        {payments.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No UPI payment attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Date & Ref</th>
                  <th className="py-3 px-4">Merchant</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4">
                      <p className="text-slate-700 dark:text-slate-200">{formatDate(p.createdAt, user?.dateFormat)}</p>
                      <p className="font-mono text-[11px] text-slate-400">{p.trRef}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">{p.merchantName}</p>
                      <p className="text-[11px] text-slate-500">{p.description}</p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {formatCurrency(p.amountPaise, user?.currencyFormat)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {p.status === 'PENDING' && (
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => quickUpdateStatus(p.id, 'UNVERIFIED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Paid (Unverified)
                          </button>
                          <button
                            onClick={() => quickUpdateStatus(p.id, 'CANCELLED')}
                            className="px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Merchant Modal */}
      <Modal
        isOpen={merchantModal}
        onClose={() => setMerchantModal(false)}
        title={editing ? 'Edit Merchant' : 'Add Saved Merchant'}
      >
        <form onSubmit={saveMerchant} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Merchant Name *</label>
            <input
              type="text"
              required
              value={mForm.name}
              onChange={(e) => setMForm({ ...mForm, name: e.target.value })}
              placeholder="e.g., Reliance Store, DMart"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Merchant Category</label>
              <input
                type="text"
                value={mForm.categoryHint}
                onChange={(e) => setMForm({ ...mForm, categoryHint: e.target.value })}
                placeholder="Groceries, Dining"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Merchant Contact</label>
              <input
                type="text"
                value={mForm.phone}
                onChange={(e) => setMForm({ ...mForm, phone: e.target.value })}
                placeholder="Phone or support number"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Merchant Description</label>
            <textarea
              rows={2}
              value={mForm.notes}
              onChange={(e) => setMForm({ ...mForm, notes: e.target.value })}
              placeholder="Optional description or store notes"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMerchantModal(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Save Merchant
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
