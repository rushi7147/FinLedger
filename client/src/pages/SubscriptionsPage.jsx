import { useState, useEffect, useCallback } from 'react';
import { Plus, CreditCard, Trash2, Pause, Play } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, toDateInputString } from '../utils/formatters';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';

export default function SubscriptionsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [subscriptions, setSubscriptions] = useState([]);
  const [monthlyTotalPaise, setMonthlyTotalPaise] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    provider: '',
    amount: '',
    billingCycle: 'MONTHLY',
    nextPaymentDate: toDateInputString(new Date()),
    reminderDays: 3,
    autoNotify: true,
  });

  const loadData = useCallback(async () => {
    try {
      const { data } = await api.get('/subscriptions');
      setSubscriptions(data.subscriptions || []);
      setMonthlyTotalPaise(data.monthlyEquivalentPaise || 0);
    } catch {
      toast('Failed to load subscriptions', 'error');
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.post('/subscriptions', {
        ...form,
        amount: Number(form.amount),
        reminderDays: Number(form.reminderDays),
      });
      toast('Subscription added.');
      setModalOpen(false);
      setForm({
        name: '',
        provider: '',
        amount: '',
        billingCycle: 'MONTHLY',
        nextPaymentDate: toDateInputString(new Date()),
        reminderDays: 3,
        autoNotify: true,
      });
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'error');
    }
  };

  const toggleStatus = async (sub) => {
    const next = sub.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    await api.put(`/subscriptions/${sub.id}`, { status: next });
    toast(`Subscription ${next.toLowerCase()}.`);
    loadData();
  };

  const deleteSub = async (id) => {
    if (!window.confirm('Delete this subscription?')) return;
    await api.delete(`/subscriptions/${id}`);
    toast('Subscription deleted.');
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Subscriptions Tracker</h2>
          <p className="text-xs text-slate-500">
            Estimated Monthly Commitment:{' '}
            <strong className="text-slate-900 dark:text-white">
              {formatCurrency(monthlyTotalPaise, user?.currencyFormat)}
            </strong>
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
        >
          <Plus className="w-4 h-4" />
          Add Subscription
        </button>
      </div>

      {subscriptions.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
          No subscriptions tracked yet (e.g., Netflix, Spotify, Broadband, Cloud Storage).
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subscriptions.map((s) => (
            <div key={s.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#1E3A5F] dark:text-blue-400">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{s.name}</h3>
                    <p className="text-xs text-slate-500">{s.billingCycle}</p>
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </div>

              <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(s.amountPaise, user?.currencyFormat)}
              </p>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>Next billing: {formatDate(s.nextPaymentDate, user?.dateFormat)}</span>
                <div className="flex gap-1">
                  <button onClick={() => toggleStatus(s)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                    {s.status === 'ACTIVE' ? <Pause className="w-3.5 h-3.5 text-amber-600" /> : <Play className="w-3.5 h-3.5 text-emerald-600" />}
                  </button>
                  <button onClick={() => deleteSub(s.id)} className="p-1.5 rounded hover:bg-red-50 text-red-500">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Add Subscription">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Subscription Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Netflix, Spotify, Fiber Internet"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Amount (INR) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Billing Cycle</label>
              <select
                value={form.billingCycle}
                onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Next Payment Date *</label>
              <input
                type="date"
                required
                value={form.nextPaymentDate}
                onChange={(e) => setForm({ ...form, nextPaymentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Remind Days Before</label>
              <input
                type="number"
                min="0"
                max="30"
                value={form.reminderDays}
                onChange={(e) => setForm({ ...form, reminderDays: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Save Subscription
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
