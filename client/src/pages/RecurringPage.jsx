import { useState, useEffect, useCallback } from 'react';
import { Plus, Pause, Play, XCircle, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, toDateInputString } from '../utils/formatters';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';

export default function RecurringPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [schedules, setSchedules] = useState([]);
  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    type: 'EXPENSE',
    amount: '',
    categoryId: '',
    walletId: '',
    paymentMethod: 'BANK_TRANSFER',
    frequency: 'MONTHLY',
    startDate: toDateInputString(new Date()),
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [rRes, cRes, wRes] = await Promise.all([
        api.get('/recurring'),
        api.get('/categories'),
        api.get('/wallets'),
      ]);
      setSchedules(rRes.data.schedules || []);
      const cats = cRes.data.categories || [];
      const wals = wRes.data.wallets || [];
      setCategories(cats);
      setWallets(wals);
      setForm((prev) => ({
        ...prev,
        categoryId: prev.categoryId || cats.find((c) => c.type === 'EXPENSE')?.id || '',
        walletId: prev.walletId || wals[0]?.id || '',
      }));
    } catch {
      toast('Failed to load recurring schedules', 'error');
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const createSchedule = async (e) => {
    e.preventDefault();
    try {
      await api.post('/recurring', { ...form, amount: Number(form.amount) });
      toast('Recurring schedule created.');
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create schedule', 'error');
    }
  };

  const changeStatus = async (id, status) => {
    await api.put(`/recurring/${id}`, { status });
    toast(`Schedule marked ${status.toLowerCase()}.`);
    loadData();
  };

  const deleteSchedule = async (id) => {
    if (!window.confirm('Delete this recurring schedule?')) return;
    await api.delete(`/recurring/${id}`);
    toast('Schedule deleted.');
    loadData();
  };

  const filteredCats = categories.filter((c) => c.type === form.type);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Recurring Transactions</h2>
          <p className="text-xs text-slate-500">
            Automate salaries, rent, and recurring bills with duplicate-safe occurrence tracking
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
        >
          <Plus className="w-4 h-4" />
          New Schedule
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        {schedules.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No recurring schedules created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Frequency</th>
                  <th className="py-3 px-4">Next Run Date</th>
                  <th className="py-3 px-4">Wallet & Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{s.title}</td>
                    <td className="py-3 px-4">{s.frequency}</td>
                    <td className="py-3 px-4">{formatDate(s.nextRunDate, user?.dateFormat)}</td>
                    <td className="py-3 px-4 text-slate-500">
                      {s.wallet?.name} • {s.category?.name}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className={`py-3 px-4 text-right font-semibold tabular-nums ${s.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'}`}>
                      {s.type === 'INCOME' ? '+' : '-'}
                      {formatCurrency(s.amountPaise, user?.currencyFormat)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex gap-1">
                        {s.status === 'ACTIVE' && (
                          <button onClick={() => changeStatus(s.id, 'PAUSED')} title="Pause" className="p-1.5 rounded hover:bg-amber-50 text-amber-600">
                            <Pause className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {s.status === 'PAUSED' && (
                          <button onClick={() => changeStatus(s.id, 'ACTIVE')} title="Resume" className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600">
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {s.status !== 'CANCELLED' && (
                          <button onClick={() => changeStatus(s.id, 'CANCELLED')} title="Cancel Schedule" className="p-1.5 rounded hover:bg-slate-100 text-slate-500">
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button onClick={() => deleteSchedule(s.id)} title="Delete" className="p-1.5 rounded hover:bg-red-50 text-red-500">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Recurring Schedule">
        <form onSubmit={createSchedule} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {['EXPENSE', 'INCOME'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    type: t,
                    categoryId: categories.find((c) => c.type === t)?.id || '',
                  })
                }
                className={`py-1.5 text-xs font-semibold rounded-md ${
                  form.type === t ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Monthly Salary, House Rent"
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
              <label className="block text-xs font-medium text-slate-600 mb-1">Frequency</label>
              <select
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {filteredCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Wallet</label>
              <select
                value={form.walletId}
                onChange={(e) => setForm({ ...form, walletId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Start Date</label>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Create Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
