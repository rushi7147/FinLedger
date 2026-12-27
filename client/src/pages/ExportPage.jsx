import { useState, useEffect } from 'react';
import { FileSpreadsheet, FileText, Table, Download } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

export default function ExportPage() {
  const { toast } = useToast();
  const now = new Date();

  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [merchants, setMerchants] = useState([]);
  const [downloading, setDownloading] = useState('');

  const [filters, setFilters] = useState({
    scope: 'ALL',
    periodMode: 'ALL', // ALL, MONTHLY, YEARLY, CUSTOM
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    startDate: '',
    endDate: '',
    categoryId: '',
    walletId: '',
    merchantId: '',
  });

  useEffect(() => {
    Promise.all([api.get('/categories'), api.get('/wallets'), api.get('/merchants')]).then(
      ([cRes, wRes, mRes]) => {
        setCategories(cRes.data.categories || []);
        setWallets(wRes.data.wallets || []);
        setMerchants(mRes.data.merchants || []);
      }
    );
  }, []);

  const buildQueryString = () => {
    const params = new URLSearchParams();
    if (filters.scope !== 'ALL') params.set('scope', filters.scope);
    if (filters.categoryId) params.set('categoryId', filters.categoryId);
    if (filters.walletId) params.set('walletId', filters.walletId);
    if (filters.merchantId) params.set('merchantId', filters.merchantId);

    if (filters.periodMode === 'MONTHLY') {
      params.set('month', String(filters.month));
      params.set('year', String(filters.year));
    } else if (filters.periodMode === 'YEARLY') {
      params.set('year', String(filters.year));
    } else if (filters.periodMode === 'CUSTOM') {
      if (filters.startDate) params.set('startDate', filters.startDate);
      if (filters.endDate) params.set('endDate', filters.endDate);
    }
    return params.toString();
  };

  const handleDownload = async (format, ext) => {
    setDownloading(format);
    try {
      const qs = buildQueryString();
      const response = await api.get(`/export/${format}${qs ? `?${qs}` : ''}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `finledger-report-${new Date().toISOString().slice(0, 10)}.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast(`${format.toUpperCase()} report downloaded.`);
    } catch {
      toast(`Failed to download ${format.toUpperCase()} report`, 'error');
    } finally {
      setDownloading('');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Export & Download Center</h2>
        <p className="text-xs text-slate-500">
          Server-generated financial reports scoped exclusively to your authenticated records
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Report Filters</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Transaction Scope</label>
            <select
              value={filters.scope}
              onChange={(e) => setFilters({ ...filters, scope: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">All Transactions</option>
              <option value="INCOME">Income Only</option>
              <option value="EXPENSE">Expenses Only</option>
              <option value="UPI">UPI Transactions Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
            <select
              value={filters.categoryId}
              onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Wallet</label>
            <select
              value={filters.walletId}
              onChange={(e) => setFilters({ ...filters, walletId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">All Wallets</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Merchant</label>
            <select
              value={filters.merchantId}
              onChange={(e) => setFilters({ ...filters, merchantId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">All Merchants</option>
              {merchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Timeframe</label>
            <select
              value={filters.periodMode}
              onChange={(e) => setFilters({ ...filters, periodMode: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ALL">All Time</option>
              <option value="MONTHLY">Monthly Report</option>
              <option value="YEARLY">Yearly Report</option>
              <option value="CUSTOM">Custom Date Range</option>
            </select>
          </div>

          {filters.periodMode === 'MONTHLY' && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Month</label>
                <select
                  value={filters.month}
                  onChange={(e) => setFilters({ ...filters, month: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {new Date(2026, i, 1).toLocaleString('en-IN', { month: 'long' })}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Year</label>
                <input
                  type="number"
                  value={filters.year}
                  onChange={(e) => setFilters({ ...filters, year: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}

          {filters.periodMode === 'YEARLY' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Year</label>
              <input
                type="number"
                value={filters.year}
                onChange={(e) => setFilters({ ...filters, year: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}

          {filters.periodMode === 'CUSTOM' && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</label>
                <input
                  type="date"
                  value={filters.startDate}
                  onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">End Date</label>
                <input
                  type="date"
                  value={filters.endDate}
                  onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Download Format Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold">Excel Workbook (.xlsx)</h3>
            <p className="text-xs text-slate-500 mt-1">
              5 formatted worksheets: Transaction History, Income Summary, Expense Summary, Category Analysis, and Monthly Summary with totals & INR currency formatting.
            </p>
          </div>
          <button
            onClick={() => handleDownload('excel', 'xlsx')}
            disabled={downloading === 'excel'}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E3A5F] text-white text-xs font-medium hover:bg-[#162d4a] disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {downloading === 'excel' ? 'Preparing Excel...' : 'Download Excel (.xlsx)'}
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mb-3">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold">PDF Financial Report (.pdf)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Printable executive report with Income/Expense/Savings KPIs, Category-Wise chart, Payment Method breakdown, and Transaction History.
            </p>
          </div>
          <button
            onClick={() => handleDownload('pdf', 'pdf')}
            disabled={downloading === 'pdf'}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E3A5F] text-white text-xs font-medium hover:bg-[#162d4a] disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {downloading === 'pdf' ? 'Preparing PDF...' : 'Download PDF (.pdf)'}
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#1E3A5F] flex items-center justify-center mb-3">
              <Table className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold">Clean CSV Export (.csv)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Standards-compliant CSV ready for Excel, Google Sheets, and external accounting workflows.
            </p>
          </div>
          <button
            onClick={() => handleDownload('csv', 'csv')}
            disabled={downloading === 'csv'}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E3A5F] text-white text-xs font-medium hover:bg-[#162d4a] disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {downloading === 'csv' ? 'Preparing CSV...' : 'Download CSV (.csv)'}
          </button>
        </div>
      </div>
    </div>
  );
}
