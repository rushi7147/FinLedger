import { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import AddTransactionChoiceModal from './components/AddTransactionChoiceModal';
import ManualTransactionModal from './components/ManualTransactionModal';
import NewUpiTransactionModal from './components/NewUpiTransactionModal';
import UpiPaymentModal from './components/UpiPaymentModal';
import UpiResultModal from './components/UpiResultModal';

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
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [newUpiModalOpen, setNewUpiModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [upiContext, setUpiContext] = useState(null);
  const [activeResult, setActiveResult] = useState(null); // { paymentAttemptId, unavailable, unsupportedDevice, requiresRecipientDetails }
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
        if (parsed?.paymentAttemptId && Date.now() - parsed.startedAt < 30 * 60 * 1000) {
          setActiveResult({
            paymentAttemptId: parsed.paymentAttemptId,
            unavailable: false,
            unsupportedDevice: false,
            requiresRecipientDetails: false,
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
   * Direct Android UPI Redirection (no payment gateway, no QR codes):
   * - If no configured recipient VPA exists, shows a clear explanation without generating an invalid link.
   * - On non-Android/desktop devices, explains that direct UPI app launching requires a compatible Android phone.
   * - On Android Chrome with a valid upiUri, launches the system UPI app chooser via standard `upi://pay`
   *   so the user chooses Google Pay, PhonePe, Paytm, BHIM, etc., and shows the result screen on return.
   */
  const startUpiRedirect = useCallback((paymentAttempt, requiresRecipientDetails = false) => {
    cleanupRef.current?.();
    setActiveResult(null);

    if (requiresRecipientDetails || !paymentAttempt?.upiUri) {
      setActiveResult({
        paymentAttemptId: paymentAttempt.id,
        unavailable: false,
        unsupportedDevice: false,
        requiresRecipientDetails: true,
      });
      return;
    }

    const isAndroid = /Android/i.test(navigator.userAgent);
    if (!isAndroid) {
      setActiveResult({
        paymentAttemptId: paymentAttempt.id,
        unavailable: false,
        unsupportedDevice: true,
        requiresRecipientDetails: false,
      });
      return;
    }

    sessionStorage.setItem(
      'finledger_active_upi_tx',
      JSON.stringify({ paymentAttemptId: paymentAttempt.id, startedAt: Date.now() })
    );

    const targetUri = paymentAttempt.upiUri;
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
      setActiveResult({
        paymentAttemptId: paymentAttempt.id,
        unavailable,
        unsupportedDevice: false,
        requiresRecipientDetails: false,
      });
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
    }, 1500);

    cleanupRef.current = cleanup;

    try {
      window.location.assign(targetUri);
    } catch {
      // Fallback timer displays result screen with direct Open UPI App Chooser link
    }
  }, []);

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
        unavailable={Boolean(activeResult?.unavailable)}
        unsupportedDevice={Boolean(activeResult?.unsupportedDevice)}
        requiresRecipientDetails={Boolean(activeResult?.requiresRecipientDetails)}
        onClose={() => setActiveResult(null)}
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
