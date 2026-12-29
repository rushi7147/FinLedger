import { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import AddTransactionChoiceModal from './components/AddTransactionChoiceModal';
import ManualTransactionModal from './components/ManualTransactionModal';
import NewUpiTransactionModal from './components/NewUpiTransactionModal';
import UpiPaymentModal from './components/UpiPaymentModal';
import UpiResultModal from './components/UpiResultModal';
import { initiatePendingPaymentKeepalive } from './services/api';
import { getBestAndroidLaunchUrl, isAndroidDevice } from './utils/upiIntent';

import {
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import DashboardPage from './pages/DashboardPage';
import TransactionsPage from './pages/TransactionsPage';
import WalletsPage from './pages/WalletsPage';
import MerchantsUpiPage from './pages/MerchantsUpiPage';
import CategoriesPage from './pages/CategoriesPage';
import BudgetsPage from './pages/BudgetsPage';
import RecurringPage from './pages/RecurringPage';
import SubscriptionsPage from './pages/SubscriptionsPage';
import ReportsPage from './pages/ReportsPage';
import InsightsPage from './pages/InsightsPage';
import AssistantPage from './pages/AssistantPage';
import ReceiptScannerPage from './pages/ReceiptScannerPage';
import ExportPage from './pages/ExportPage';
import SettingsPage from './pages/SettingsPage';

function ProtectedShell() {
  const { toast } = useToast();
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [newUpiModalOpen, setNewUpiModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [upiContext, setUpiContext] = useState(null);
  const [activeResult, setActiveResult] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const cleanupRef = useRef(null);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  const openChoice = () => {
    setChoiceOpen(true);
  };

  const openPreviousManual = () => {
    setChoiceOpen(false);
    setEditingTx(null);
    setManualModalOpen(true);
  };

  const openNewUpi = () => {
    setChoiceOpen(false);
    setNewUpiModalOpen(true);
  };

  const openEditTx = (tx) => {
    setEditingTx(tx);
    setManualModalOpen(true);
  };

  const launchUpi = (ctx) => {
    setUpiContext(ctx || { merchant: null, transaction: null });
  };

  // Restore pending UPI payment result screen if Android browser reloaded while in UPI app
  useEffect(() => {
    const raw = sessionStorage.getItem('finledger_active_upi_tx');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if ((parsed?.paymentAttemptId || parsed?.idempotencyKey) && Date.now() - parsed.startedAt < 30 * 60 * 1000) {
          setActiveResult({
            paymentAttemptId: parsed.paymentAttemptId || null,
            idempotencyKey: parsed.idempotencyKey || null,
            unavailable: false,
            unsupportedDevice: !isAndroidDevice(),
            requiresRecipientDetails: Boolean(parsed.requiresRecipientDetails),
            launchMode: parsed.launchMode || 'GENERIC_CHOOSER',
            androidIntentUri: parsed.androidIntentUri || null,
            fallbackSchemeUri: parsed.fallbackSchemeUri || null,
            optimisticSummary: parsed.optimisticSummary || null,
          });
        } else {
          sessionStorage.removeItem('finledger_active_upi_tx');
        }
      } catch {
        sessionStorage.removeItem('finledger_active_upi_tx');
      }
    }
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  /**
   * Synchronous Android UPI Redirection (no payment gateway, no QR codes):
   * - Starts keepalive POST /api/payments/initiate without blocking the click call stack.
   * - Synchronously triggers Android `intent://` (or `upi://` for Firefox) in the genuine user gesture
   *   so Chrome on Android never revokes user activation and opens the installed UPI app chooser.
   * - On non-Android devices, skips redirect and displays the preserved Pending transaction.
   */
  const startUpiRedirect = useCallback(
    ({ payload, launchTarget, idempotencyKey, trRef, onSaved }) => {
      cleanupRef.current?.();
      setActiveResult(null);

      const optimisticSummary = {
        merchantName: payload.merchantName,
        description: payload.description,
        amountPaise: Math.round(Number(payload.amount) * 100),
        trRef,
        status: 'PENDING',
      };

      const sessionState = {
        paymentAttemptId: null,
        idempotencyKey,
        trRef,
        startedAt: Date.now(),
        requiresRecipientDetails: Boolean(launchTarget.requiresRecipientDetails),
        launchMode: launchTarget.launchMode,
        androidIntentUri: launchTarget.androidIntentUri,
        fallbackSchemeUri: launchTarget.fallbackSchemeUri,
        optimisticSummary,
      };
      sessionStorage.setItem('finledger_active_upi_tx', JSON.stringify(sessionState));

      const initiatePromise = initiatePendingPaymentKeepalive(payload)
        .then((data) => {
          onSaved?.();
          bumpRefresh();
          const updatedSession = {
            ...sessionState,
            paymentAttemptId: data.paymentAttempt.id,
            requiresRecipientDetails: Boolean(data.requiresRecipientDetails),
            launchMode: data.launchMode || launchTarget.launchMode,
            androidIntentUri: data.androidIntentUri || launchTarget.androidIntentUri,
            fallbackSchemeUri: data.fallbackSchemeUri || launchTarget.fallbackSchemeUri,
          };
          sessionStorage.setItem('finledger_active_upi_tx', JSON.stringify(updatedSession));
          setActiveResult((prev) =>
            prev
              ? {
                  ...prev,
                  paymentAttemptId: data.paymentAttempt.id,
                  requiresRecipientDetails: Boolean(data.requiresRecipientDetails),
                  launchMode: data.launchMode || prev.launchMode,
                  androidIntentUri: data.androidIntentUri || prev.androidIntentUri,
                  fallbackSchemeUri: data.fallbackSchemeUri || prev.fallbackSchemeUri,
                }
              : prev
          );
          return data;
        })
        .catch((err) => {
          toast(err.response?.data?.message || err.message || 'Could not save pending transaction', 'error');
        });

      const android = isAndroidDevice();
      if (!android) {
        setActiveResult({
          paymentAttemptId: null,
          idempotencyKey,
          unavailable: false,
          unsupportedDevice: true,
          requiresRecipientDetails: Boolean(launchTarget.requiresRecipientDetails),
          launchMode: launchTarget.launchMode,
          androidIntentUri: launchTarget.androidIntentUri,
          fallbackSchemeUri: launchTarget.fallbackSchemeUri,
          optimisticSummary,
        });
        void initiatePromise;
        return;
      }

      const primaryLaunchUrl = getBestAndroidLaunchUrl(launchTarget);
      let didLeaveApp = false;
      let settled = false;

      const cleanup = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('pagehide', onBlur);
        window.removeEventListener('focus', onReturn);
        clearTimeout(fallbackTimer);
      };

      const showResult = (unavailable = false) => {
        if (settled) return;
        settled = true;
        cleanup();
        setActiveResult((prev) => ({
          paymentAttemptId: prev?.paymentAttemptId || null,
          idempotencyKey,
          unavailable,
          unsupportedDevice: false,
          requiresRecipientDetails: Boolean(launchTarget.requiresRecipientDetails),
          launchMode: prev?.launchMode || launchTarget.launchMode,
          androidIntentUri: prev?.androidIntentUri || launchTarget.androidIntentUri,
          fallbackSchemeUri: prev?.fallbackSchemeUri || launchTarget.fallbackSchemeUri,
          optimisticSummary,
        }));
      };

      const onBlur = () => {
        didLeaveApp = true;
      };

      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          didLeaveApp = true;
        } else if (document.visibilityState === 'visible' && didLeaveApp) {
          showResult(false);
        }
      };

      const onReturn = () => {
        if (didLeaveApp) {
          showResult(false);
        }
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('blur', onBlur);
      window.addEventListener('pagehide', onBlur);
      window.addEventListener('focus', onReturn);

      const fallbackTimer = setTimeout(() => {
        if (settled) return;
        if (!didLeaveApp && document.visibilityState === 'visible') {
          showResult(true);
        }
      }, 1800);

      cleanupRef.current = cleanup;

      // Synchronous redirect while the user click gesture is still active
      try {
        window.location.href = primaryLaunchUrl;
      } catch {
        // Fallback timer will open result screen with direct clickable chooser links
      }

      void initiatePromise;
    },
    [toast]
  );

  return (
    <DashboardLayout onFloatingAdd={openChoice}>
      <Routes>
        <Route path="/" element={<DashboardPage onQuickAdd={openChoice} refreshKey={refreshKey} />} />
        <Route
          path="/transactions"
          element={
            <TransactionsPage
              onAdd={openChoice}
              onEdit={openEditTx}
              onLaunchUpi={launchUpi}
              refreshKey={refreshKey}
            />
          }
        />
        <Route path="/wallets" element={<WalletsPage refreshKey={refreshKey} />} />
        <Route
          path="/merchants"
          element={<MerchantsUpiPage onLaunchUpi={launchUpi} refreshKey={refreshKey} />}
        />
        <Route path="/categories" element={<CategoriesPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/recurring" element={<RecurringPage />} />
        <Route path="/subscriptions" element={<SubscriptionsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/assistant" element={<AssistantPage onDataMutated={bumpRefresh} />} />
        <Route path="/receipt-scanner" element={<ReceiptScannerPage onSaved={bumpRefresh} />} />
        <Route path="/export" element={<ExportPage />} />
        <Route path="/profile" element={<SettingsPage mode="profile" />} />
        <Route path="/settings" element={<SettingsPage mode="settings" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <AddTransactionChoiceModal
        isOpen={choiceOpen}
        onClose={() => setChoiceOpen(false)}
        onSelectPrevious={openPreviousManual}
        onSelectNewUpi={openNewUpi}
      />

      <ManualTransactionModal
        isOpen={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        initialData={editingTx}
        onSaved={bumpRefresh}
      />

      <NewUpiTransactionModal
        isOpen={newUpiModalOpen}
        onClose={() => setNewUpiModalOpen(false)}
        onSaved={bumpRefresh}
        onStartUpiRedirect={startUpiRedirect}
      />

      <UpiResultModal
        paymentAttemptId={activeResult?.paymentAttemptId || null}
        idempotencyKey={activeResult?.idempotencyKey || null}
        unavailable={Boolean(activeResult?.unavailable)}
        unsupportedDevice={Boolean(activeResult?.unsupportedDevice)}
        requiresRecipientDetails={Boolean(activeResult?.requiresRecipientDetails)}
        launchMode={activeResult?.launchMode || 'GENERIC_CHOOSER'}
        androidIntentUri={activeResult?.androidIntentUri || null}
        fallbackSchemeUri={activeResult?.fallbackSchemeUri || null}
        optimisticSummary={activeResult?.optimisticSummary || null}
        onClose={() => {
          sessionStorage.removeItem('finledger_active_upi_tx');
          setActiveResult(null);
        }}
        onUpdated={bumpRefresh}
      />

      <UpiPaymentModal
        isOpen={Boolean(upiContext)}
        onClose={() => setUpiContext(null)}
        initialMerchant={upiContext?.merchant || null}
        linkedTransaction={upiContext?.transaction || null}
        onPaymentUpdated={bumpRefresh}
      />
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <ProtectedShell />
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
