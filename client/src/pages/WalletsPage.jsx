import { useState, useEffect, useCallback } from 'react';
import { Plus, ArrowLeftRight, Wallet, Pencil, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, paiseToInputValue } from '../utils/formatters';
import Modal from '../components/Modal';

export default function WalletsPage({ refreshKey }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [wallets, setWallets] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [report, setReport] = useState([]);
  const [totalBalancePaise, setTotalBalancePaise] = useState(0);
  const [loading, setLoading] = useState(true);

  const [walletModal, setWalletModal] = useState(false);
  const [editingWallet, setEditingWallet] = useState(null);
  const [walletForm, setWalletForm] = useState({
    name: '',
    type: 'BANK',
    openingBalance: '0',
    institution: '',
    accountLast4: '',
    isDefault: false,
  });

  const [transferModal, setTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    fromWalletId: '',
    toWalletId: '',
    amount: '',
    note: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, rRes] = await Promise.all([api.get('/wallets'), api.get('/wallets/report')]);
      setWallets(wRes.data.wallets || []);
      setTransfers(wRes.data.transfers || []);
      setTotalBalancePaise(wRes.data.totalBalancePaise || 0);
      setReport(rRes.data.report || []);
    } catch {
      toast('Failed to load wallets', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const openCreateWallet = () => {
    setEditingWallet(null);
    setWalletForm({ name: '', type: 'BANK', openingBalance: '0', institution: '', accountLast4: '', isDefault: false });
    setWalletModal(true);
  };

  const openEditWallet = (w) => {
    setEditingWallet(w);
    setWalletForm({
      name: w.name,
      type: w.type,
      openingBalance: paiseToInputValue(w.openingBalancePaise),
      institution: w.institution || '',
      accountLast4: w.accountLast4 || '',
      isDefault: w.isDefault,
    });
    setWalletModal(true);
  };

  const saveWallet = async (e) => {
    e.preventDefault();
    try {
      if (editingWallet) {
        await api.put(`/wallets/${editingWallet.id}`, {
          ...walletForm,
          openingBalance: Number(walletForm.openingBalance || 0),
        });
        toast('Wallet updated.');
      } else {
        await api.post('/wallets', {
          ...walletForm,
          openingBalance: Number(walletForm.openingBalance || 0),
        });
        toast('Wallet created.');
      }
      setWalletModal(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save wallet', 'error');
    }
  };

  const deleteWallet = async (id) => {
    if (!window.confirm('Delete this wallet?')) return;
    try {
      await api.delete(`/wallets/${id}`);
      toast('Wallet deleted.');
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Cannot delete wallet', 'error');
    }
  };

  const openTransfer = () => {
    setTransferForm({
      fromWalletId: wallets[0]?.id || '',
      toWalletId: wallets[1]?.id || '',
      amount: '',
      note: '',
    });
    setTransferModal(true);
  };

  const submitTransfer = async (e) => {
    e.preventDefault();
    try {
      await api.post('/wallets/transfer', {
        ...transferForm,
        amount: Number(transferForm.amount),
      });
      toast('Wallet transfer recorded (excluded from income/expense totals).');
      setTransferModal(false);
      loadData();
    } catch (err) {
      toast(err.response?.data?.message || 'Transfer failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Wallets & Accounts</h2>
          <p className="text-xs text-slate-500">
            Net Balance: <strong className="text-slate-800 dark:text-slate-100">{formatCurrency(totalBalancePaise, user?.currencyFormat)}</strong> — Transfers never distort income/expense reports.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={openTransfer}
            disabled={wallets.length < 2}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowLeftRight className="w-4 h-4" />
            Transfer Money
          </button>
          <button
            onClick={openCreateWallet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
          >
            <Plus className="w-4 h-4" />
            Add Wallet
          </button>
        </div>
      </div>

      {/* Wallet Cards */}
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading wallets...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {report.map((w) => (
            <div key={w.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#1E3A5F] dark:text-blue-400">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {w.name}
                        {w.isDefault && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-[#1E3A5F] font-medium">
                            Default
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {w.type.replace('_', ' ')} {w.accountLast4 ? `• •••• ${w.accountLast4}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEditWallet(w)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => deleteWallet(w.id)} className="p-1.5 rounded hover:bg-red-50 text-red-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-4 tabular-nums">
                  {formatCurrency(w.currentBalancePaise, user?.currencyFormat)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400 block">Inflow</span>
                  <span className="font-semibold text-emerald-600 tabular-nums">
                    {formatCurrency(w.totalIncomePaise)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block">Outflow</span>
                  <span className="font-semibold text-red-600 tabular-nums">
                    {formatCurrency(w.totalExpensePaise)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recent Transfers */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Wallet Transfer History</h3>
          <p className="text-xs text-slate-500">Internal account movements kept separate from income and expenses</p>
        </div>
        {transfers.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No wallet transfers recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {transfers.map((tr) => (
              <div key={tr.id} className="px-5 py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium text-slate-800 dark:text-slate-100">
                    {tr.fromWallet?.name} → {tr.toWallet?.name}
                  </p>
                  <p className="text-slate-500">
                    {formatDate(tr.date, user?.dateFormat)} {tr.note ? `• ${tr.note}` : ''}
                  </p>
                </div>
                <span className="font-semibold text-[#1E3A5F] dark:text-blue-400 tabular-nums">
                  {formatCurrency(tr.amountPaise, user?.currencyFormat)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Wallet Modal */}
      <Modal
        isOpen={walletModal}
        onClose={() => setWalletModal(false)}
        title={editingWallet ? 'Edit Wallet' : 'Create Wallet'}
      >
        <form onSubmit={saveWallet} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Wallet Name *</label>
            <input
              type="text"
              required
              value={walletForm.name}
              onChange={(e) => setWalletForm({ ...walletForm, name: e.target.value })}
              placeholder="e.g., HDFC Savings, Cash Wallet"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
              <select
                value={walletForm.type}
                onChange={(e) => setWalletForm({ ...walletForm, type: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="BANK">Bank Account</option>
                <option value="UPI">UPI Account</option>
                <option value="CASH">Cash</option>
                <option value="CREDIT_CARD">Credit Card</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Opening Balance (INR)</label>
              <input
                type="number"
                step="0.01"
                value={walletForm.openingBalance}
                onChange={(e) => setWalletForm({ ...walletForm, openingBalance: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Institution</label>
              <input
                type="text"
                value={walletForm.institution}
                onChange={(e) => setWalletForm({ ...walletForm, institution: e.target.value })}
                placeholder="HDFC / ICICI / SBI"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Last 4 Digits</label>
              <input
                type="text"
                maxLength={4}
                value={walletForm.accountLast4}
                onChange={(e) => setWalletForm({ ...walletForm, accountLast4: e.target.value })}
                placeholder="1234"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={walletForm.isDefault}
              onChange={(e) => setWalletForm({ ...walletForm, isDefault: e.target.checked })}
            />
            Set as default wallet
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWalletModal(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Save Wallet
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal isOpen={transferModal} onClose={() => setTransferModal(false)} title="Transfer Between Wallets">
        <form onSubmit={submitTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">From Wallet</label>
            <select
              required
              value={transferForm.fromWalletId}
              onChange={(e) => setTransferForm({ ...transferForm, fromWalletId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatCurrency(w.currentBalancePaise)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">To Wallet</label>
            <select
              required
              value={transferForm.toWalletId}
              onChange={(e) => setTransferForm({ ...transferForm, toWalletId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatCurrency(w.currentBalancePaise)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Amount (INR) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={transferForm.amount}
              onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Note</label>
            <input
              type="text"
              value={transferForm.note}
              onChange={(e) => setTransferForm({ ...transferForm, note: e.target.value })}
              placeholder="e.g., ATM withdrawal, UPI top-up"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTransferModal(false)} className="px-4 py-2 text-sm rounded-lg border">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#1E3A5F] text-white">
              Execute Transfer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
