import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield, Sun, Moon, Bell, KeyRound, UserCheck } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SettingsPage({ mode = 'settings' }) {
  const { user, updateUser } = useAuth();
  const { toast } = useToast();

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    defaultCurrency: user?.defaultCurrency || 'INR',
    currencyFormat: user?.currencyFormat || 'en-IN',
    dateFormat: user?.dateFormat || 'DD MMM YYYY',
    theme: user?.theme || 'light',
    notificationPrefs: user?.notificationPrefs || {
      budgetThreshold: true,
      budgetExceeded: true,
      upcomingRecurring: true,
      upcomingSubscriptions: true,
      pendingUpi: true,
      savingsMilestones: true,
    },
    exportPrefs: user?.exportPrefs || {
      defaultFormat: 'excel',
      includeNotes: true,
    },
  });

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { data } = await api.put('/auth/profile', profileForm);
      updateUser(data.user);
      toast('Preferences & profile saved.');
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      const { data } = await api.put('/auth/change-password', pwForm);
      toast(data.message);
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast(err.response?.data?.message || 'Password change failed', 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const toggleNotifPref = (key) => {
    setProfileForm((prev) => ({
      ...prev,
      notificationPrefs: {
        ...prev.notificationPrefs,
        [key]: !prev.notificationPrefs[key],
      },
    }));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {mode === 'profile' ? 'User Profile & Security' : 'Application Settings'}
        </h2>
        <p className="text-xs text-slate-500">
          Manage account preferences, display theme, notification alerts, and security
        </p>
      </div>

      {/* Profile & Preferences Form */}
      <form onSubmit={saveProfile} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <UserCheck className="w-4 h-4 text-[#1E3A5F]" />
          Profile & Display Preferences
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email Address</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Default Currency & Format</label>
            <select
              value={profileForm.currencyFormat}
              onChange={(e) => setProfileForm({ ...profileForm, currencyFormat: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="en-IN">INR (₹1,00,000.00 — Indian Formatting)</option>
              <option value="en-US">INR (₹100,000.00 — International Grouping)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date Format</label>
            <select
              value={profileForm.dateFormat}
              onChange={(e) => setProfileForm({ ...profileForm, dateFormat: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="DD MMM YYYY">27 Dec 2026</option>
              <option value="DD/MM/YYYY">27/12/2026</option>
              <option value="YYYY-MM-DD">2026-12-27</option>
            </select>
          </div>
        </div>

        {/* Light / Dark Theme */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-2">Interface Theme (Light Default)</label>
          <div className="inline-flex gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setProfileForm({ ...profileForm, theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md ${
                profileForm.theme === 'light' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setProfileForm({ ...profileForm, theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md ${
                profileForm.theme === 'dark' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>

        {/* Notification Settings */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Bell className="w-4 h-4 text-[#1E3A5F]" />
            Notification Preferences
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              ['budgetThreshold', 'Budget warning threshold reached'],
              ['budgetExceeded', 'Budget limit exceeded alerts'],
              ['upcomingRecurring', 'Upcoming recurring transactions'],
              ['upcomingSubscriptions', 'Upcoming subscription renewals'],
              ['pendingUpi', 'Pending UPI payment verifications'],
              ['savingsMilestones', 'Savings goal milestones (50% & 100%)'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profileForm.notificationPrefs[key])}
                  onChange={() => toggleNotifPref(key)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a]"
          >
            {savingProfile ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Change Password & Security */}
      <form onSubmit={changePassword} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <KeyRound className="w-4 h-4 text-[#1E3A5F]" />
          Change Password & Account Security
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            Protected with bcrypt hashing & strict per-user JWT isolation
          </span>
          <button
            type="submit"
            disabled={savingPw}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>

      {/* Quick Management Links */}
      <div className="flex flex-wrap gap-3 text-xs">
        <Link to="/categories" className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-medium hover:border-[#1E3A5F]">
          Manage Categories →
        </Link>
        <Link to="/wallets" className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-medium hover:border-[#1E3A5F]">
          Manage Wallets →
        </Link>
        <Link to="/export" className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-medium hover:border-[#1E3A5F]">
          Export Preferences & Reports →
        </Link>
      </div>
    </div>
  );
}
