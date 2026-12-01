import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, FileSpreadsheet, FileText, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  exportMonthlyReportPdf,
  exportTransactionsCsv,
  exportTransactionsExcel,
  exportTransactionsPdf,
} from '../lib/export';
import { getCurrentMonthStr } from '../lib/format';
import type { Category, CurrencyCode, Transaction, TransactionType } from '../types';

const COLOR_SWATCHES = ['#0F172A', '#10B981', '#0284C7', '#F59E0B', '#6366F1', '#EC4899', '#14B8A6', '#E11D48'];

export function ProfilePage() {
  const { user, apiFetch, updateProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [name, setName] = useState(user?.name ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(user?.currency ?? 'EUR');
  const [monthlyBudgetLimit, setMonthlyBudgetLimit] = useState(String(user?.monthlyBudgetLimit ?? 2000));
  const [alertsEnabled, setAlertsEnabled] = useState(user?.alertsEnabled ?? true);
  const [profileStatus, setProfileStatus] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<TransactionType>('expense');
  const [newCatColor, setNewCatColor] = useState('#10B981');
  const [catError, setCatError] = useState('');

  const [reportMonth, setReportMonth] = useState(getCurrentMonthStr);

  const loadData = useCallback(async () => {
    try {
      const [catRes, txRes] = await Promise.all([
        apiFetch<{ categories: Category[] }>('/api/categories'),
        apiFetch<{ transactions: Transaction[] }>('/api/transactions'),
      ]);
      setCategories(catRes.categories);
      setTransactions(txRes.transactions);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Erreur chargement des données.');
    }
  }, [apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileStatus('');
    setProfileError('');
    setSavingProfile(true);
    try {
      await updateProfile({
        name: name.trim(),
        currency,
        monthlyBudgetLimit: Number(monthlyBudgetLimit) || 0,
        alertsEnabled,
      });
      setProfileStatus('Paramètres enregistrés.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Mise à jour impossible.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCatError('');
    if (!newCatName.trim()) return;
    try {
      const res = await apiFetch<{ category: Category }>('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName.trim(), type: newCatType, color: newCatColor }),
      });
      setCategories((prev) => [...prev, res.category].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
      setNewCatName('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Erreur création catégorie.');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setCatError('');
    try {
      await apiFetch(`/api/categories/${id}`, { method: 'DELETE' });
      setCategories((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  return (
    <AppShell
      title="Profil & Exports"
      subtitle="Gérez vos préférences budgétaires, vos catégories personnalisées et vos rapports."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account & Budget Alert Settings */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Paramètres du compte &amp; Alertes budget
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Recevez une alerte visuelle dès que vos dépenses approchent ou dépassent votre plafond mensuel.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nom affiché
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-currency" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Devise principale
                </label>
                <select
                  id="prof-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="EUR">EUR (€)</option>
                  <option value="USD">USD ($)</option>
                  <option value="CHF">CHF</option>
                  <option value="CAD">CAD ($)</option>
                  <option value="MAD">MAD</option>
                  <option value="XOF">XOF (FCFA)</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-budget" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Seuil mensuel ({currency})
                </label>
                <input
                  id="prof-budget"
                  type="number"
                  min="0"
                  step="50"
                  value={monthlyBudgetLimit}
                  onChange={(e) => setMonthlyBudgetLimit(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center gap-3 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={alertsEnabled}
                onChange={(e) => setAlertsEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <span className="text-sm text-slate-700 dark:text-slate-300">
                Activer les alertes de dépassement budgétaire
              </span>
            </label>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-sm text-slate-700 dark:text-slate-300">Apparence de l’interface</span>
              <button
                type="button"
                onClick={toggleTheme}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'}
              </button>
            </div>

            {profileError && <p className="text-sm text-rose-600 dark:text-rose-400">{profileError}</p>}
            {profileStatus && <p className="text-sm text-emerald-600 dark:text-emerald-400">{profileStatus}</p>}

            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingProfile ? 'Enregistrement…' : 'Enregistrer les paramètres'}
            </button>
          </form>
        </section>

        {/* Export & Monthly Reports */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Rapports mensuels &amp; Exportation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Générez un rapport mensuel complet en PDF ou exportez votre historique comptable.
            </p>

            <div className="mt-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <label htmlFor="rep-month" className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Rapport financier mensuel (PDF)
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="rep-month"
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value || getCurrentMonthStr())}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white font-mono tabular-nums"
                />
                <button
                  type="button"
                  disabled={!user}
                  onClick={() =>
                    user &&
                    exportMonthlyReportPdf({
                      month: reportMonth,
                      transactions,
                      categories,
                      user,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  <span>Générer le rapport PDF</span>
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Export complet ({transactions.length} transactions)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  disabled={!user || transactions.length === 0}
                  onClick={() => user && exportTransactionsPdf(transactions, categories, user)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>PDF global</span>
                </button>
                <button
                  type="button"
                  disabled={transactions.length === 0}
                  onClick={() => exportTransactionsExcel(transactions, categories, currency)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={transactions.length === 0}
                  onClick={() => exportTransactionsCsv(transactions, categories, currency)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4 text-slate-500" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Custom Categories Manager */}
        <section className="lg:col-span-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Catégories personnalisées
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Créez vos propres catégories de revenus et de dépenses pour affiner vos graphiques.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddCategory} className="flex flex-col md:flex-row gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nom de la catégorie (ex : Voyages, Épargne…)"
              className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              required
            />
            <select
              aria-label="Type de catégorie"
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as TransactionType)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="expense">Dépense</option>
              <option value="income">Revenu</option>
            </select>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewCatColor(hex)}
                  aria-label={`Choisir la couleur ${hex}`}
                  className={`w-7 h-7 rounded-md flex items-center justify-center ${
                    newCatColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {newCatColor === hex && <Check className="w-3.5 h-3.5 text-white" />}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter</span>
            </button>
          </form>

          {catError && (
            <p className="mt-3 text-sm text-rose-600 dark:text-rose-400" role="alert">
              {catError}
            </p>
          )}

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            {(['expense', 'income'] as const).map((grpType) => {
              const list = categories.filter((c) => c.type === grpType);
              return (
                <div key={grpType}>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                    {grpType === 'expense' ? 'Catégories de dépenses' : 'Catégories de revenus'} ({list.length})
                  </h3>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                    {list.map((cat) => (
                      <li key={cat.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: cat.color }}
                            aria-hidden="true"
                          />
                          <span className="text-slate-900 dark:text-white truncate">{cat.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id)}
                          aria-label={`Supprimer ${cat.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
