import fs from 'node:fs';
import path from 'node:path';
import { ExpenseError } from './expenses.js';
import type { Expense } from './storage.js';

export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function expensesToCsv(expenses: Expense[]): string {
  const header = 'ID,Date,Description,Category,Amount';
  const rows = expenses.map((expense) => {
    const fields = [
      String(expense.id),
      expense.date,
      escapeCsvField(expense.description),
      escapeCsvField(expense.category ?? ''),
      expense.amount.toFixed(2),
    ];
    return fields.join(',');
  });
  return [header, ...rows].join('\n') + '\n';
}

export function exportExpensesToCsv(expenses: Expense[], filePathInput: string): string {
  if (typeof filePathInput !== 'string' || filePathInput.trim().length === 0) {
    throw new ExpenseError('Export file path is required and cannot be empty.');
  }

  const resolvedPath = path.resolve(filePathInput.trim());
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  fs.writeFileSync(resolvedPath, expensesToCsv(expenses), 'utf-8');
  return resolvedPath;
}
