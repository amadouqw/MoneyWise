import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import dotenv from 'dotenv';
import {
  hashPassword,
  hashResetCode,
  issueAccessToken,
  requireAuth,
  revokeToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  createCategory,
  createDemoSessionUser,
  createTransaction,
  createUserWithDefaults,
  deleteCategory,
  deleteTransaction,
  findCategoryById,
  findUserByEmail,
  listCategories,
  listTransactions,
  toPublicUser,
  updateCategory,
  updateTransaction,
  updateUser,
} from './server/store.ts';
import type { CurrencyCode, TransactionType } from './server/types.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '256kb' }));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const ALLOWED_CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'CHF', 'CAD', 'MAD', 'XOF'];

function isTransactionType(val: unknown): val is TransactionType {
  return val === 'income' || val === 'expense';
}

function isCurrencyCode(val: unknown): val is CurrencyCode {
  return typeof val === 'string' && ALLOWED_CURRENCIES.includes(val as CurrencyCode);
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// --- AUTH ROUTES ---
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, currency, monthlyBudgetLimit } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      res.status(400).json({ error: 'Le nom doit contenir entre 2 et 80 caractères.' });
      return;
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim()) || email.length > 120) {
      res.status(400).json({ error: 'Adresse email invalide.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
      return;
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'Un compte existe déjà avec cette adresse email.' });
      return;
    }

    const budgetNum =
      typeof monthlyBudgetLimit === 'number' && Number.isFinite(monthlyBudgetLimit) && monthlyBudgetLimit >= 0
        ? Math.round(monthlyBudgetLimit * 100) / 100
        : 2000;

    const passwordHash = await hashPassword(password);
    const user = await createUserWithDefaults({
      name,
      email,
      passwordHash,
      currency: isCurrencyCode(currency) ? currency : 'EUR',
      monthlyBudgetLimit: budgetNum,
    });

    const token = issueAccessToken(user.id);
    res.status(201).json({ token, user: toPublicUser(user) });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Impossible de créer le compte pour le moment.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email et mot de passe requis.' });
      return;
    }

    const user = await findUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    const token = issueAccessToken(user.id);
    res.json({ token, user: toPublicUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Erreur lors de la connexion.' });
  }
});

app.post('/api/auth/demo', async (_req, res) => {
  try {
    const randomDemoHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
    const user = await createDemoSessionUser(randomDemoHash);
    const token = issueAccessToken(user.id);
    res.json({ token, user: toPublicUser(user) });
  } catch (err) {
    console.error('Demo auth error:', err);
    res.status(500).json({ error: 'Impossible d’ouvrir le compte démo.' });
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.tokenJti) {
    revokeToken(req.tokenJti);
  }
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
      res.status(400).json({ error: 'Veuillez saisir une adresse email valide.' });
      return;
    }

    const user = await findUserByEmail(email);
    if (!user) {
      res.json({
        ok: true,
        message: 'Si cette adresse est associée à un compte, un code de réinitialisation a été généré.',
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    await updateUser(user.id, {
      resetCodeHash: hashResetCode(code),
      resetCodeExpiresAt: Date.now() + 15 * 60 * 1000,
    });

    res.json({
      ok: true,
      message: 'Un code de vérification à 6 chiffres valable 15 minutes a été généré.',
      previewResetCode: process.env.SMTP_HOST ? undefined : code,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Erreur lors de la demande de réinitialisation.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body ?? {};
    if (typeof email !== 'string' || typeof code !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Tous les champs sont requis.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' });
      return;
    }

    const user = await findUserByEmail(email);
    if (!user || !user.resetCodeHash || !user.resetCodeExpiresAt || user.resetCodeExpiresAt < Date.now()) {
      res.status(400).json({ error: 'Code invalide ou expiré.' });
      return;
    }

    const incomingHash = Buffer.from(hashResetCode(code), 'hex');
    const storedHash = Buffer.from(user.resetCodeHash, 'hex');
    if (incomingHash.length !== storedHash.length || !crypto.timingSafeEqual(incomingHash, storedHash)) {
      res.status(400).json({ error: 'Code de vérification incorrect.' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    await updateUser(user.id, {
      passwordHash,
      resetCodeHash: undefined,
      resetCodeExpiresAt: undefined,
    });

    res.json({ ok: true, message: 'Mot de passe mis à jour avec succès.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Impossible de réinitialiser le mot de passe.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const { name, currency, monthlyBudgetLimit, alertsEnabled } = req.body ?? {};

    const updates: Parameters<typeof updateUser>[1] = {};
    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
        res.status(400).json({ error: 'Le nom doit contenir entre 2 et 80 caractères.' });
        return;
      }
      updates.name = name.trim();
    }
    if (currency !== undefined) {
      if (!isCurrencyCode(currency)) {
        res.status(400).json({ error: 'Devise non prise en charge.' });
        return;
      }
      updates.currency = currency;
    }
    if (monthlyBudgetLimit !== undefined) {
      if (typeof monthlyBudgetLimit !== 'number' || !Number.isFinite(monthlyBudgetLimit) || monthlyBudgetLimit < 0 || monthlyBudgetLimit > 10000000) {
        res.status(400).json({ error: 'Le seuil budgétaire doit être un montant positif.' });
        return;
      }
      updates.monthlyBudgetLimit = Math.round(monthlyBudgetLimit * 100) / 100;
    }
    if (alertsEnabled !== undefined) {
      if (typeof alertsEnabled !== 'boolean') {
        res.status(400).json({ error: 'Paramètre d’alerte invalide.' });
        return;
      }
      updates.alertsEnabled = alertsEnabled;
    }

    const updated = await updateUser(userId, updates);
    if (!updated) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    res.json({ user: toPublicUser(updated) });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Impossible de mettre à jour le profil.' });
  }
});

// --- CATEGORIES ROUTES ---
app.get('/api/categories', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const categories = await listCategories(req.authUser!.id);
    res.json({ categories });
  } catch (err) {
    console.error('List categories error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des catégories.' });
  }
});

app.post('/api/categories', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { name, type, color } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 48) {
      res.status(400).json({ error: 'Le nom de la catégorie doit contenir entre 2 et 48 caractères.' });
      return;
    }
    if (!isTransactionType(type)) {
      res.status(400).json({ error: 'Type de catégorie invalide.' });
      return;
    }
    const safeColor = typeof color === 'string' && HEX_COLOR_RE.test(color) ? color : '#0D9488';

    const existing = await listCategories(req.authUser!.id);
    if (existing.some((c) => c.type === type && c.name.toLowerCase() === name.trim().toLowerCase())) {
      res.status(409).json({ error: 'Une catégorie portant ce nom existe déjà pour ce type.' });
      return;
    }

    const category = await createCategory({
      userId: req.authUser!.id,
      name,
      type,
      color: safeColor,
    });
    res.status(201).json({ category });
  } catch (err) {
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Erreur lors de la création de la catégorie.' });
  }
});

app.patch('/api/categories/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id);
    const { name, color } = req.body ?? {};
    const updates: { name?: string; color?: string } = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 48) {
        res.status(400).json({ error: 'Nom de catégorie invalide.' });
        return;
      }
      updates.name = name;
    }
    if (color !== undefined) {
      if (typeof color !== 'string' || !HEX_COLOR_RE.test(color)) {
        res.status(400).json({ error: 'Couleur hexadécimale invalide.' });
        return;
      }
      updates.color = color;
    }

    const updated = await updateCategory(id, req.authUser!.id, updates);
    if (!updated) {
      res.status(404).json({ error: 'Catégorie introuvable.' });
      return;
    }
    res.json({ category: updated });
  } catch (err) {
    console.error('Update category error:', err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

app.delete('/api/categories/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await deleteCategory(String(req.params.id), req.authUser!.id);
    if (!result.deleted) {
      res.status(400).json({ error: result.reason });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression.' });
  }
});

// --- TRANSACTIONS ROUTES ---
app.get('/api/transactions', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    let items = await listTransactions(userId);
    const categories = await listCategories(userId);
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const month = typeof req.query.month === 'string' ? req.query.month : '';
    const year = typeof req.query.year === 'string' ? req.query.year : '';
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    if (/^\d{4}-\d{2}$/.test(month)) {
      items = items.filter((t) => t.date.startsWith(month));
    } else if (/^\d{4}$/.test(year)) {
      items = items.filter((t) => t.date.startsWith(year));
    }
    if (isTransactionType(type)) {
      items = items.filter((t) => t.type === type);
    }
    if (categoryId) {
      items = items.filter((t) => t.categoryId === categoryId);
    }
    if (search) {
      items = items.filter((t) => {
        const catName = catMap.get(t.categoryId)?.name.toLowerCase() ?? '';
        return t.description.toLowerCase().includes(search) || catName.includes(search);
      });
    }

    res.json({ transactions: items });
  } catch (err) {
    console.error('List transactions error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des transactions.' });
  }
});

app.post('/api/transactions', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const { type, amount, categoryId, description, date } = req.body ?? {};

    if (!isTransactionType(type)) {
      res.status(400).json({ error: 'Type de transaction invalide (revenu ou dépense).' });
      return;
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      res.status(400).json({ error: 'Le montant doit être supérieur à 0.' });
      return;
    }
    if (typeof categoryId !== 'string') {
      res.status(400).json({ error: 'Catégorie requise.' });
      return;
    }
    const category = await findCategoryById(categoryId, userId);
    if (!category || category.type !== type) {
      res.status(400).json({ error: 'Catégorie invalide ou incompatible avec le type sélectionné.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 1 || description.trim().length > 160) {
      res.status(400).json({ error: 'La description doit contenir entre 1 et 160 caractères.' });
      return;
    }
    if (typeof date !== 'string' || !DATE_RE.test(date)) {
      res.status(400).json({ error: 'Format de date invalide (AAAA-MM-JJ attendu).' });
      return;
    }

    const transaction = await createTransaction({
      userId,
      type,
      amount,
      categoryId,
      description,
      date,
    });
    res.status(201).json({ transaction });
  } catch (err) {
    console.error('Create transaction error:', err);
    res.status(500).json({ error: 'Impossible d’enregistrer la transaction.' });
  }
});

app.patch('/api/transactions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const id = String(req.params.id);
    const { type, amount, categoryId, description, date } = req.body ?? {};

    const updates: Parameters<typeof updateTransaction>[2] = {};
    if (type !== undefined) {
      if (!isTransactionType(type)) {
        res.status(400).json({ error: 'Type invalide.' });
        return;
      }
      updates.type = type;
    }
    if (amount !== undefined) {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
        res.status(400).json({ error: 'Montant invalide.' });
        return;
      }
      updates.amount = amount;
    }
    if (categoryId !== undefined) {
      if (typeof categoryId !== 'string') {
        res.status(400).json({ error: 'Catégorie invalide.' });
        return;
      }
      const cat = await findCategoryById(categoryId, userId);
      if (!cat) {
        res.status(400).json({ error: 'Catégorie introuvable.' });
        return;
      }
      updates.categoryId = categoryId;
    }
    if (description !== undefined) {
      if (typeof description !== 'string' || description.trim().length < 1 || description.trim().length > 160) {
        res.status(400).json({ error: 'Description invalide.' });
        return;
      }
      updates.description = description;
    }
    if (date !== undefined) {
      if (typeof date !== 'string' || !DATE_RE.test(date)) {
        res.status(400).json({ error: 'Date invalide.' });
        return;
      }
      updates.date = date;
    }

    const updated = await updateTransaction(id, userId, updates);
    if (!updated) {
      res.status(404).json({ error: 'Transaction introuvable.' });
      return;
    }
    res.json({ transaction: updated });
  } catch (err) {
    console.error('Update transaction error:', err);
    res.status(500).json({ error: 'Impossible de modifier la transaction.' });
  }
});

app.delete('/api/transactions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const deleted = await deleteTransaction(String(req.params.id), req.authUser!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Transaction introuvable.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete transaction error:', err);
    res.status(500).json({ error: 'Impossible de supprimer la transaction.' });
  }
});

// --- ANALYTICS ROUTE ---
app.get('/api/analytics/summary', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const allTransactions = await listTransactions(user.id);
    const categories = await listCategories(user.id);
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const mode = req.query.mode === 'year' ? 'year' : 'month';
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const defaultYear = String(now.getFullYear());

    const period =
      mode === 'year'
        ? (typeof req.query.period === 'string' && /^\d{4}$/.test(req.query.period) ? req.query.period : defaultYear)
        : (typeof req.query.period === 'string' && /^\d{4}-\d{2}$/.test(req.query.period) ? req.query.period : defaultMonth);

    // Overall available balance across all history
    let allTimeIncome = 0;
    let allTimeExpense = 0;
    for (const tx of allTransactions) {
      if (tx.type === 'income') allTimeIncome += tx.amount;
      else allTimeExpense += tx.amount;
    }
    const availableBalance = Math.round((allTimeIncome - allTimeExpense) * 100) / 100;

    // Period-filtered transactions
    const periodTx = allTransactions.filter((t) => t.date.startsWith(period));
    let periodIncome = 0;
    let periodExpense = 0;
    const expenseByCatMap = new Map<string, number>();

    for (const tx of periodTx) {
      if (tx.type === 'income') {
        periodIncome += tx.amount;
      } else {
        periodExpense += tx.amount;
        expenseByCatMap.set(tx.categoryId, (expenseByCatMap.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }

    periodIncome = Math.round(periodIncome * 100) / 100;
    periodExpense = Math.round(periodExpense * 100) / 100;
    const periodNet = Math.round((periodIncome - periodExpense) * 100) / 100;
    const savingsRate = periodIncome > 0 ? Math.round(((periodIncome - periodExpense) / periodIncome) * 1000) / 10 : 0;

    const expenseByCategory = Array.from(expenseByCatMap.entries())
      .map(([catId, total]) => {
        const cat = catMap.get(catId);
        return {
          categoryId: catId,
          name: cat?.name ?? 'Autre',
          color: cat?.color ?? '#64748B',
          total: Math.round(total * 100) / 100,
          percentage: periodExpense > 0 ? Math.round((total / periodExpense) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Monthly series (either 12 months of selected year, or last 6 months ending at selected month)
    const monthlySeries: Array<{ month: string; label: string; income: number; expense: number; net: number }> = [];
    const monthFormatter = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' });

    if (mode === 'year') {
      const y = Number(period);
      for (let m = 0; m < 12; m++) {
        const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
        let inc = 0;
        let exp = 0;
        for (const tx of allTransactions) {
          if (tx.date.startsWith(ym)) {
            if (tx.type === 'income') inc += tx.amount;
            else exp += tx.amount;
          }
        }
        monthlySeries.push({
          month: ym,
          label: monthFormatter.format(new Date(y, m, 1)),
          income: Math.round(inc * 100) / 100,
          expense: Math.round(exp * 100) / 100,
          net: Math.round((inc - exp) * 100) / 100,
        });
      }
    } else {
      const [yStr, mStr] = period.split('-');
      const endYear = Number(yStr);
      const endMonthIdx = Number(mStr) - 1;
      for (let offset = 5; offset >= 0; offset--) {
        const d = new Date(endYear, endMonthIdx - offset, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        let inc = 0;
        let exp = 0;
        for (const tx of allTransactions) {
          if (tx.date.startsWith(ym)) {
            if (tx.type === 'income') inc += tx.amount;
            else exp += tx.amount;
          }
        }
        monthlySeries.push({
          month: ym,
          label: monthFormatter.format(d),
          income: Math.round(inc * 100) / 100,
          expense: Math.round(exp * 100) / 100,
          net: Math.round((inc - exp) * 100) / 100,
        });
      }
    }

    // Current month budget alert status
    const currentMonthTx = allTransactions.filter((t) =>
      t.date.startsWith(mode === 'month' ? period : defaultMonth)
    );
    const trackedMonthExpense = Math.round(
      currentMonthTx.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0) * 100
    ) / 100;
    const budgetLimit = user.monthlyBudgetLimit;
    const budgetUsageRatio = budgetLimit > 0 ? trackedMonthExpense / budgetLimit : 0;
    const budgetStatus =
      !user.alertsEnabled || budgetLimit <= 0
        ? 'disabled'
        : trackedMonthExpense > budgetLimit
          ? 'exceeded'
          : budgetUsageRatio >= 0.85
            ? 'warning'
            : 'ok';

    res.json({
      period,
      mode,
      availableBalance,
      periodIncome,
      periodExpense,
      periodNet,
      savingsRate,
      expenseByCategory,
      monthlySeries,
      recentTransactions: periodTx.slice(0, 8),
      budgetAlert: {
        status: budgetStatus,
        limit: budgetLimit,
        spent: trackedMonthExpense,
        remaining: Math.round((budgetLimit - trackedMonthExpense) * 100) / 100,
        percentage: Math.round(budgetUsageRatio * 1000) / 10,
      },
    });
  } catch (err) {
    console.error('Analytics summary error:', err);
    res.status(500).json({ error: 'Erreur lors du calcul des indicateurs.' });
  }
});

// --- VITE / STATIC SERVING ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MoneyWise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
