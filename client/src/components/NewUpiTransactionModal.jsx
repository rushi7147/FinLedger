import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Smartphone, Sparkles, Check, AlertCircle } from 'lucide-react';
import Modal from './Modal';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { parseVoiceExpense, toDateInputString } from '../utils/formatters';
import { buildAndroidLaunchTarget, generateClientTrRef } from '../utils/upiIntent';

export default function NewUpiTransactionModal({
  isOpen,
  onClose,
  onSaved,
  onStartUpiRedirect,
}) {
  const { toast } = useToast();
  const [categories, setCategories] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [merchants, setMerchants] = useState([]);
  const [upiLaunching, setUpiLaunching] = useState(false);
  const [savingIncome, setSavingIncome] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [trRef, setTrRef] = useState('');
  const [resolvedVpa, setResolvedVpa] = useState(null);

  // Voice Input state
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [recognizedText, setRecognizedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [voiceStatusMsg, setVoiceStatusMsg] = useState('');
  const [showVoiceFallback, setShowVoiceFallback] = useState(false);
  const [fallbackText, setFallbackText] = useState('');
  const recognitionRef = useRef(null);

  const [form, setForm] = useState({
    type: 'EXPENSE',
    amount: '',
    merchantId: '',
    merchantName: '',
    categoryId: '',
    description: '',
    date: toDateInputString(new Date()),
    walletId: '',
  });

  useEffect(() => {
    if (!isOpen) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      setListening(false);
      return;
    }

    setIdempotencyKey(`upi-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setTrRef(generateClientTrRef());
    setResolvedVpa(null);
    setRecognizedText('');
    setInterimText('');
    setVoiceStatusMsg('');
    setShowVoiceFallback(false);
    setFallbackText('');

    Promise.all([api.get('/categories'), api.get('/wallets'), api.get('/merchants')])
      .then(([cRes, wRes, mRes]) => {
        const cats = cRes.data.categories || [];
        const wals = wRes.data.wallets || [];
        const mers = mRes.data.merchants || [];
        setCategories(cats);
        setWallets(wals);
        setMerchants(mers);

        const defaultCat =
          cats.find((c) => c.type === 'EXPENSE' && c.name === 'Food & Dining') ||
          cats.find((c) => c.type === 'EXPENSE');
        const defaultWal = wals.find((w) => w.type === 'UPI') || wals.find((w) => w.isDefault) || wals[0];

        setForm({
          type: 'EXPENSE',
          amount: '',
          merchantId: '',
          merchantName: '',
          categoryId: defaultCat?.id || '',
          description: '',
          date: toDateInputString(new Date()),
          walletId: defaultWal?.id || '',
        });
      })
      .catch(() => toast('Failed to load form options', 'error'));
  }, [isOpen, toast]);

  // Pre-resolve optional server-configured recipient VPA asynchronously while the user fills the form,
  // so clicking Pay UPI executes the Android intent launch synchronously without any `await` delay.
  useEffect(() => {
    if (!isOpen || form.type !== 'EXPENSE') return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get('/payments/resolve-target', {
          params: { merchantName: form.merchantName.trim() },
        })
        .then(({ data }) => {
          if (!cancelled) {
            setResolvedVpa(data?.recipientVpa || null);
          }
        })
        .catch(() => {
          if (!cancelled) setResolvedVpa(null);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, form.type, form.merchantName]);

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

  const populateFromTranscript = (textToParse) => {
    const clean = String(textToParse || '').trim();
    if (!clean) return;
    setRecognizedText(clean);
    const parsed = parseVoiceExpense(clean, categories);

    const matchedMerchant = parsed.merchantName
      ? merchants.find((m) => m.name.toLowerCase() === parsed.merchantName.toLowerCase())
      : null;

    setForm((prev) => ({
      ...prev,
      type: 'EXPENSE',
      amount: parsed.amount || prev.amount,
      merchantName: matchedMerchant ? matchedMerchant.name : parsed.merchantName || prev.merchantName,
      merchantId: matchedMerchant ? matchedMerchant.id : prev.merchantId,
      categoryId: parsed.categoryId || prev.categoryId,
      description: parsed.description || prev.description,
      date: parsed.date || prev.date,
    }));

    toast('Voice details filled — review or edit before tapping Pay UPI.', 'info');
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  };

  const startVoiceRecognition = async () => {
    if (listening) {
      stopListening();
      return;
    }

    setVoiceStatusMsg('');

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setVoiceStatusMsg('Voice input requires HTTPS on mobile browsers. You can type your phrase or fields manually.');
      setShowVoiceFallback(true);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceStatusMsg('Speech recognition is unavailable in this browser. Use the text input below or enter fields manually.');
      setShowVoiceFallback(true);
      return;
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (permErr) {
        const denied = permErr?.name === 'NotAllowedError' || permErr?.name === 'PermissionDeniedError';
        setVoiceStatusMsg(
          denied
            ? 'Microphone permission denied. Allow microphone access in browser settings or type manually.'
            : 'Could not access microphone. Please type your details manually.'
        );
        setShowVoiceFallback(true);
        return;
      }
    }

    const recognition = new SpeechRecognition();
    recognition.lang = voiceLang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let finalTranscript = '';

    recognition.onstart = () => {
      setListening(true);
      setInterimText('');
      setRecognizedText('');
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const segment = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscript += ` ${segment}`;
        } else {
          interim += ` ${segment}`;
        }
      }
      if (interim.trim()) setInterimText(interim.trim());
      if (finalTranscript.trim()) {
        setInterimText('');
        populateFromTranscript(finalTranscript.trim());
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceStatusMsg('Microphone permission denied. Allow microphone access or type your details manually.');
      } else if (event.error === 'no-speech') {
        setVoiceStatusMsg('No speech detected. Tap the microphone to try again or type manually.');
      } else {
        setVoiceStatusMsg(`Speech recognition error (${event.error}). Type manually below.`);
      }
      setShowVoiceFallback(true);
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognition.start();
    } catch {
      setListening(false);
      setVoiceStatusMsg('Could not start speech recognition. Type manually below.');
      setShowVoiceFallback(true);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (upiLaunching || savingIncome) return;

    const numAmount = Number(form.amount);
    if (!form.amount || !Number.isFinite(numAmount) || numAmount <= 0) {
      toast('Please enter a valid amount greater than 0.', 'error');
      return;
    }
    const merchantLabel = (resolvedMerchant?.name || form.merchantName).trim();
    if (form.type === 'EXPENSE' && !merchantLabel) {
      toast('Please enter the merchant name.', 'error');
      return;
    }
    if (!form.categoryId || !form.walletId) {
      toast('Please select a category and wallet.', 'error');
      return;
    }

    if (form.type === 'INCOME') {
      setSavingIncome(true);
      try {
        const desc = form.description.trim() || merchantLabel || 'Income received';
        await api.post('/transactions', {
          type: 'INCOME',
          amount: numAmount,
          categoryId: form.categoryId,
          description: desc,
          merchantName: merchantLabel || null,
          merchantId: resolvedMerchant?.id || null,
          date: form.date,
          paymentMethod: 'UPI',
          walletId: form.walletId,
          entrySource: 'MANUAL',
          paymentStatus: 'COMPLETED',
          idempotencyKey,
        });
        toast('Income recorded.');
        onSaved?.();
        onClose();
      } catch (err) {
        toast(err.response?.data?.message || 'Failed to save income', 'error');
      } finally {
        setSavingIncome(false);
      }
      return;
    }

    // IMPORTANT FOR ANDROID CHROME:
    // Launch the Android UPI chooser synchronously in the genuine user-click stack BEFORE
    // waiting on network calls so Chrome never revokes transient user activation.
    setUpiLaunching(true);
    const desc = form.description.trim() || `Payment to ${merchantLabel}`;
    const activeTrRef = trRef || generateClientTrRef();
    const launchTarget = buildAndroidLaunchTarget({
      recipientVpa: resolvedVpa,
      merchantName: merchantLabel,
      amount: numAmount,
      trRef: activeTrRef,
      note: form.description.trim() || desc,
    });

    const initiatePayload = {
      merchantId: resolvedMerchant?.id || null,
      merchantName: merchantLabel,
      amount: numAmount,
      description: desc,
      note: form.description.trim() || desc,
      upiApp: 'OTHER',
      trRef: activeTrRef,
      idempotencyKey,
      createExpenseIfMissing: true,
      categoryId: form.categoryId,
      walletId: form.walletId,
      date: form.date,
    };

    onClose();
    onStartUpiRedirect?.({
      payload: initiatePayload,
      launchTarget,
      idempotencyKey,
      trRef: activeTrRef,
      onSaved,
    });
    setUpiLaunching(false);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="New Transaction (Pay UPI)"
      subtitle="Speak or enter details, then tap Pay UPI — voice never pays automatically"
      maxWidth="max-w-lg"
    >
      {/* Voice Input Card */}
      <div className="mb-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 font-medium">
            <Sparkles className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400 shrink-0" />
            <span>Voice Input</span>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              disabled={listening}
              aria-label="Voice language"
              className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">हिन्दी (Hindi)</option>
            </select>

            <button
              type="button"
              onClick={startVoiceRecognition}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                listening
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-[#1E3A5F] text-white hover:bg-[#162d4a]'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {listening ? 'Stop Listening' : 'Speak'}
            </button>
          </div>
        </div>

        {listening && (
          <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
            <span>
              Listening ({voiceLang === 'hi-IN' ? 'Hindi' : 'English'})... e.g. &ldquo;Pay 500 rupees to Reliance Store for groceries&rdquo;
            </span>
          </div>
        )}

        {interimText && (
          <p className="text-xs italic text-slate-500">Hearing: &ldquo;{interimText}&rdquo;</p>
        )}

        {recognizedText && (
          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Recognized: &ldquo;{recognizedText}&rdquo;
            </p>
            <p className="text-[11px] text-slate-500">
              Review or edit any field below before tapping Pay UPI.
            </p>
          </div>
        )}

        {voiceStatusMsg && (
          <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{voiceStatusMsg}</span>
          </div>
        )}

        {(showVoiceFallback || (!listening && !recognizedText)) && (
          <div className="flex gap-2">
            <input
              type="text"
              value={fallbackText}
              onChange={(e) => setFallbackText(e.target.value)}
              placeholder='Or type: "Pay 500 rupees to Reliance Store for groceries"'
              className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                if (fallbackText.trim()) {
                  populateFromTranscript(fallbackText.trim());
                  setFallbackText('');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-800 text-white hover:bg-slate-700"
            >
              Parse
            </button>
          </div>
        )}
      </div>

      {/* Transaction Form */}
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
              className="w-full px-3 py-2.5 text-base font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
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
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {/* Merchant Name */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Merchant Name {form.type === 'EXPENSE' ? '*' : ''}
          </label>
          <input
            type="text"
            required={form.type === 'EXPENSE'}
            list="upi-saved-merchants"
            value={form.merchantName}
            onChange={(e) => handleMerchantChange(e.target.value)}
            placeholder="e.g. Reliance Store, Amazon, Restaurant"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <datalist id="upi-saved-merchants">
            {merchants.map((m) => (
              <option key={m.id} value={m.name} />
            ))}
          </datalist>
        </div>

        {/* Category & Wallet */}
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
              Wallet *
            </label>
            <select
              required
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

        {/* Description / Note */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Description / Note
          </label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="e.g. Grocery purchase, Lunch"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="pt-2 space-y-2 border-t border-slate-100 dark:border-slate-800">
          {form.type === 'EXPENSE' ? (
            <button
              type="submit"
              disabled={upiLaunching}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#162d4a] shadow-sm disabled:opacity-60 transition"
            >
              <Smartphone className="w-4 h-4" />
              {upiLaunching ? 'Preparing UPI Payment...' : 'Pay UPI'}
            </button>
          ) : (
            <button
              type="submit"
              disabled={savingIncome}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-sm disabled:opacity-60 transition"
            >
              <Check className="w-4 h-4" />
              {savingIncome ? 'Saving...' : 'Save Income'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-700"
          >
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
