export type TransactionType = 'income' | 'expense';

export type CurrencyCode = 'EUR' | 'USD' | 'CHF' | 'CAD' | 'MAD' | 'XOF';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  currency: CurrencyCode;
  monthlyBudgetLimit: number;
  alertsEnabled: boolean;
  resetCodeHash?: string;
  resetCodeExpiresAt?: number;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  currency: CurrencyCode;
  monthlyBudgetLimit: number;
  alertsEnabled: boolean;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseState {
  users: UserRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
}
