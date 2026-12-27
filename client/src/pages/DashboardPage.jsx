import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Store,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function DashboardPage({ onQuickAdd, refreshKey }) {
  const { user } = useAuth();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/reports/summary?month=${month}&year=${year}`);
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary, refreshKey]);

  const years = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const trendChartData = (data?.monthlyTrend || []).map((m) => ({
    label: m.label,
    Income: Number((m.incomePaise / 100).toFixed(2)),
    Expenses: Number((m.expensePaise / 100).toFixed(2)),
    Savings: Number((m.savingsPaise / 100).toFixed(2)),
  }));

  const pieData = (data?.categoryBreakdown || []).slice(0, 8).map((c) => ({
    name: c.name,
    value: Number((c.amountPaise / 100).toFixed(2)),
    color: c.color || '#1E3A5F',
    amountPaise: c.amountPaise,
  }));

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
        <div className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-3">
        <AlertCircle className="w-5 h-5 shrink-0" />
        <span className="text-sm">{error}</span>
      </div>
    );
  }

  const cards = data?.cards || {};

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Welcome back, {user?.name?.split(' ')[0]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live financial summary for {MONTHS[month - 1]} {year}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            onClick={onQuickAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
          >
            <Plus className="w-3.5 h-3.5" />
            Quick Transaction
          </button>
        </div>
      </div>

      {/* Pending UPI Alert Banner if any */}
      {cards.pendingPaymentsCount > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
          <span>
            You have <strong>{cards.pendingPaymentsCount}</strong> UPI payment attempt(s) awaiting confirmation or UTR reconciliation.
          </span>
          <Link to="/merchants" className="font-semibold underline shrink-0">
            Review UPI Payments →
          </Link>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Balance</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#1E3A5F] dark:text-blue-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-3 tabular-nums">
            {formatCurrency(cards.totalBalancePaise, user?.currencyFormat)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Across all active wallets</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Monthly Income</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center text-emerald-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-emerald-600 mt-3 tabular-nums">
            {formatCurrency(cards.monthlyIncomePaise, user?.currencyFormat)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3 text-emerald-600" />
            Credited in {MONTHS[month - 1]}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Monthly Expenses</span>
            <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 flex items-center justify-center text-red-600">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-red-600 mt-3 tabular-nums">
            {formatCurrency(cards.monthlyExpensePaise, user?.currencyFormat)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <ArrowDownRight className="w-3 h-3 text-red-600" />
            Spent in {MONTHS[month - 1]}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Monthly Savings</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center text-[#1E3A5F] dark:text-blue-400">
              <PiggyBank className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`text-2xl font-bold mt-3 tabular-nums ${
              cards.monthlySavingsPaise >= 0 ? 'text-[#1E3A5F] dark:text-blue-400' : 'text-red-600'
            }`}
          >
            {formatCurrency(cards.monthlySavingsPaise, user?.currencyFormat)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Savings rate: <strong>{cards.savingsRatePct || 0}%</strong>
          </p>
        </div>
      </div>

      {/* Financial Overview + Savings Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Financial Overview (Income vs. Expenses)
              </h3>
              <p className="text-xs text-slate-500">6-month cashflow trajectory</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Income" fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Monthly Savings Trend
          </h3>
          <p className="text-xs text-slate-500 mb-4">Net savings progression</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                <Line type="monotone" dataKey="Savings" stroke="#1E3A5F" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expense Analytics & Budget Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Pie Chart */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Category-Wise Spending
          </h3>
          <p className="text-xs text-slate-500 mb-3">{MONTHS[month - 1]} distribution</p>
          {pieData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No expense records for this period.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 space-y-1.5">
            {pieData.slice(0, 4).map((c) => (
              <div key={c.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <span className="text-slate-600 dark:text-slate-300 truncate">{c.name}</span>
                </div>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(c.amountPaise, user?.currencyFormat)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Highest Spending Merchants */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Highest Spending Merchants
              </h3>
              <p className="text-xs text-slate-500">Top UPI & merchant payees</p>
            </div>
            <Link to="/merchants" className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline">
              View all
            </Link>
          </div>
          {(data?.topMerchants || []).length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-slate-400 gap-2">
              <Store className="w-6 h-6 text-slate-300" />
              <span>Link merchants to transactions or pay via UPI to see top merchants.</span>
            </div>
          ) : (
            <div className="space-y-3 mt-4">
              {data.topMerchants.map((m) => (
                <div
                  key={m.merchantId}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{m.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{m.categoryHint || 'Saved merchant'}</p>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(m.amountPaise, user?.currencyFormat)}
                    </p>
                    <p className="text-[11px] text-slate-500">{m.count} txn(s)</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Budget Overview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Budget Overview
              </h3>
              <p className="text-xs text-slate-500">Monthly & category progress</p>
            </div>
            <Link to="/budgets" className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline">
              Manage
            </Link>
          </div>
          {(data?.budgetOverview || []).length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-slate-400 gap-2">
              <span>No monthly budgets configured for this month.</span>
              <Link to="/budgets" className="text-[#1E3A5F] font-medium underline">
                Set a monthly budget
              </Link>
            </div>
          ) : (
            <div className="space-y-4 mt-3">
              {data.budgetOverview.slice(0, 5).map((b) => {
                const barColor =
                  b.percentage >= 100
                    ? 'bg-red-600'
                    : b.percentage >= b.warningThreshold
                    ? 'bg-amber-500'
                    : 'bg-[#1E3A5F]';
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{b.name}</span>
                      <span className="tabular-nums text-slate-500">
                        {formatCurrency(b.spentPaise)} / {formatCurrency(b.limitPaise)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, b.percentage)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                      <span>{b.percentage}% used</span>
                      <span>
                        {b.remainingPaise >= 0
                          ? `${formatCurrency(b.remainingPaise)} left`
                          : `Exceeded by ${formatCurrency(Math.abs(b.remainingPaise))}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Transactions
            </h3>
            <p className="text-xs text-slate-500">Latest recorded account entries</p>
          </div>
          <Link to="/transactions" className="text-xs font-medium text-[#1E3A5F] dark:text-blue-400 hover:underline">
            View all transactions →
          </Link>
        </div>

        {(data?.recentTransactions || []).length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No transactions recorded yet. Click <strong>Add Transaction</strong> to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Description</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {data.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900 dark:text-white">{tx.description}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span>{tx.wallet?.name} • {tx.paymentMethod}</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium">
                          {tx.entrySource === 'UPI' ? 'UPI Payment' : 'Manually Recorded'}
                        </span>
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={tx.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'}>
                        {tx.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {tx.category?.name}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {formatDate(tx.date, user?.dateFormat)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={tx.paymentStatus} />
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-semibold tabular-nums ${
                        tx.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatCurrency(tx.amountPaise, user?.currencyFormat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
