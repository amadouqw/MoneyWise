import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  FileText,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { exportMonthlyReportPdf } from '../lib/export';
import { formatDateFr, formatMoney, formatMonthLabel, getCurrentMonthStr } from '../lib/format';
import type { AnalyticsSummary, Category, Transaction } from '../types';

export function DashboardPage() {
  const { user, apiFetch } = useAuth();
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthStr);
  const [selectedYear, setSelectedYear] = useState<string>(String(new Date().getFullYear()));
  const [chartKind, setChartKind] = useState<'bar' | 'area'>('bar');

  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const activePeriod = mode === 'month' ? selectedMonth : selectedYear;

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumData, catData, txData] = await Promise.all([
        apiFetch<AnalyticsSummary>(`/api/analytics/summary?mode=${mode}&period=${encodeURIComponent(activePeriod)}`),
        apiFetch<{ categories: Category[] }>('/api/categories'),
        apiFetch<{ transactions: Transaction[] }>('/api/transactions'),
      ]);
      setSummary(sumData);
      setCategories(catData.categories);
      setAllTransactions(txData.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du tableau de bord.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, mode, activePeriod]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    for (const tx of allTransactions) {
      years.add(tx.date.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [allTransactions]);

  const currency = user?.currency ?? 'EUR';

  const handleDownloadMonthlyReport = () => {
    if (!user) return;
    const targetMonth = mode === 'month' ? selectedMonth : getCurrentMonthStr();
    exportMonthlyReportPdf({
      month: targetMonth,
      transactions: allTransactions,
      categories,
      user,
    });
  };

  return (
    <AppShell
      title="Tableau de bord"
      subtitle={mode === 'month' ? formatMonthLabel(selectedMonth) : `Année ${selectedYear}`}
    >
      {/* Toolbar: Period Filter + Monthly Report Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('month')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'month'
                  ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Par mois
            </button>
            <button
              type="button"
              onClick={() => setMode('year')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'year'
                  ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Par année
            </button>
          </div>

          {mode === 'month' ? (
            <input
              type="month"
              aria-label="Sélectionner le mois"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthStr())}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          ) : (
            <select
              aria-label="Sélectionner l’année"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={handleDownloadMonthlyReport}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Rapport mensuel PDF</span>
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Budget Alert Banner (US015) */}
      {summary && (summary.budgetAlert.status === 'exceeded' || summary.budgetAlert.status === 'warning') && (
        <div
          role="status"
          className={`mb-6 p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            summary.budgetAlert.status === 'exceeded'
              ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-100'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                summary.budgetAlert.status === 'exceeded'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-medium">
                {summary.budgetAlert.status === 'exceeded'
                  ? 'Alerte budget dépassé'
                  : 'Seuil budgétaire presque atteint'}
              </p>
              <p className="mt-0.5 opacity-90 font-mono tabular-nums text-xs sm:text-sm">
                Dépenses : {formatMoney(summary.budgetAlert.spent, currency)} sur un plafond de{' '}
                {formatMoney(summary.budgetAlert.limit, currency)} ({summary.budgetAlert.percentage} %)
              </p>
            </div>
          </div>
          <Link
            to="/profile"
            className="text-xs font-medium underline underline-offset-4 whitespace-nowrap self-start sm:self-center"
          >
            Ajuster le seuil
          </Link>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !summary ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse p-5"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            <div className="lg:col-span-5 h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          </div>
        </div>
      ) : summary ? (
        <div className="space-y-6">
          {/* 4-Column KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Indicateurs financiers">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Solde disponible</span>
                <Wallet className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </div>
              <p
                className={`mt-2.5 text-2xl font-semibold font-mono tabular-nums ${
                  summary.availableBalance >= 0
                    ? 'text-slate-900 dark:text-white'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatMoney(summary.availableBalance, currency)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Cumul global calculé automatiquement
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Revenus ({mode === 'month' ? 'mois' : 'année'})</span>
                <ArrowUpRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatMoney(summary.periodIncome, currency, true)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Entrées confirmées sur la période
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Dépenses ({mode === 'month' ? 'mois' : 'année'})</span>
                <ArrowDownRight className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                -{formatMoney(summary.periodExpense, currency)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {summary.expenseByCategory.length} catégorie(s) actives
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Flux net &amp; épargne</span>
                <TrendingUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </div>
              <p
                className={`mt-2.5 text-2xl font-semibold font-mono tabular-nums ${
                  summary.periodNet >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatMoney(summary.periodNet, currency, true)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Taux d’épargne : {summary.savingsRate} %
              </p>
            </div>
          </section>

          {/* Charts Section */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Monthly Trend Chart */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Évolution revenus et dépenses
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {mode === 'month' ? '6 derniers mois glissants' : `12 mois de ${selectedYear}`}
                  </p>
                </div>
                <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setChartKind('bar')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      chartKind === 'bar'
                        ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Barres
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartKind('area')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      chartKind === 'area'
                        ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Courbe
                  </button>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartKind === 'bar' ? (
                    <BarChart data={summary.monthlySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(value) => formatMoney(Number(value ?? 0), currency)}
                        contentStyle={{
                          borderRadius: '0.5rem',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="income" name="Revenus" fill="#16A34A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" name="Dépenses" fill="#E11D48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <AreaChart data={summary.monthlySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(value) => formatMoney(Number(value ?? 0), currency)}
                        contentStyle={{
                          borderRadius: '0.5rem',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="income"
                        name="Revenus"
                        stroke="#16A34A"
                        fill="#16A34A"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="expense"
                        name="Dépenses"
                        stroke="#E11D48"
                        fill="#E11D48"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            {/* Expense Breakdown Donut */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col">
              <div className="mb-4">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Dépenses par catégorie
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Répartition sur la période sélectionnée
                </p>
              </div>

              {summary.expenseByCategory.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Aucune dépense enregistrée sur cette période.
                  </p>
                  <Link
                    to="/add"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                  >
                    <Plus className="w-4 h-4" />
                    Ajouter une dépense
                  </Link>
                </div>
              ) : (
                <>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary.expenseByCategory}
                          dataKey="total"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={54}
                          outerRadius={82}
                          paddingAngle={2}
                        >
                          {summary.expenseByCategory.map((entry) => (
                            <Cell key={entry.categoryId} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => formatMoney(Number(value ?? 0), currency)}
                          contentStyle={{
                            borderRadius: '0.5rem',
                            border: '1px solid #e2e8f0',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                    {summary.expenseByCategory.slice(0, 5).map((item) => (
                      <li key={item.categoryId} className="py-2 flex items-center justify-between text-xs sm:text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                          <span className="text-slate-400 dark:text-slate-500">{item.percentage} %</span>
                          <span className="font-medium text-slate-900 dark:text-white">
                            {formatMoney(item.total, currency)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </section>

          {/* Recent Transactions */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Opérations récentes
                </h2>
              </div>
              <Link
                to="/transactions"
                className="text-xs sm:text-sm font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
              >
                Tout voir
              </Link>
            </div>

            {summary.recentTransactions.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Aucune transaction enregistrée pour cette période.
                </p>
                <Link
                  to="/add"
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter ma première transaction
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.recentTransactions.map((tx) => {
                  const cat = catMap.get(tx.categoryId);
                  const isIncome = tx.type === 'income';
                  return (
                    <div
                      key={tx.id}
                      className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {tx.description}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{cat?.name ?? 'Autre'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatDateFr(tx.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{isIncome ? 'Revenu' : 'Dépense'}</span>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-semibold font-mono tabular-nums whitespace-nowrap ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatMoney(isIncome ? tx.amount : -tx.amount, currency, true)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
