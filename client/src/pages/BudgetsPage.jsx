import { useState, useEffect, useCallback } from 'react';
import { Plus, AlertTriangle, Trash2, PiggyBank } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/formatters';
import Modal from '../components/Modal';

export default function BudgetsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [budgets, setBudgets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [goals, setGoals] = useState([]);

  const [budgetModal, setBudgetModal] = useState(false);
  const [bForm, setBForm] = useState({ categoryId: '', period: 'MONTHLY', amount: '', warningThreshold: 80 });

  const [goalModal, setGoalModal] = useState(false);
  const [gForm, setGForm] = useState({ name: '', targetAmount: '', currentAmount: '0', targetDate: '' });

  const loadData = useCallback(async () => {
    try {
      const [bRes, cRes, gRes] = await Promise.all([
        api.get(`/budgets?month=${month}&year=${year}`),
        api.get('/categories?type=EXPENSE'),
        api.get('/savings-goals'),
      ]);
      setBudgets(bRes.data.budgets || []);
      setCategories(cRes.data.categories || []);
      setGoals(gRes.data.goals || []);
    } catch {
      toast('Failed to load budgets', 'error');
    }
  }, [month, year, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const saveBudget = async (e) => {
    e.preventDefault();
    try {
      await api.post('/budgets', {
        categoryId: bForm.categoryId || null,
        period: bForm.period,
        month,
        year,
        amount: Number(bForm.amount),
        warningThreshold: Number(bForm.warningThreshold),
      });
      toast('Budget saved.');
      setBudgetModal(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save budget', 'error');
    }
  };

  const deleteBudget = async (id) => {
    if (!window.confirm('Delete this budget?')) return;
    await api.delete(`/budgets/${id}`);
    toast('Budget removed.');
    loadData();
  };

  const saveGoal = async (e) => {
    e.preventDefault();
    try {
      await api.post('/savings-goals', {
        name: gForm.name,
        targetAmount: Number(gForm.targetAmount),
        currentAmount: Number(gForm.currentAmount || 0),
        targetDate: gForm.targetDate || null,
      });
      toast('Savings goal added.');
      setGoalModal(false);
      setGForm({ name: '', targetAmount: '', currentAmount: '0', targetDate: '' });
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save goal', 'error');
    }
  };

  const addToGoal = async (goalId) => {
    const val = window.prompt('Enter amount (INR) to add to this goal:');
    if (!val || Number(val) <= 0) return;
    try {
      await api.put(`/savings-goals/${goalId}`, { addAmount: Number(val) });
      toast('Savings goal updated.');
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update goal', 'error');
    }
  };

  const deleteGoal = async (id) => {
    await api.delete(`/savings-goals/${id}`);
    toast('Goal deleted.');
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Budgets & Savings Goals</h2>
          <p className="text-xs text-slate-500">Track monthly/weekly spending limits, warning thresholds, and savings targets</p>
        </div>
        <div className="flex gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {new Date(2026, i, 1).toLocaleString('en-IN', { month: 'long' })}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              setBForm({ categoryId: '', period: 'MONTHLY', amount: '', warningThreshold: 80 });
              setBudgetModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
          >
            <Plus className="w-4 h-4" />
            Set Budget
          </button>
        </div>
      </div>

      {/* Budgets List */}
      {budgets.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
          No budgets set for this period. Click <strong>Set Budget</strong> to add an overall or category limit.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const barColor =
              b.status === 'EXCEEDED' ? 'bg-red-600' : b.status === 'WARNING' ? 'bg-amber-500' : 'bg-emerald-600';
            return (
              <div key={b.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {b.period} BUDGET
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {b.category ? b.category.name : 'Overall Monthly Budget'}
                    </h3>
                  </div>
                  <button onClick={() => deleteBudget(b.id)} className="p-1.5 text-red-400 hover:bg-red-50 rounded">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">
                    Spent: <strong className="text-slate-900 dark:text-white">{formatCurrency(b.spentPaise, user?.currencyFormat)}</strong>
                  </span>
                  <span className="text-slate-500">
                    Limit: <strong className="text-slate-900 dark:text-white">{formatCurrency(b.amountPaise, user?.currencyFormat)}</strong>
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, b.percentage)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {b.percentage}% used (Alert at {b.warningThreshold}%)
                  </span>
                  {b.remainingPaise < 0 ? (
                    <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Over by {formatCurrency(Math.abs(b.remainingPaise))}
                    </span>
                  ) : (
                    <span className="text-emerald-600 font-medium">
                      {formatCurrency(b.remainingPaise)} remaining
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Savings Goals */}
      <div className="pt-2 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Savings Goals</h3>
            <p className="text-xs text-slate-500">Track milestone progress toward long-term targets</p>
          </div>
          <button
            onClick={() => setGoalModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <PiggyBank className="w-4 h-4" />
            New Goal
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {goals.map((g) => {
            const pct = g.targetAmountPaise > 0 ? Math.min(100, Math.round((g.currentAmountPaise / g.targetAmountPaise) * 100)) : 0;
            return (
              <div key={g.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</h4>
                  <button onClick={() => deleteGoal(g.id)} className="text-red-400 hover:text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[#1E3A5F]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>{formatCurrency(g.currentAmountPaise)} saved ({pct}%)</span>
                  <span>Target: {formatCurrency(g.targetAmountPaise)}</span>
                </div>
                <button
                  onClick={() => addToGoal(g.id)}
                  className="w-full py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200"
                >
                  + Add Contribution
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Budget Modal */}
      <Modal isOpen={budgetModal} onClose={() => setBudgetModal(false)} title="Configure Budget">
        <form onSubmit={saveBudget} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Period</label>
            <select
              value={bForm.period}
              onChange={(e) => setBForm({ ...bForm, period: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="WEEKLY">Weekly</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Scope</label>
            <select
              value={bForm.categoryId}
              onChange={(e) => setBForm({ ...bForm, categoryId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Overall Budget (All Categories)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Budget Limit (INR) *</label>
              <input
                type="number"
                required
                min="1"
                value={bForm.amount}
                onChange={(e) => setBForm({ ...bForm, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Warning Threshold (%)</label>
              <input
                type="number"
                min="10"
                max="100"
                value={bForm.warningThreshold}
                onChange={(e) => setBForm({ ...bForm, warningThreshold: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBudgetModal(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Save Budget
            </button>
          </div>
        </form>
      </Modal>

      {/* Goal Modal */}
      <Modal isOpen={goalModal} onClose={() => setGoalModal(false)} title="Create Savings Goal">
        <form onSubmit={saveGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Goal Name *</label>
            <input
              type="text"
              required
              value={gForm.name}
              onChange={(e) => setGForm({ ...gForm, name: e.target.value })}
              placeholder="e.g., Emergency Fund, Home Down Payment"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Target Amount (INR) *</label>
              <input
                type="number"
                required
                min="1"
                value={gForm.targetAmount}
                onChange={(e) => setGForm({ ...gForm, targetAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Initial Saved (INR)</label>
              <input
                type="number"
                min="0"
                value={gForm.currentAmount}
                onChange={(e) => setGForm({ ...gForm, currentAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setGoalModal(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Create Goal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
