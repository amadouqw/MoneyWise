export type TransactionType = 'income' | 'expense';

export type CurrencyCode = 'EUR' | 'USD' | 'CHF' | 'CAD' | 'MAD' | 'XOF';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  currency: CurrencyCode;
  monthlyBudgetLimit: number;
  alertsEnabled: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description: string;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  total: number;
  percentage: number;
}

export interface MonthlySeriesItem {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface BudgetAlertInfo {
  status: 'disabled' | 'ok' | 'warning' | 'exceeded';
  limit: number;
  spent: number;
  remaining: number;
  percentage: number;
}

export interface AnalyticsSummary {
  period: string;
  mode: 'month' | 'year';
  availableBalance: number;
  periodIncome: number;
  periodExpense: number;
  periodNet: number;
  savingsRate: number;
  expenseByCategory: CategoryBreakdownItem[];
  monthlySeries: MonthlySeriesItem[];
  recentTransactions: Transaction[];
  budgetAlert: BudgetAlertInfo;
}
