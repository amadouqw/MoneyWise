import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { Category, CurrencyCode, Transaction, UserProfile } from '../types';
import { formatDateFr, formatMoney, formatMonthLabel } from './format';

function buildCategoryMap(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((c) => [c.id, c]));
}

export function exportTransactionsExcel(
  transactions: Transaction[],
  categories: Category[],
  currency: CurrencyCode,
  filename = 'moneywise-transactions.xlsx'
): void {
  const catMap = buildCategoryMap(categories);
  const rows = transactions.map((tx) => ({
    Date: tx.date,
    Type: tx.type === 'income' ? 'Revenu' : 'Dépense',
    Catégorie: catMap.get(tx.categoryId)?.name ?? 'Autre',
    Description: tx.description,
    Montant: tx.type === 'income' ? tx.amount : -tx.amount,
    Devise: currency,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 12 },
    { wch: 24 },
    { wch: 38 },
    { wch: 14 },
    { wch: 8 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');
  XLSX.writeFile(workbook, filename);
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  categories: Category[],
  currency: CurrencyCode,
  filename = 'moneywise-transactions.csv'
): void {
  const catMap = buildCategoryMap(categories);
  const rows = transactions.map((tx) => ({
    Date: tx.date,
    Type: tx.type === 'income' ? 'Revenu' : 'Dépense',
    Categorie: catMap.get(tx.categoryId)?.name ?? 'Autre',
    Description: tx.description,
    Montant: tx.type === 'income' ? tx.amount : -tx.amount,
    Devise: currency,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(worksheet, { FS: ';' });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTransactionsPdf(
  transactions: Transaction[],
  categories: Category[],
  user: UserProfile,
  subtitle = 'Relevé des transactions'
): void {
  const catMap = buildCategoryMap(categories);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const net = totalIncome - totalExpense;

  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('MoneyWise', 40, 46);

  doc.setFontSize(11);
  doc.setTextColor(100, 116, 139);
  doc.text(`${subtitle} — ${user.name} (${user.email})`, 40, 66);
  doc.text(`Généré le ${new Intl.DateTimeFormat('fr-FR').format(new Date())}`, 40, 82);

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Revenus : ${formatMoney(totalIncome, user.currency)}`, 40, 108);
  doc.text(`Dépenses : ${formatMoney(totalExpense, user.currency)}`, 210, 108);
  doc.text(`Solde net : ${formatMoney(net, user.currency, true)}`, 380, 108);

  autoTable(doc, {
    startY: 126,
    head: [['Date', 'Type', 'Catégorie', 'Description', 'Montant']],
    body: transactions.map((tx) => [
      formatDateFr(tx.date),
      tx.type === 'income' ? 'Revenu' : 'Dépense',
      catMap.get(tx.categoryId)?.name ?? 'Autre',
      tx.description,
      formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, user.currency, true),
    ]),
    styles: {
      fontSize: 9,
      cellPadding: 6,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      4: { halign: 'right' },
    },
  });

  doc.save('moneywise-transactions.pdf');
}

export function exportMonthlyReportPdf(params: {
  month: string;
  transactions: Transaction[];
  categories: Category[];
  user: UserProfile;
}): void {
  const { month, transactions, categories, user } = params;
  const catMap = buildCategoryMap(categories);
  const monthTx = transactions.filter((t) => t.date.startsWith(month));

  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const net = income - expense;
  const savingsRate = income > 0 ? ((net / income) * 100).toFixed(1) : '0.0';

  const catTotals = new Map<string, number>();
  for (const tx of monthTx) {
    if (tx.type === 'expense') {
      catTotals.set(tx.categoryId, (catTotals.get(tx.categoryId) ?? 0) + tx.amount);
    }
  }

  const categoryRows = Array.from(catTotals.entries())
    .map(([catId, total]) => ({
      name: catMap.get(catId)?.name ?? 'Autre',
      total,
      pct: expense > 0 ? ((total / expense) * 100).toFixed(1) : '0.0',
    }))
    .sort((a, b) => b.total - a.total);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const monthLabel = formatMonthLabel(month);

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 92, 'F');
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('MoneyWise — Rapport Mensuel', 40, 42);
  doc.setFontSize(11);
  doc.setTextColor(148, 163, 184);
  doc.text(`Période : ${monthLabel}  ·  Titulaire : ${user.name}`, 40, 66);

  // Summary block
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Synthèse financière', 40, 124);

  autoTable(doc, {
    startY: 134,
    head: [['Indicateur', 'Valeur']],
    body: [
      ['Total des revenus', formatMoney(income, user.currency)],
      ['Total des dépenses', formatMoney(expense, user.currency)],
      ['Flux net du mois', formatMoney(net, user.currency, true)],
      ["Taux d'épargne", `${savingsRate} %`],
      [
        'Seuil budgétaire mensuel',
        user.monthlyBudgetLimit > 0
          ? `${formatMoney(user.monthlyBudgetLimit, user.currency)} (${expense > user.monthlyBudgetLimit ? 'Dépassé' : 'Respecté'})`
          : 'Non défini',
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 7 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;

  // Category breakdown
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Répartition des dépenses par catégorie', 40, afterSummaryY + 28);

  autoTable(doc, {
    startY: afterSummaryY + 38,
    head: [['Catégorie', 'Part (%)', 'Montant']],
    body:
      categoryRows.length > 0
        ? categoryRows.map((c) => [c.name, `${c.pct} %`, formatMoney(c.total, user.currency)])
        : [['Aucune dépense enregistrée sur cette période', '—', formatMoney(0, user.currency)]],
    styles: { fontSize: 9.5, cellPadding: 6 },
    headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
  });

  const afterCatY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 400;

  // Detailed ledger
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Détail des opérations (${monthTx.length})`, 40, afterCatY + 28);

  autoTable(doc, {
    startY: afterCatY + 38,
    head: [['Date', 'Type', 'Catégorie', 'Description', 'Montant']],
    body:
      monthTx.length > 0
        ? monthTx.map((tx) => [
            formatDateFr(tx.date),
            tx.type === 'income' ? 'Revenu' : 'Dépense',
            catMap.get(tx.categoryId)?.name ?? 'Autre',
            tx.description,
            formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, user.currency, true),
          ])
        : [['—', '—', '—', 'Aucune transaction pour ce mois', '—']],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
    columnStyles: { 4: { halign: 'right' } },
  });

  doc.save(`moneywise-rapport-${month}.pdf`);
}
