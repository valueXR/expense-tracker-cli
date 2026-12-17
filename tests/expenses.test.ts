import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { escapeCsvField, expensesToCsv, exportExpensesToCsv } from '../src/csv.js';
import {
  ExpenseError,
  addExpense,
  deleteExpense,
  listExpenses,
  setMonthlyBudget,
  summarizeExpenses,
  updateExpense,
} from '../src/expenses.js';
import { formatCurrency, formatExpenseTable } from '../src/format.js';
import { createEmptyStore, loadStore, saveStore } from '../src/storage.js';

describe('expense business logic', () => {
  const fixedNow = new Date(2026, 7, 6, 12, 0, 0); // 2026-08-06 local time

  it('adds expenses with unique IDs and ISO date', () => {
    let store = createEmptyStore();

    const first = addExpense(store, { description: 'Lunch', amount: 20 }, fixedNow);
    store = first.store;
    expect(first.expense).toEqual({
      id: 1,
      date: '2026-08-06',
      description: 'Lunch',
      amount: 20,
    });

    const second = addExpense(
      store,
      { description: '  Dinner  ', amount: '10.50', category: 'Food' },
      fixedNow
    );
    expect(second.expense).toEqual({
      id: 2,
      date: '2026-08-06',
      description: 'Dinner',
      amount: 10.5,
      category: 'Food',
    });
    expect(second.store.nextId).toBe(3);
  });

  it('rejects missing, empty, or whitespace-only descriptions', () => {
    const store = createEmptyStore();
    expect(() => addExpense(store, { description: '', amount: 10 }, fixedNow)).toThrow(
      ExpenseError
    );
    expect(() => addExpense(store, { description: '   ', amount: 10 }, fixedNow)).toThrow(
      ExpenseError
    );
    expect(() =>
      addExpense(store, { description: undefined as unknown as string, amount: 10 }, fixedNow)
    ).toThrow(ExpenseError);
  });

  it('rejects non-numeric, zero, and negative amounts', () => {
    const store = createEmptyStore();
    for (const badAmount of ['abc', '', '0', 0, -5, '-10', Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        addExpense(store, { description: 'Coffee', amount: badAmount }, fixedNow)
      ).toThrow(ExpenseError);
    }
  });

  it('updates an existing expense and rejects invalid IDs or empty updates', () => {
    let store = createEmptyStore();
    store = addExpense(store, { description: 'Lunch', amount: 20 }, fixedNow).store;

    const updated = updateExpense(store, {
      id: 1,
      description: 'Team Lunch',
      amount: '25.75',
      category: 'Work',
    });
    expect(updated.expense).toEqual({
      id: 1,
      date: '2026-08-06',
      description: 'Team Lunch',
      amount: 25.75,
      category: 'Work',
    });

    expect(() => updateExpense(store, { id: 99, description: 'Ghost' })).toThrow(
      'Expense with ID 99 not found.'
    );
    expect(() => updateExpense(store, { id: 'abc', description: 'Invalid' })).toThrow(ExpenseError);
    expect(() => updateExpense(store, { id: 1 })).toThrow(ExpenseError);
  });

  it('deletes an expense and never reuses deleted IDs', () => {
    let store = createEmptyStore();
    store = addExpense(store, { description: 'Lunch', amount: 20 }, fixedNow).store;
    store = addExpense(store, { description: 'Dinner', amount: 10 }, fixedNow).store;

    const deleted = deleteExpense(store, 2);
    expect(deleted.deleted.id).toBe(2);
    expect(deleted.store.expenses).toHaveLength(1);
    expect(deleted.store.nextId).toBe(3);

    const addedAfterDelete = addExpense(
      deleted.store,
      { description: 'Breakfast', amount: 8 },
      fixedNow
    );
    expect(addedAfterDelete.expense.id).toBe(3);

    expect(() => deleteExpense(deleted.store, 2)).toThrow('Expense with ID 2 not found.');
  });

  it('filters expenses by category case-insensitively', () => {
    let store = createEmptyStore();
    store = addExpense(store, { description: 'Lunch', amount: 20, category: 'Food' }, fixedNow).store;
    store = addExpense(store, { description: 'Bus', amount: 5, category: 'Travel' }, fixedNow).store;
    store = addExpense(
      store,
      { description: 'Dinner', amount: 15, category: 'food' },
      fixedNow
    ).store;

    const food = listExpenses(store, { category: 'FOOD' });
    expect(food).toHaveLength(2);
    expect(food.map((e) => e.description)).toEqual(['Lunch', 'Dinner']);
  });

  it('summarizes totals without floating-point errors and filters by current year month', () => {
    const store = {
      nextId: 5,
      budgets: {},
      expenses: [
        { id: 1, date: '2026-08-01', description: 'Gum', amount: 0.1 },
        { id: 2, date: '2026-08-02', description: 'Mint', amount: 0.2 },
        { id: 3, date: '2026-09-01', description: 'Book', amount: 12 },
        { id: 4, date: '2025-08-05', description: 'Old Lunch', amount: 50 },
      ],
    };

    const all = summarizeExpenses(store, {}, fixedNow);
    expect(all.total).toBe(62.3);
    expect(formatCurrency(all.total)).toBe('$62.30');

    const august = summarizeExpenses(store, { month: 8 }, fixedNow);
    expect(august.total).toBe(0.3);
    expect(august.monthName).toBe('August');
    expect(formatCurrency(august.total)).toBe('$0.30');
  });

  it('rejects months outside 1-12', () => {
    const store = createEmptyStore();
    for (const badMonth of [0, 13, -1, 1.5, 'abc', '']) {
      expect(() => summarizeExpenses(store, { month: badMonth }, fixedNow)).toThrow(ExpenseError);
      expect(() => setMonthlyBudget(store, { month: badMonth, amount: 100 }, fixedNow)).toThrow(
        ExpenseError
      );
    }
  });

  it('warns when add or update pushes a month over budget', () => {
    let store = createEmptyStore();
    store = setMonthlyBudget(store, { month: 8, amount: 50 }, fixedNow).store;

    const within = addExpense(store, { description: 'Lunch', amount: 30 }, fixedNow);
    expect(within.budgetWarning).toBeUndefined();

    const exceededOnAdd = addExpense(within.store, { description: 'Dinner', amount: 25 }, fixedNow);
    expect(exceededOnAdd.budgetWarning).toContain('August ($55)');
    expect(exceededOnAdd.budgetWarning).toContain('$50');

    const backUnder = updateExpense(exceededOnAdd.store, { id: 2, amount: 15 });
    expect(backUnder.budgetWarning).toBeUndefined();

    const exceededOnUpdate = updateExpense(backUnder.store, { id: 2, amount: 40 });
    expect(exceededOnUpdate.budgetWarning).toContain('August ($70)');
  });
});

describe('formatting', () => {
  it('formats currency with minimal whole dollars and 2-decimal cents', () => {
    expect(formatCurrency(20)).toBe('$20');
    expect(formatCurrency(12.5)).toBe('$12.50');
    expect(formatCurrency(0.1 + 0.2)).toBe('$0.30');
  });

  it('formats expense table without Category column when uncategorized, and with Category when present', () => {
    const plain = formatExpenseTable([
      { id: 1, date: '2024-08-06', description: 'Lunch', amount: 20 },
      { id: 2, date: '2024-08-06', description: 'Dinner', amount: 10 },
    ]);
    expect(plain).toBe(
      ['ID  Date        Description  Amount', '1   2024-08-06  Lunch        $20', '2   2024-08-06  Dinner       $10'].join(
        '\n'
      )
    );

    const categorized = formatExpenseTable([
      { id: 1, date: '2024-08-06', description: 'Lunch', amount: 20, category: 'Food' },
    ]);
    expect(categorized).toContain('Category');
    expect(categorized).toContain('Food');
  });
});

describe('storage and CSV export', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'expense-tracker-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates JSON file automatically if missing and handles empty or corrupted JSON', () => {
    const filePath = path.join(tempDir, 'expenses.json');
    const warnings: string[] = [];

    // Missing file -> created automatically
    const initial = loadStore(filePath, (msg) => warnings.push(msg));
    expect(initial).toEqual({ nextId: 1, expenses: [], budgets: {} });
    expect(fs.existsSync(filePath)).toBe(true);
    expect(warnings).toHaveLength(0);

    // Empty file -> returns empty store without crashing
    fs.writeFileSync(filePath, '   \n', 'utf-8');
    expect(loadStore(filePath, (msg) => warnings.push(msg))).toEqual({
      nextId: 1,
      expenses: [],
      budgets: {},
    });

    // Corrupted JSON -> warns and returns empty store without crashing
    fs.writeFileSync(filePath, '{not valid json', 'utf-8');
    const recovered = loadStore(filePath, (msg) => warnings.push(msg));
    expect(recovered).toEqual({ nextId: 1, expenses: [], budgets: {} });
    expect(warnings).toHaveLength(1);

    // Invalid object shape -> warns and returns empty store
    fs.writeFileSync(filePath, JSON.stringify([1, 2, 3]), 'utf-8');
    expect(loadStore(filePath, (msg) => warnings.push(msg))).toEqual({
      nextId: 1,
      expenses: [],
      budgets: {},
    });
    expect(warnings).toHaveLength(2);
  });

  it('persists and reloads store while preserving nextId', () => {
    const filePath = path.join(tempDir, 'expenses.json');
    let store = loadStore(filePath);
    store = addExpense(store, { description: 'Lunch', amount: 20 }).store;
    store = deleteExpense(store, 1).store;
    saveStore(filePath, store);

    const reloaded = loadStore(filePath);
    expect(reloaded.nextId).toBe(2);
    expect(reloaded.expenses).toEqual([]);
  });

  it('escapes CSV fields properly and exports expenses to a CSV file', () => {
    expect(escapeCsvField('Lunch')).toBe('Lunch');
    expect(escapeCsvField('Lunch, "Special"')).toBe('"Lunch, ""Special"""');

    const expenses = [
      { id: 1, date: '2026-08-06', description: 'Lunch, "Deli"', amount: 12.5, category: 'Food' },
      { id: 2, date: '2026-08-06', description: 'Coffee', amount: 4 },
    ];

    const csv = expensesToCsv(expenses);
    expect(csv).toBe(
      [
        'ID,Date,Description,Category,Amount',
        '1,2026-08-06,"Lunch, ""Deli""",Food,12.50',
        '2,2026-08-06,Coffee,,4.00',
      ].join('\n') + '\n'
    );

    const outPath = path.join(tempDir, 'nested', 'expenses.csv');
    const writtenPath = exportExpensesToCsv(expenses, outPath);
    expect(fs.readFileSync(writtenPath, 'utf-8')).toBe(csv);
    expect(() => exportExpensesToCsv(expenses, '   ')).toThrow(ExpenseError);
  });
});
