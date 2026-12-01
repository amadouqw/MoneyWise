import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { getTodayStr } from '../lib/format';
import type { Category, TransactionType } from '../types';

const PRESET_COLORS = ['#10B981', '#0284C7', '#F59E0B', '#6366F1', '#EC4899', '#0F172A'];

export function AddTransactionPage() {
  const { user, apiFetch } = useAuth();
  const navigate = useNavigate();

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayStr);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#10B981');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/api/categories')
      .then((res) => {
        setCategories(res.categories);
        const firstExpense = res.categories.find((c) => c.type === 'expense');
        if (firstExpense) setCategoryId(firstExpense.id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur chargement catégories.'));
  }, [apiFetch]);

  const filteredCategories = categories.filter((c) => c.type === type);

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const firstMatch = categories.find((c) => c.type === nextType);
    setCategoryId(firstMatch?.id ?? '');
  };

  const handleCreateCategory = async () => {
    if (!newCatName.trim()) return;
    setError('');
    try {
      const res = await apiFetch<{ category: Category }>('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName.trim(), type, color: newCatColor }),
      });
      setCategories((prev) => [...prev, res.category].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
      setCategoryId(res.category.id);
      setNewCatName('');
      setShowNewCat(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de créer la catégorie.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const numAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Veuillez saisir un montant valide supérieur à 0.');
      return;
    }
    if (!categoryId) {
      setError('Veuillez choisir une catégorie.');
      return;
    }
    if (!description.trim()) {
      setError('Veuillez saisir une description.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type,
          amount: numAmount,
          categoryId,
          description: description.trim(),
          date,
        }),
      });
      setSuccessMsg('Transaction enregistrée avec succès.');
      setAmount('');
      setDescription('');
      setTimeout(() => navigate('/transactions'), 600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Ajouter une transaction"
      subtitle="Enregistrez un nouveau revenu ou une dépense dans votre budget."
    >
      <div className="max-w-xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Type Switch */}
          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              Type d’opération
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => handleTypeSwitch('expense')}
                className={`py-2.5 text-sm font-medium rounded-md transition-colors ${
                  type === 'expense'
                    ? 'bg-white text-rose-600 dark:bg-slate-900 dark:text-rose-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Dépense
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('income')}
                className={`py-2.5 text-sm font-medium rounded-md transition-colors ${
                  type === 'income'
                    ? 'bg-white text-emerald-600 dark:bg-slate-900 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Revenu
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label htmlFor="add-amount" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Montant ({user?.currency ?? 'EUR'})
            </label>
            <input
              id="add-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-4 py-3 text-xl font-semibold font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Category + Quick Add */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="add-category" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Catégorie
              </label>
              <button
                type="button"
                onClick={() => setShowNewCat((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle catégorie</span>
              </button>
            </div>

            <select
              id="add-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            >
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            {showNewCat && (
              <div className="mt-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Créer une catégorie ({type === 'income' ? 'Revenu' : 'Dépense'})
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ex : Épargne, Cadeaux…"
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                  >
                    Ajouter
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  {PRESET_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewCatColor(hex)}
                      aria-label={`Couleur ${hex}`}
                      className={`w-6 h-6 rounded-md flex items-center justify-center ${
                        newCatColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {newCatColor === hex && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="add-description" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Description
            </label>
            <input
              id="add-description"
              type="text"
              maxLength={160}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={type === 'income' ? 'Ex : Virement salaire, Facture client…' : 'Ex : Courses supermarché, Loyer…'}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Date */}
          <div>
            <label htmlFor="add-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Date
            </label>
            <input
              id="add-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {error && (
            <p className="text-sm text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </p>
          )}
          {successMsg && (
            <p className="text-sm text-emerald-600 dark:text-emerald-400" role="status">
              {successMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-60"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer la transaction'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
