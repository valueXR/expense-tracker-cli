import type { Expense } from './storage.js';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function toCents(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatCurrency(amount: number): string {
  const cents = toCents(amount);
  const sign = cents < 0 ? '-' : '';
  const absCents = Math.abs(cents);
  const formatted =
    absCents % 100 === 0 ? String(absCents / 100) : (absCents / 100).toFixed(2);
  return `${sign}$${formatted}`;
}

export function getMonthName(month: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid month: ${month}. Must be an integer between 1 and 12.`);
  }
  return MONTH_NAMES[month - 1];
}

export function formatExpenseTable(expenses: Expense[]): string {
  if (expenses.length === 0) {
    return 'No expenses found.';
  }

  const showCategory = expenses.some(
    (expense) => typeof expense.category === 'string' && expense.category.trim().length > 0
  );

  const headers = showCategory
    ? ['ID', 'Date', 'Description', 'Category', 'Amount']
    : ['ID', 'Date', 'Description', 'Amount'];

  const rows = expenses.map((expense) => {
    const base = [String(expense.id), expense.date, expense.description];
    if (showCategory) {
      base.push(expense.category && expense.category.trim().length > 0 ? expense.category : '-');
    }
    base.push(formatCurrency(expense.amount));
    return base;
  });

  const widths = headers.map((header, colIndex) =>
    Math.max(header.length, ...rows.map((row) => row[colIndex].length))
  );

  const formatRow = (cells: string[]): string =>
    cells
      .map((cell, idx) => (idx === cells.length - 1 ? cell : cell.padEnd(widths[idx])))
      .join('  ');

  const lines = [formatRow(headers), ...rows.map(formatRow)];
  return lines.join('\n');
}
