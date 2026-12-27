import { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, toDateInputString } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

export default function ReportsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const now = new Date();

  const [preset, setPreset] = useState('MONTHLY');
  const [startDate, setStartDate] = useState(toDateInputString(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [endDate, setEndDate] = useState(toDateInputString(now));
  const [year, setYear] = useState(now.getFullYear());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyPreset = (p) => {
    setPreset(p);
    const today = new Date();
    if (p === 'DAILY') {
      const s = toDateInputString(today);
      setStartDate(s);
      setEndDate(s);
    } else if (p === 'WEEKLY') {
      const w = new Date(today);
      w.setDate(today.getDate() - 6);
      setStartDate(toDateInputString(w));
      setEndDate(toDateInputString(today));
    } else if (p === 'MONTHLY') {
      setStartDate(toDateInputString(new Date(today.getFullYear(), today.getMonth(), 1)));
      setEndDate(toDateInputString(today));
    } else if (p === 'YEARLY') {
      setStartDate(toDateInputString(new Date(year, 0, 1)));
      setEndDate(toDateInputString(new Date(year, 11, 31)));
    }
  };

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(
        `/reports/detailed?startDate=${startDate}&endDate=${endDate}&year=${year}`
      );
      setReport(data);
    } catch {
      toast('Failed to generate report', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, year, toast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const summary = report?.summary || {};
  const dailyData = (report?.dailySeries || []).map((d) => ({
    date: d.date,
    Income: Number((d.incomePaise / 100).toFixed(2)),
    Expenses: Number((d.expensePaise / 100).toFixed(2)),
  }));

  const yearComparisonData = (report?.monthlyYearSeries || []).map((m) => ({
    month: m.month,
    [`${year} Expenses`]: Number((m.expensePaise / 100).toFixed(2)),
    [`${year - 1} Expenses`]: Number((m.prevExpensePaise / 100).toFixed(2)),
    Income: Number((m.incomePaise / 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Reports & Analytics</h2>
          <p className="text-xs text-slate-500">
            Daily, weekly, monthly, yearly, category, wallet, merchant, savings, and UPI analytics from live database records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].map((p) => (
            <button
              key={p}
              onClick={() => applyPreset(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                preset === p
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              {p.charAt(0) + p.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Date & Year Filter */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPreset('CUSTOM');
              setStartDate(e.target.value);
            }}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPreset('CUSTOM');
              setEndDate(e.target.value);
            }}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Comparison Year</label>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear()].map((y) => (
              <option key={y} value={y}>
                {y} vs {y - 1}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Period KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500">Period Income</span>
          <p className="text-lg font-bold text-emerald-600 mt-1 tabular-nums">
            {formatCurrency(summary.totalIncomePaise, user?.currencyFormat)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500">Period Expenses</span>
          <p className="text-lg font-bold text-red-600 mt-1 tabular-nums">
            {formatCurrency(summary.totalExpensePaise, user?.currencyFormat)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500">Net Savings</span>
          <p className="text-lg font-bold text-[#1E3A5F] dark:text-blue-400 mt-1 tabular-nums">
            {formatCurrency(summary.netSavingsPaise, user?.currencyFormat)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500">Savings Rate</span>
          <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {summary.savingsRatePct || 0}%
          </p>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Generating analytics...</div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Spending & Income Trend (Selected Range)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Income" fill="#15803D" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Expenses" fill="#DC2626" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Year Comparison ({year} vs {year - 1} Expenses)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={yearComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey={`${year} Expenses`} stroke="#1E3A5F" strokeWidth={2.5} />
                    <Line type="monotone" dataKey={`${year - 1} Expenses`} stroke="#94A3B8" strokeDasharray="4 4" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Category, Wallet & Merchant Reports */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold mb-3">Category-Wise Report</h3>
              <div className="space-y-2.5">
                {(report?.categoryReport || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No category expenses in range.</p>
                ) : (
                  report.categoryReport.map((c) => (
                    <div key={c.name} className="flex justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span>{c.name} ({c.count})</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(c.amountPaise)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold mb-3">Wallet-Wise Report</h3>
              <div className="space-y-2.5">
                {(report?.walletReport || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No wallet activity in range.</p>
                ) : (
                  report.walletReport.map((w) => (
                    <div key={w.name} className="text-xs py-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex justify-between font-medium">
                        <span>{w.name}</span>
                        <span>{w.count} txn(s)</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 mt-0.5">
                        <span className="text-emerald-600">+{formatCurrency(w.incomePaise)}</span>
                        <span className="text-red-600">-{formatCurrency(w.expensePaise)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold mb-3">Merchant-Wise & UPI Report</h3>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1 mb-3">
                <p>UPI Attempts: <strong>{report?.upiReport?.totalAttempts || 0}</strong></p>
                <p>Verified Success: <strong className="text-emerald-600">{report?.upiReport?.successCount || 0}</strong> ({formatCurrency(report?.upiReport?.totalSuccessPaise || 0)})</p>
                <p>Pending / Verification Req: <strong className="text-amber-600">{(report?.upiReport?.pendingCount || 0) + (report?.upiReport?.verificationRequiredCount || 0)}</strong></p>
              </div>
              <div className="space-y-2">
                {(report?.merchantReport || []).map((m) => (
                  <div key={m.merchantId || m.name} className="flex justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="truncate">{m.name}</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(m.amountPaise)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Highest Expenses Analysis */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Highest Expense Analysis</h3>
            </div>
            {(report?.highestExpenses || []).length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No expenses in the selected period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[11px]">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.highestExpenses.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 px-4">{formatDate(e.date, user?.dateFormat)}</td>
                        <td className="py-2.5 px-4 font-medium">{e.description}</td>
                        <td className="py-2.5 px-4">{e.category?.name}</td>
                        <td className="py-2.5 px-4"><StatusBadge status={e.paymentStatus} /></td>
                        <td className="py-2.5 px-4 text-right font-semibold text-red-600 tabular-nums">
                          {formatCurrency(e.amountPaise, user?.currencyFormat)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
