import { formatCurrency, fromCents, getMonthName, toCents } from './format.js';
import type { Expense, ExpenseStore } from './storage.js';

export class ExpenseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExpenseError';
  }
}

export interface AddExpenseInput {
  description: unknown;
  amount: unknown;
  category?: unknown;
}

export interface UpdateExpenseInput {
  id: unknown;
  description?: unknown;
  amount?: unknown;
  category?: unknown;
}

export interface ExpenseMutationResult {
  store: ExpenseStore;
  expense: Expense;
  budgetWarning?: string;
}

export interface DeleteExpenseResult {
  store: ExpenseStore;
  deleted: Expense;
}

export interface SummaryResult {
  total: number;
  count: number;
  month?: number;
  monthName?: string;
}

export interface BudgetResult {
  store: ExpenseStore;
  month: number;
  monthName: string;
  year: number;
  amount: number;
}

export function validateDescription(description: unknown): string {
  if (typeof description !== 'string' || description.trim().length === 0) {
    throw new ExpenseError('Description is required and cannot be empty.');
  }
  return description.trim();
}

export function validateCategory(category: unknown): string | undefined {
  if (category === undefined) {
    return undefined;
  }
  if (typeof category !== 'string' || category.trim().length === 0) {
    throw new ExpenseError('Category cannot be empty.');
  }
  return category.trim();
}

export function validateAmount(amountInput: unknown): number {
  let numericValue: number;

  if (typeof amountInput === 'number') {
    numericValue = amountInput;
  } else if (typeof amountInput === 'string') {
    const trimmed = amountInput.trim();
    if (trimmed.length === 0) {
      throw new ExpenseError('Amount must be a positive number.');
    }
    numericValue = Number(trimmed);
  } else {
    throw new ExpenseError('Amount must be a positive number.');
  }

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    throw new ExpenseError('Amount must be a positive number greater than 0.');
  }

  const cents = toCents(numericValue);
  if (cents <= 0) {
    throw new ExpenseError('Amount must be at least $0.01.');
  }

  return fromCents(cents);
}

export function validateId(idInput: unknown): number {
  let numericId: number;

  if (typeof idInput === 'number') {
    numericId = idInput;
  } else if (typeof idInput === 'string') {
    const trimmed = idInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new ExpenseError('ID must be a positive integer.');
    }
    numericId = Number(trimmed);
  } else {
    throw new ExpenseError('ID must be a positive integer.');
  }

  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ExpenseError('ID must be a positive integer.');
  }

  return numericId;
}

export function validateMonth(monthInput: unknown): number {
  let numericMonth: number;

  if (typeof monthInput === 'number') {
    numericMonth = monthInput;
  } else if (typeof monthInput === 'string') {
    const trimmed = monthInput.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      throw new ExpenseError('Month must be an integer between 1 and 12.');
    }
    numericMonth = Number(trimmed);
  } else {
    throw new ExpenseError('Month must be an integer between 1 and 12.');
  }

  if (!Number.isInteger(numericMonth) || numericMonth < 1 || numericMonth > 12) {
    throw new ExpenseError('Month must be an integer between 1 and 12.');
  }

  return numericMonth;
}

export function getCurrentIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYearMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function sumCents(expenses: Expense[]): number {
  return expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0);
}

function checkMonthlyBudgetWarning(store: ExpenseStore, yearMonth: string): string | undefined {
  const budget = store.budgets[yearMonth];
  if (budget === undefined) {
    return undefined;
  }

  const monthExpenses = store.expenses.filter((expense) => expense.date.startsWith(yearMonth));
  const totalCents = sumCents(monthExpenses);
  const budgetCents = toCents(budget);

  if (totalCents > budgetCents) {
    const monthNum = Number(yearMonth.slice(5, 7));
    const monthName = getMonthName(monthNum);
    return `Warning: Expenses for ${monthName} (${formatCurrency(fromCents(totalCents))}) exceed your monthly budget of ${formatCurrency(budget)}.`;
  }

  return undefined;
}

export function addExpense(
  store: ExpenseStore,
  input: AddExpenseInput,
  now: Date = new Date()
): ExpenseMutationResult {
  const description = validateDescription(input.description);
  const amount = validateAmount(input.amount);
  const category = validateCategory(input.category);

  const expense: Expense = {
    id: store.nextId,
    date: getCurrentIsoDate(now),
    description,
    amount,
    ...(category !== undefined ? { category } : {}),
  };

  const nextStore: ExpenseStore = {
    ...store,
    nextId: store.nextId + 1,
    expenses: [...store.expenses, expense],
  };

  const budgetWarning = checkMonthlyBudgetWarning(nextStore, expense.date.slice(0, 7));

  return {
    store: nextStore,
    expense,
    budgetWarning,
  };
}

export function updateExpense(
  store: ExpenseStore,
  input: UpdateExpenseInput
): ExpenseMutationResult {
  const id = validateId(input.id);

  if (
    input.description === undefined &&
    input.amount === undefined &&
    input.category === undefined
  ) {
    throw new ExpenseError(
      'Provide at least one field to update (--description, --amount, or --category).'
    );
  }

  const index = store.expenses.findIndex((expense) => expense.id === id);
  if (index === -1) {
    throw new ExpenseError(`Expense with ID ${id} not found.`);
  }

  const existing = store.expenses[index];
  const updated: Expense = {
    ...existing,
    description:
      input.description !== undefined
        ? validateDescription(input.description)
        : existing.description,
    amount: input.amount !== undefined ? validateAmount(input.amount) : existing.amount,
  };

  if (input.category !== undefined) {
    updated.category = validateCategory(input.category);
  }

  const expenses = [...store.expenses];
  expenses[index] = updated;

  const nextStore: ExpenseStore = {
    ...store,
    expenses,
  };

  const budgetWarning = checkMonthlyBudgetWarning(nextStore, updated.date.slice(0, 7));

  return {
    store: nextStore,
    expense: updated,
    budgetWarning,
  };
}

export function deleteExpense(store: ExpenseStore, idInput: unknown): DeleteExpenseResult {
  const id = validateId(idInput);
  const index = store.expenses.findIndex((expense) => expense.id === id);
  if (index === -1) {
    throw new ExpenseError(`Expense with ID ${id} not found.`);
  }

  const deleted = store.expenses[index];
  const expenses = store.expenses.filter((expense) => expense.id !== id);

  // Preserve nextId so deleted IDs are never reused.
  return {
    store: {
      ...store,
      expenses,
    },
    deleted,
  };
}

export function listExpenses(
  store: ExpenseStore,
  options: { category?: unknown } = {}
): Expense[] {
  if (options.category === undefined) {
    return [...store.expenses];
  }

  const category = validateCategory(options.category)!;
  const target = category.toLowerCase();
  return store.expenses.filter((expense) => expense.category?.toLowerCase() === target);
}

export function summarizeExpenses(
  store: ExpenseStore,
  options: { month?: unknown } = {},
  now: Date = new Date()
): SummaryResult {
  if (options.month === undefined) {
    const totalCents = sumCents(store.expenses);
    return {
      total: fromCents(totalCents),
      count: store.expenses.length,
    };
  }

  const month = validateMonth(options.month);
  const yearMonth = getYearMonthKey(now.getFullYear(), month);
  const matching = store.expenses.filter((expense) => expense.date.startsWith(yearMonth));
  const totalCents = sumCents(matching);

  return {
    total: fromCents(totalCents),
    count: matching.length,
    month,
    monthName: getMonthName(month),
  };
}

export function setMonthlyBudget(
  store: ExpenseStore,
  input: { month: unknown; amount: unknown },
  now: Date = new Date()
): BudgetResult {
  const month = validateMonth(input.month);
  const amount = validateAmount(input.amount);
  const year = now.getFullYear();
  const yearMonth = getYearMonthKey(year, month);

  const nextStore: ExpenseStore = {
    ...store,
    budgets: {
      ...store.budgets,
      [yearMonth]: amount,
    },
  };

  return {
    store: nextStore,
    month,
    monthName: getMonthName(month),
    year,
    amount,
  };
}
