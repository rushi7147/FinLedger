import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Eye,
  Smartphone,
  ArrowUpDown,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function TransactionsPage({ onAdd, onEdit, onLaunchUpi, refreshKey }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [merchants, setMerchants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailTx, setDetailTx] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    type: '',
    entrySource: '',
    categoryId: '',
    walletId: '',
    merchantId: '',
    paymentMethod: '',
    startDate: '',
    endDate: '',
    sortBy: 'date',
    sortOrder: 'desc',
  });

  const loadMeta = useCallback(async () => {
    const [cRes, wRes, mRes] = await Promise.all([
      api.get('/categories'),
      api.get('/wallets'),
      api.get('/merchants'),
    ]);
    setCategories(cRes.data.categories || []);
    setWallets(wRes.data.wallets || []);
    setMerchants(mRes.data.merchants || []);
  }, []);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      const { data } = await api.get(`/transactions?${params.toString()}`);
      setTransactions(data.transactions || []);
    } catch {
      toast('Failed to load transactions', 'error');
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions, refreshKey]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this transaction? Wallet balance will be adjusted automatically.')) return;
    try {
      await api.delete(`/transactions/${id}`);
      toast('Transaction deleted.');
      loadTransactions();
    } catch (err) {
      toast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const toggleSort = (field) => {
    setFilters((prev) => ({
      ...prev,
      sortBy: field,
      sortOrder: prev.sortBy === field && prev.sortOrder === 'desc' ? 'asc' : 'desc',
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Transactions</h2>
          <p className="text-xs text-slate-500">
            Combined ledger of manually recorded transactions and UPI payment entries
          </p>
        </div>
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
        >
          <Plus className="w-4 h-4" />
          Add Transaction
        </button>
      </div>

      {/* Filters Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search description, merchant..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <select
            value={filters.type}
            onChange={(e) => setFilters({ ...filters, type: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Types (Income / Expense)</option>
            <option value="INCOME">Income Only</option>
            <option value="EXPENSE">Expenses Only</option>
          </select>

          <select
            value={filters.entrySource}
            onChange={(e) => setFilters({ ...filters, entrySource: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Entry Sources</option>
            <option value="MANUAL">Manual Transactions</option>
            <option value="UPI">UPI Transactions</option>
          </select>

          <select
            value={filters.categoryId}
            onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type})
              </option>
            ))}
          </select>

          <select
            value={filters.merchantId}
            onChange={(e) => setFilters({ ...filters, merchantId: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Merchants</option>
            {merchants.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={filters.walletId}
            onChange={(e) => setFilters({ ...filters, walletId: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Wallets</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            value={filters.paymentMethod}
            onChange={(e) => setFilters({ ...filters, paymentMethod: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Payment Methods</option>
            <option value="UPI">UPI</option>
            <option value="CASH">Cash</option>
            <option value="CREDIT_CARD">Credit Card</option>
            <option value="DEBIT_CARD">Debit Card</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="OTHER">Other</option>
          </select>

          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />

          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />

          <button
            type="button"
            onClick={() =>
              setFilters({
                search: '',
                type: '',
                entrySource: '',
                categoryId: '',
                walletId: '',
                merchantId: '',
                paymentMethod: '',
                startDate: '',
                endDate: '',
                sortBy: 'date',
                sortOrder: 'desc',
              })
            }
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading transactions...</div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No transactions match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">
                    <button onClick={() => toggleSort('date')} className="inline-flex items-center gap-1 hover:text-slate-800">
                      Date <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Description & Merchant</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Method & Wallet</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">
                    <button onClick={() => toggleSort('amount')} className="inline-flex items-center gap-1 hover:text-slate-800">
                      Amount <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {transactions.map((tx) => {
                  const displayMerchant = tx.merchantName || tx.merchant?.name;
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(tx.date, user?.dateFormat)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-white">{tx.description}</p>
                        {displayMerchant && (
                          <p className="text-[11px] text-slate-500">Merchant: {displayMerchant}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                            tx.entrySource === 'UPI'
                              ? 'bg-blue-50 text-[#1E3A5F] border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {tx.entrySource === 'UPI' ? 'UPI Payment' : 'Manually Recorded'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {tx.category?.name}
                        {tx.subcategory ? ` / ${tx.subcategory}` : ''}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {tx.paymentMethod} • {tx.wallet?.name}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={tx.paymentStatus} />
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatCurrency(tx.amountPaise, user?.currencyFormat)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {tx.type === 'EXPENSE' && tx.entrySource === 'UPI' && tx.paymentStatus !== 'COMPLETED' && (
                            <button
                              onClick={() => onLaunchUpi({ transaction: tx, merchant: tx.merchant })}
                              title="Update UPI Status"
                              className="p-1.5 rounded-md text-[#1E3A5F] hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              <Smartphone className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setDetailTx(tx)}
                            title="View Details"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onEdit(tx)}
                            title="Edit"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(tx.id)}
                            title="Delete"
                            className="p-1.5 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transaction Details Modal */}
      <Modal
        isOpen={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title="Transaction Details"
        subtitle={detailTx ? `ID: ${detailTx.id}` : ''}
      >
        {detailTx && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Amount</span>
              <span className={`font-bold tabular-nums ${detailTx.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'}`}>
                {formatCurrency(detailTx.amountPaise, user?.currencyFormat)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Entry Source</span>
              <span>{detailTx.entrySource === 'UPI' ? 'UPI Payment' : 'Manually Recorded'}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Type / Status</span>
              <span className="flex items-center gap-2">
                <span>{detailTx.type}</span>
                <StatusBadge status={detailTx.paymentStatus} />
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Date</span>
              <span>{formatDate(detailTx.date, user?.dateFormat)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Category</span>
              <span>{detailTx.category?.name}{detailTx.subcategory ? ` (${detailTx.subcategory})` : ''}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Wallet / Method</span>
              <span>{detailTx.wallet?.name} ({detailTx.paymentMethod})</span>
            </div>
            {(detailTx.merchantName || detailTx.merchant) && (
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Merchant</span>
                <span>
                  {detailTx.merchantName || detailTx.merchant?.name}
                  {detailTx.merchant?.categoryHint ? ` (${detailTx.merchant.categoryHint})` : ''}
                </span>
              </div>
            )}
            {detailTx.notes && (
              <div className="pt-1">
                <span className="text-xs text-slate-500 block mb-1">Notes</span>
                <p className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs">{detailTx.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
