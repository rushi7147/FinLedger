import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Sparkles, Check } from 'lucide-react';
import Modal from './Modal';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { parseVoiceExpense, paiseToInputValue, toDateInputString } from '../utils/formatters';

export default function ManualTransactionModal({
  isOpen,
  onClose,
  onSaved,
  initialData = null,
}) {
  const { toast } = useToast();
  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [merchants, setMerchants] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const [listening, setListening] = useState(false);
  const [voicePreview, setVoicePreview] = useState('');
  const [showVoiceFallback, setShowVoiceFallback] = useState(false);
  const [voiceTextInput, setVoiceTextInput] = useState('');
  const recognitionRef = useRef(null);

  const [form, setForm] = useState({
    type: 'EXPENSE',
    amount: '',
    merchantId: '',
    merchantName: '',
    categoryId: '',
    description: '',
    date: toDateInputString(new Date()),
    paymentMethod: 'CASH',
    walletId: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setIdempotencyKey(`manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setVoicePreview('');
    setShowVoiceFallback(false);

    Promise.all([api.get('/categories'), api.get('/wallets'), api.get('/merchants')])
      .then(([cRes, wRes, mRes]) => {
        const cats = cRes.data.categories || [];
        const wals = wRes.data.wallets || [];
        const mers = mRes.data.merchants || [];
        setCategories(cats);
        setWallets(wals);
        setMerchants(mers);

        if (initialData) {
          setForm({
            type: initialData.type || 'EXPENSE',
            amount: initialData.amountPaise ? paiseToInputValue(initialData.amountPaise) : (initialData.amount || ''),
            merchantId: initialData.merchantId || '',
            merchantName: initialData.merchantName || initialData.merchant?.name || '',
            categoryId:
              initialData.categoryId ||
              cats.find((c) => c.type === (initialData.type || 'EXPENSE'))?.id ||
              '',
            description: initialData.description || '',
            date: toDateInputString(initialData.date),
            paymentMethod: initialData.paymentMethod || 'CASH',
            walletId: initialData.walletId || wals[0]?.id || '',
          });
        } else {
          const defaultCat =
            cats.find((c) => c.type === 'EXPENSE' && c.name === 'Food & Dining') ||
            cats.find((c) => c.type === 'EXPENSE');
          const defaultWal = wals.find((w) => w.isDefault) || wals[0];
          setForm({
            type: 'EXPENSE',
            amount: '',
            merchantId: '',
            merchantName: '',
            categoryId: defaultCat?.id || '',
            description: '',
            date: toDateInputString(new Date()),
            paymentMethod: 'CASH',
            walletId: defaultWal?.id || '',
          });
        }
      })
      .catch(() => toast('Failed to load form options', 'error'));
  }, [isOpen, initialData, toast]);

  const filteredCategories = categories.filter((c) => c.type === form.type);

  const resolvedMerchant =
    merchants.find((m) => m.id === form.merchantId) ||
    merchants.find((m) => m.name.toLowerCase() === form.merchantName.trim().toLowerCase()) ||
    null;

  const handleTypeChange = (nextType) => {
    const firstCat = categories.find((c) => c.type === nextType);
    setForm((prev) => ({
      ...prev,
      type: nextType,
      categoryId: firstCat?.id || '',
      paymentMethod: nextType === 'INCOME' ? 'BANK_TRANSFER' : prev.paymentMethod,
    }));
  };

  const handleMerchantChange = (value) => {
    const matched = merchants.find((m) => m.name.toLowerCase() === value.trim().toLowerCase());
    setForm((prev) => ({
      ...prev,
      merchantName: value,
      merchantId: matched ? matched.id : '',
    }));
  };

  const applyVoiceTranscript = (transcript) => {
    setVoicePreview(transcript);
    const parsed = parseVoiceExpense(transcript, categories);
    setForm((prev) => ({
      ...prev,
      type: 'EXPENSE',
      amount: parsed.amount || prev.amount,
      description: parsed.description || prev.description,
      date: parsed.date || prev.date,
      categoryId: parsed.categoryId || prev.categoryId,
      paymentMethod: parsed.paymentMethod || prev.paymentMethod,
    }));
    toast('Voice details extracted — review before saving.', 'info');
  };

  const handleVoiceEntry = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setShowVoiceFallback(true);
      toast('Enter your voice phrase below to parse.', 'info');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setShowVoiceFallback(true);
      toast('Microphone unavailable. You can type the phrase instead.', 'error');
    };
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      if (transcript) applyVoiceTranscript(transcript);
    };

    recognition.start();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) {
      toast('Enter a valid amount greater than 0.', 'error');
      return;
    }
    if (!form.categoryId || !form.walletId) {
      toast('Please select a category and wallet.', 'error');
      return;
    }

    const finalDesc = form.description.trim() || form.merchantName.trim();
    if (!finalDesc) {
      toast('Please enter a description or merchant name.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        type: form.type,
        amount: Number(form.amount),
        categoryId: form.categoryId,
        description: finalDesc,
        merchantName: form.merchantName.trim() || null,
        merchantId: resolvedMerchant?.id || null,
        date: form.date,
        paymentMethod: form.paymentMethod,
        walletId: form.walletId,
        entrySource: initialData?.entrySource || 'MANUAL',
        paymentStatus: initialData?.paymentStatus || 'COMPLETED',
        idempotencyKey: initialData?.id ? undefined : idempotencyKey,
      };

      let savedTx;
      if (initialData?.id) {
        const { data } = await api.put(`/transactions/${initialData.id}`, payload);
        savedTx = data.transaction;
        toast('Transaction updated.');
      } else {
        const { data } = await api.post('/transactions', payload);
        savedTx = data.transaction;
        toast(data.duplicatePrevented ? 'Transaction already saved.' : 'Transaction saved.');
      }

      onSaved?.(savedTx);
      onClose();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save transaction', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData?.id ? 'Edit Transaction' : 'Previous Transaction (Manual Entry)'}
      subtitle={
        initialData?.id
          ? 'Update recorded transaction details'
          : 'Record a past transaction directly — no UPI app or UPI ID required'
      }
      maxWidth="max-w-lg"
    >
      {!initialData?.id && (
        <div className="mb-4 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-blue-400 shrink-0" />
              <span>Voice entry: &ldquo;Spent 250 on lunch yesterday&rdquo;</span>
            </div>
            <button
              type="button"
              onClick={handleVoiceEntry}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                listening ? 'bg-red-600 text-white' : 'bg-[#1E3A5F] text-white'
              }`}
            >
              {listening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
              {listening ? 'Stop' : 'Speak'}
            </button>
          </div>
          {voicePreview && (
            <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
              Heard: &ldquo;{voicePreview}&rdquo;
            </p>
          )}
          {showVoiceFallback && (
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={voiceTextInput}
                onChange={(e) => setVoiceTextInput(e.target.value)}
                placeholder="Type phrase e.g. Spent 250 on lunch yesterday"
                className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => voiceTextInput && applyVoiceTranscript(voiceTextInput)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white rounded-md"
              >
                Parse
              </button>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Transaction Type */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {['EXPENSE', 'INCOME'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeChange(t)}
              className={`py-2 text-sm font-medium rounded-md transition ${
                form.type === t
                  ? t === 'EXPENSE'
                    ? 'bg-white dark:bg-slate-900 text-red-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              {t === 'EXPENSE' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>

        {/* Amount & Transaction Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Amount (INR) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="0.00"
              className="w-full px-3 py-2 text-base font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Transaction Date *
            </label>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {/* Merchant Name */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Merchant Name
          </label>
          <input
            type="text"
            list="manual-saved-merchants"
            value={form.merchantName}
            onChange={(e) => handleMerchantChange(e.target.value)}
            placeholder="e.g. DMart, Swiggy, Local Store"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <datalist id="manual-saved-merchants">
            {merchants.map((m) => (
              <option key={m.id} value={m.name} />
            ))}
          </datalist>
        </div>

        {/* Category & Payment Method */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Category *
            </label>
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Payment Method *
            </label>
            <select
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CREDIT_CARD">Card (Credit)</option>
              <option value="DEBIT_CARD">Card (Debit)</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>

        {/* Wallet */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Wallet / Account *
          </label>
          <select
            required
            value={form.walletId}
            onChange={(e) => setForm({ ...form, walletId: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.type})
              </option>
            ))}
          </select>
        </div>

        {/* Description / Note */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Description / Note
          </label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="e.g. Monthly groceries, Salary credit"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a] disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            {submitting ? 'Saving...' : initialData?.id ? 'Update Transaction' : 'Save Transaction'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
