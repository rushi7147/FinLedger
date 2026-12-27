import { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, Award, PiggyBank, AlertTriangle, Calculator } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function InsightsPage() {
  const { user } = useAuth();
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/reports/insights')
      .then((res) => setInsights(res.data.insights))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">Analyzing your ledger...</div>;
  if (!insights) return null;

  const pct = insights.spendingChangePct;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Financial Insights</h2>
        <p className="text-xs text-slate-500">Clear, everyday takeaways based on your actual income and spending</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            {pct !== null && pct > 0 ? (
              <TrendingUp className="w-4 h-4 text-red-600" />
            ) : (
              <TrendingDown className="w-4 h-4 text-emerald-600" />
            )}
            Monthly Spending Change
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {pct === null ? 'No prior month data' : `${pct > 0 ? '+' : ''}${pct}%`}
          </p>
          <p className="text-xs text-slate-500">
            This month: {formatCurrency(insights.curExpensePaise)} vs last month: {formatCurrency(insights.prevExpensePaise)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Award className="w-4 h-4 text-[#1E3A5F]" />
            Highest Spending Category
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white">
            {insights.highestCategory ? insights.highestCategory.name : 'No expenses yet'}
          </p>
          <p className="text-xs text-slate-500">
            {insights.highestCategory
              ? `${formatCurrency(insights.highestCategory.amountPaise)} spent this month`
              : 'Add transactions to see your top spend'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <PiggyBank className="w-4 h-4 text-emerald-600" />
            Savings Rate
          </div>
          <p className="text-2xl font-bold text-emerald-600 tabular-nums">{insights.savingsRatePct}%</p>
          <p className="text-xs text-slate-500">
            {insights.savingsRatePct >= 20
              ? 'Healthy savings pace (20%+ of monthly income).'
              : 'Try trimming non-essential spends to boost monthly savings.'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Calculator className="w-4 h-4 text-blue-600" />
            Estimated Month-End Expenses
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(insights.estimatedMonthlyExpensePaise, user?.currencyFormat)}
          </p>
          <p className="text-xs text-slate-500">Projected from your daily spending pace this month</p>
        </div>
      </div>

      {/* Budget Performance & Unusual Spending Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Budget Performance</h3>
          {insights.budgetPerformance.length === 0 ? (
            <p className="text-xs text-slate-500">No monthly budgets configured yet.</p>
          ) : (
            <div className="space-y-3">
              {insights.budgetPerformance.map((b, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-medium">{b.name}</span>
                  <span className={b.percentage >= 100 ? 'text-red-600 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
                    {formatCurrency(b.spentPaise)} / {formatCurrency(b.limitPaise)} ({b.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Unusual Spending Alerts
          </h3>
          {insights.unusualAlerts.length === 0 ? (
            <p className="text-xs text-slate-500">No unusual spikes detected in your expenses this month.</p>
          ) : (
            <div className="space-y-2.5">
              {insights.unusualAlerts.map((a) => (
                <div key={a.id} className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs">
                  <div className="flex justify-between font-semibold text-amber-900 dark:text-amber-200">
                    <span>{a.description}</span>
                    <span>{formatCurrency(a.amountPaise)}</span>
                  </div>
                  <p className="text-amber-700 dark:text-amber-300 mt-0.5">
                    {a.category} • {formatDate(a.date, user?.dateFormat)} — noticeably above your average transaction size.
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
