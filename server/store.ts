import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  CategoryRecord,
  CurrencyCode,
  DatabaseState,
  PublicUser,
  TransactionRecord,
  TransactionType,
  UserRecord,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'moneywise-db.json');

let memoryState: DatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

const DEFAULT_CATEGORIES: Array<{ name: string; type: TransactionType; color: string }> = [
  { name: 'Loyer & Logement', type: 'expense', color: '#0F172A' },
  { name: 'Alimentation', type: 'expense', color: '#10B981' },
  { name: 'Transport', type: 'expense', color: '#0284C7' },
  { name: 'Loisirs & Sorties', type: 'expense', color: '#F59E0B' },
  { name: 'Factures & Abonnements', type: 'expense', color: '#6366F1' },
  { name: 'Santé', type: 'expense', color: '#EC4899' },
  { name: 'Salaire', type: 'income', color: '#16A34A' },
  { name: 'Freelance', type: 'income', color: '#0D9488' },
  { name: 'Investissements', type: 'income', color: '#2563EB' },
];

async function ensureLoaded(): Promise<DatabaseState> {
  if (memoryState) return memoryState;

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    memoryState = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch {
    memoryState = { users: [], categories: [], transactions: [] };
    await persistState(memoryState);
  }

  return memoryState;
}

async function persistState(state: DatabaseState): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    await fs.rename(tmpFile, DB_FILE);
  });
  return writeQueue;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    currency: user.currency,
    monthlyBudgetLimit: user.monthlyBudgetLimit,
    alertsEnabled: user.alertsEnabled,
    createdAt: user.createdAt,
  };
}

export async function findUserByEmail(email: string): Promise<UserRecord | undefined> {
  const db = await ensureLoaded();
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === normalized);
}

export async function findUserById(id: string): Promise<UserRecord | undefined> {
  const db = await ensureLoaded();
  return db.users.find((u) => u.id === id);
}

export async function createUserWithDefaults(params: {
  name: string;
  email: string;
  passwordHash: string;
  currency?: CurrencyCode;
  monthlyBudgetLimit?: number;
}): Promise<UserRecord> {
  const db = await ensureLoaded();
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: crypto.randomUUID(),
    name: params.name.trim(),
    email: params.email.trim().toLowerCase(),
    passwordHash: params.passwordHash,
    currency: params.currency ?? 'EUR',
    monthlyBudgetLimit: params.monthlyBudgetLimit ?? 2000,
    alertsEnabled: true,
    createdAt: now,
  };

  db.users.push(user);

  for (const cat of DEFAULT_CATEGORIES) {
    db.categories.push({
      id: crypto.randomUUID(),
      userId: user.id,
      name: cat.name,
      type: cat.type,
      color: cat.color,
      isDefault: true,
      createdAt: now,
    });
  }

  await persistState(db);
  return user;
}

export async function updateUser(
  userId: string,
  updates: Partial<Pick<UserRecord, 'name' | 'currency' | 'monthlyBudgetLimit' | 'alertsEnabled' | 'passwordHash' | 'resetCodeHash' | 'resetCodeExpiresAt'>>
): Promise<UserRecord | null> {
  const db = await ensureLoaded();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.currency !== undefined) user.currency = updates.currency;
  if (updates.monthlyBudgetLimit !== undefined) user.monthlyBudgetLimit = updates.monthlyBudgetLimit;
  if (updates.alertsEnabled !== undefined) user.alertsEnabled = updates.alertsEnabled;
  if (updates.passwordHash !== undefined) user.passwordHash = updates.passwordHash;
  if ('resetCodeHash' in updates) user.resetCodeHash = updates.resetCodeHash;
  if ('resetCodeExpiresAt' in updates) user.resetCodeExpiresAt = updates.resetCodeExpiresAt;

  await persistState(db);
  return user;
}

export async function listCategories(userId: string): Promise<CategoryRecord[]> {
  const db = await ensureLoaded();
  return db.categories
    .filter((c) => c.userId === userId)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export async function findCategoryById(id: string, userId: string): Promise<CategoryRecord | undefined> {
  const db = await ensureLoaded();
  return db.categories.find((c) => c.id === id && c.userId === userId);
}

export async function createCategory(params: {
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
}): Promise<CategoryRecord> {
  const db = await ensureLoaded();
  const cat: CategoryRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    name: params.name.trim(),
    type: params.type,
    color: params.color,
    isDefault: false,
    createdAt: new Date().toISOString(),
  };
  db.categories.push(cat);
  await persistState(db);
  return cat;
}

export async function updateCategory(
  id: string,
  userId: string,
  updates: Partial<Pick<CategoryRecord, 'name' | 'color'>>
): Promise<CategoryRecord | null> {
  const db = await ensureLoaded();
  const cat = db.categories.find((c) => c.id === id && c.userId === userId);
  if (!cat) return null;
  if (updates.name !== undefined) cat.name = updates.name.trim();
  if (updates.color !== undefined) cat.color = updates.color;
  await persistState(db);
  return cat;
}

export async function deleteCategory(id: string, userId: string): Promise<{ deleted: boolean; reason?: string }> {
  const db = await ensureLoaded();
  const index = db.categories.findIndex((c) => c.id === id && c.userId === userId);
  if (index === -1) return { deleted: false, reason: 'Catégorie introuvable.' };

  const usedInTx = db.transactions.some((t) => t.userId === userId && t.categoryId === id);
  if (usedInTx) {
    return {
      deleted: false,
      reason: 'Cette catégorie est utilisée par des transactions existantes. Réaffectez ou supprimez ces transactions d’abord.',
    };
  }

  db.categories.splice(index, 1);
  await persistState(db);
  return { deleted: true };
}

export async function listTransactions(userId: string): Promise<TransactionRecord[]> {
  const db = await ensureLoaded();
  return db.transactions
    .filter((t) => t.userId === userId)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export async function createTransaction(params: {
  userId: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description: string;
  date: string;
}): Promise<TransactionRecord> {
  const db = await ensureLoaded();
  const now = new Date().toISOString();
  const tx: TransactionRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    type: params.type,
    amount: Math.round(params.amount * 100) / 100,
    categoryId: params.categoryId,
    description: params.description.trim(),
    date: params.date,
    createdAt: now,
    updatedAt: now,
  };
  db.transactions.push(tx);
  await persistState(db);
  return tx;
}

export async function updateTransaction(
  id: string,
  userId: string,
  updates: Partial<Pick<TransactionRecord, 'type' | 'amount' | 'categoryId' | 'description' | 'date'>>
): Promise<TransactionRecord | null> {
  const db = await ensureLoaded();
  const tx = db.transactions.find((t) => t.id === id && t.userId === userId);
  if (!tx) return null;

  if (updates.type !== undefined) tx.type = updates.type;
  if (updates.amount !== undefined) tx.amount = Math.round(updates.amount * 100) / 100;
  if (updates.categoryId !== undefined) tx.categoryId = updates.categoryId;
  if (updates.description !== undefined) tx.description = updates.description.trim();
  if (updates.date !== undefined) tx.date = updates.date;
  tx.updatedAt = new Date().toISOString();

  await persistState(db);
  return tx;
}

export async function deleteTransaction(id: string, userId: string): Promise<boolean> {
  const db = await ensureLoaded();
  const index = db.transactions.findIndex((t) => t.id === id && t.userId === userId);
  if (index === -1) return false;
  db.transactions.splice(index, 1);
  await persistState(db);
  return true;
}

export async function createDemoSessionUser(passwordHash: string): Promise<UserRecord> {
  const demoEmail = 'demo@moneywise.fr';
  const existing = await findUserByEmail(demoEmail);
  if (existing) {
    return existing;
  }

  const user = await createUserWithDefaults({
    name: 'Camille Laurent',
    email: demoEmail,
    passwordHash,
    currency: 'EUR',
    monthlyBudgetLimit: 2100,
  });

  const db = await ensureLoaded();
  const cats = db.categories.filter((c) => c.userId === user.id);
  const byName = (name: string) => cats.find((c) => c.name === name)?.id ?? cats[0].id;

  const now = new Date();
  const formatMonthDate = (monthsAgo: number, day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, Math.min(day, 28));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };

  const sampleEntries: Array<{
    monthsAgo: number;
    day: number;
    type: TransactionType;
    amount: number;
    category: string;
    description: string;
  }> = [
    // Current month (exceeds 2100 EUR slightly to demonstrate alert!)
    { monthsAgo: 0, day: 1, type: 'income', amount: 3150, category: 'Salaire', description: 'Salaire mensuel — Studio Horizon' },
    { monthsAgo: 0, day: 2, type: 'expense', amount: 950, category: 'Loyer & Logement', description: 'Loyer appartement T2' },
    { monthsAgo: 0, day: 4, type: 'expense', amount: 142.8, category: 'Alimentation', description: 'Courses hebdomadaires Biocoop' },
    { monthsAgo: 0, day: 6, type: 'expense', amount: 84.5, category: 'Transport', description: 'Pass Navigo mensuel' },
    { monthsAgo: 0, day: 8, type: 'income', amount: 680, category: 'Freelance', description: 'Audit UX client Atelier Nord' },
    { monthsAgo: 0, day: 10, type: 'expense', amount: 129.9, category: 'Factures & Abonnements', description: 'Électricité, fibre et forfait mobile' },
    { monthsAgo: 0, day: 12, type: 'expense', amount: 196.4, category: 'Alimentation', description: 'Marché & courses semaine 2' },
    { monthsAgo: 0, day: 14, type: 'expense', amount: 245, category: 'Loisirs & Sorties', description: 'Week-end escapade et dîner' },
    { monthsAgo: 0, day: 16, type: 'expense', amount: 68, category: 'Santé', description: 'Consultation & pharmacie' },
    { monthsAgo: 0, day: 18, type: 'expense', amount: 365, category: 'Loisirs & Sorties', description: 'Billets de train & festival' },

    // Month -1
    { monthsAgo: 1, day: 1, type: 'income', amount: 3150, category: 'Salaire', description: 'Salaire mensuel — Studio Horizon' },
    { monthsAgo: 1, day: 3, type: 'expense', amount: 950, category: 'Loyer & Logement', description: 'Loyer appartement T2' },
    { monthsAgo: 1, day: 7, type: 'expense', amount: 340.2, category: 'Alimentation', description: 'Courses du mois' },
    { monthsAgo: 1, day: 11, type: 'expense', amount: 84.5, category: 'Transport', description: 'Pass Navigo mensuel' },
    { monthsAgo: 1, day: 14, type: 'income', amount: 420, category: 'Freelance', description: 'Maquette landing page' },
    { monthsAgo: 1, day: 18, type: 'expense', amount: 124.9, category: 'Factures & Abonnements', description: 'Énergie & télécoms' },
    { monthsAgo: 1, day: 22, type: 'expense', amount: 185, category: 'Loisirs & Sorties', description: 'Cinéma, livres et restaurants' },

    // Month -2
    { monthsAgo: 2, day: 1, type: 'income', amount: 3150, category: 'Salaire', description: 'Salaire mensuel — Studio Horizon' },
    { monthsAgo: 2, day: 2, type: 'expense', amount: 950, category: 'Loyer & Logement', description: 'Loyer appartement T2' },
    { monthsAgo: 2, day: 9, type: 'expense', amount: 312.4, category: 'Alimentation', description: 'Supermarché & boulangerie' },
    { monthsAgo: 2, day: 15, type: 'income', amount: 195, category: 'Investissements', description: 'Dividendes ETF trimestriels' },
    { monthsAgo: 2, day: 19, type: 'expense', amount: 138, category: 'Factures & Abonnements', description: 'Internet, électricité & assurance' },
    { monthsAgo: 2, day: 24, type: 'expense', amount: 210, category: 'Transport', description: 'Trajet TGV Lyon' },

    // Month -3
    { monthsAgo: 3, day: 1, type: 'income', amount: 3000, category: 'Salaire', description: 'Salaire mensuel — Studio Horizon' },
    { monthsAgo: 3, day: 2, type: 'expense', amount: 950, category: 'Loyer & Logement', description: 'Loyer appartement T2' },
    { monthsAgo: 3, day: 10, type: 'expense', amount: 295.6, category: 'Alimentation', description: 'Courses alimentaires' },
    { monthsAgo: 3, day: 16, type: 'income', amount: 850, category: 'Freelance', description: 'Atelier design système' },
    { monthsAgo: 3, day: 21, type: 'expense', amount: 160, category: 'Loisirs & Sorties', description: 'Abonnement sport & sorties' },

    // Month -4
    { monthsAgo: 4, day: 1, type: 'income', amount: 3000, category: 'Salaire', description: 'Salaire mensuel — Studio Horizon' },
    { monthsAgo: 4, day: 3, type: 'expense', amount: 950, category: 'Loyer & Logement', description: 'Loyer appartement T2' },
    { monthsAgo: 4, day: 12, type: 'expense', amount: 330, category: 'Alimentation', description: 'Courses et restauration' },
    { monthsAgo: 4, day: 20, type: 'expense', amount: 120, category: 'Factures & Abonnements', description: 'Abonnements numériques & énergie' },

    // Month -5
    { monthsAgo: 5, day: 1, type: 'income', amount: 3000, category: 'Salaire', description: 'Salaire mensuel — Studio Horizon' },
    { monthsAgo: 5, day: 3, type: 'expense', amount: 950, category: 'Loyer & Logement', description: 'Loyer appartement T2' },
    { monthsAgo: 5, day: 14, type: 'expense', amount: 280, category: 'Alimentation', description: 'Courses alimentaires' },
    { monthsAgo: 5, day: 19, type: 'income', amount: 310, category: 'Freelance', description: 'Mission conseil' },
    { monthsAgo: 5, day: 25, type: 'expense', amount: 145, category: 'Santé', description: 'Optique & mutuelle' },
  ];

  const createdAt = new Date().toISOString();
  for (const item of sampleEntries) {
    db.transactions.push({
      id: crypto.randomUUID(),
      userId: user.id,
      type: item.type,
      amount: item.amount,
      categoryId: byName(item.category),
      description: item.description,
      date: formatMonthDate(item.monthsAgo, item.day),
      createdAt,
      updatedAt: createdAt,
    });
  }

  await persistState(db);
  return user;
}
