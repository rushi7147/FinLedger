import { useState, useEffect } from 'react';
import { Upload, ScanLine, CheckCircle2, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { paiseToInputValue, toDateInputString } from '../utils/formatters';

export default function ReceiptScannerPage({ onSaved }) {
  const { toast } = useToast();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);

  const [reviewForm, setReviewForm] = useState({
    merchantName: '',
    amount: '',
    taxAmount: '',
    date: toDateInputString(new Date()),
    description: '',
    categoryId: '',
    walletId: '',
    paymentMethod: 'UPI',
  });

  useEffect(() => {
    Promise.all([api.get('/categories?type=EXPENSE'), api.get('/wallets')]).then(([cRes, wRes]) => {
      setCategories(cRes.data.categories || []);
      setWallets(wRes.data.wallets || []);
    });
  }, []);

  const handleFileSelect = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setReceipt(null);
  };

  const handleScan = async (e) => {
    e.preventDefault();
    if (!file) return;
    setScanning(true);
    try {
      const formData = new FormData();
      formData.append('receipt', file);
      const { data } = await api.post('/receipts/scan', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const r = data.receipt;
      setReceipt(r);

      const suggestedCat =
        categories.find((c) => c.name.toLowerCase() === (r.suggestedCategory || '').toLowerCase()) ||
        categories[0];

      setReviewForm({
        merchantName: r.extractedMerchant || '',
        amount: r.extractedAmountPaise ? paiseToInputValue(r.extractedAmountPaise) : '',
        taxAmount: r.extractedTaxPaise ? paiseToInputValue(r.extractedTaxPaise) : '',
        date: toDateInputString(r.extractedDate),
        description: r.extractedDescription || '',
        categoryId: suggestedCat?.id || '',
        walletId: wallets[0]?.id || '',
        paymentMethod: 'UPI',
      });
      toast('Receipt scanned! Please review and edit fields before saving.');
    } catch (err) {
      toast(err.response?.data?.message || 'OCR scan failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const confirmAndSave = async (e) => {
    e.preventDefault();
    if (!reviewForm.amount || Number(reviewForm.amount) <= 0) {
      toast('Please verify or enter a valid total amount.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post('/transactions', {
        type: 'EXPENSE',
        amount: Number(reviewForm.amount),
        categoryId: reviewForm.categoryId,
        walletId: reviewForm.walletId,
        description: reviewForm.description || `Receipt: ${reviewForm.merchantName}`,
        date: reviewForm.date,
        paymentMethod: reviewForm.paymentMethod,
        notes: [
          reviewForm.merchantName ? `Merchant: ${reviewForm.merchantName}` : '',
          reviewForm.taxAmount ? `Tax/GST: ₹${reviewForm.taxAmount}` : '',
        ]
          .filter(Boolean)
          .join(' | '),
        receiptId: receipt?.id || null,
      });
      toast('Expense confirmed and saved from receipt!');
      setReceipt(null);
      setFile(null);
      setPreviewUrl('');
      onSaved?.();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save transaction', 'error');
    } finally {
      setSaving(false);
    }
  };

  const discardScan = async () => {
    if (receipt?.id) {
      await api.put(`/receipts/${receipt.id}/discard`).catch(() => {});
    }
    setReceipt(null);
    setFile(null);
    setPreviewUrl('');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Receipt Scanner (OCR)</h2>
        <p className="text-xs text-slate-500">
          Upload or capture a receipt image to extract merchant, amount, tax, and date. Nothing is saved until you review and confirm.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Area */}
        <form onSubmit={handleScan} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 cursor-pointer hover:border-[#1E3A5F] transition">
            <Upload className="w-8 h-8 text-slate-400 mb-2" />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {file ? file.name : 'Choose receipt image (PNG, JPG, WEBP)'}
            </span>
            <span className="text-xs text-slate-400 mt-1">Supports camera capture on mobile</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              capture="environment"
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>

          {previewUrl && (
            <img
              src={previewUrl}
              alt="Receipt preview"
              className="w-full max-h-64 object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50"
            />
          )}

          <button
            type="submit"
            disabled={!file || scanning}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E3A5F] text-white text-sm font-medium hover:bg-[#162d4a] disabled:opacity-50"
          >
            <ScanLine className="w-4 h-4" />
            {scanning ? 'Running OCR Extraction...' : 'Extract Receipt Details'}
          </button>
        </form>

        {/* Editable Review Form */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Review & Confirm Extracted Details
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Verify OCR values before creating an expense record
          </p>

          {!receipt ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400 text-center">
              Upload and scan a receipt on the left to populate this review form.
            </div>
          ) : (
            <form onSubmit={confirmAndSave} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Extracted Merchant</label>
                <input
                  type="text"
                  value={reviewForm.merchantName}
                  onChange={(e) => setReviewForm({ ...reviewForm, merchantName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Total Amount (INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={reviewForm.amount}
                    onChange={(e) => setReviewForm({ ...reviewForm, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tax / GST (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={reviewForm.taxAmount}
                    onChange={(e) => setReviewForm({ ...reviewForm, taxAmount: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={reviewForm.date}
                    onChange={(e) => setReviewForm({ ...reviewForm, date: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Suggested Category</label>
                  <select
                    value={reviewForm.categoryId}
                    onChange={(e) => setReviewForm({ ...reviewForm, categoryId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Wallet</label>
                  <select
                    value={reviewForm.walletId}
                    onChange={(e) => setReviewForm({ ...reviewForm, walletId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Payment Method</label>
                  <select
                    value={reviewForm.paymentMethod}
                    onChange={(e) => setReviewForm({ ...reviewForm, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="CREDIT_CARD">Credit Card</option>
                    <option value="DEBIT_CARD">Debit Card</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
                <input
                  type="text"
                  required
                  value={reviewForm.description}
                  onChange={(e) => setReviewForm({ ...reviewForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-between pt-3">
                <button
                  type="button"
                  onClick={discardScan}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Confirm & Save Expense'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
