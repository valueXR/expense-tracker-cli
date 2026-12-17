import fs from 'node:fs';
import path from 'node:path';

export interface Expense {
  id: number;
  date: string;
  description: string;
  amount: number;
  category?: string;
}

export interface ExpenseStore {
  nextId: number;
  expenses: Expense[];
  budgets: Record<string, number>;
}

export function getDefaultStorePath(): string {
  const customPath = process.env.EXPENSE_TRACKER_FILE;
  if (customPath && customPath.trim().length > 0) {
    return path.resolve(customPath);
  }
  return path.resolve(process.cwd(), 'expenses.json');
}

export function createEmptyStore(): ExpenseStore {
  return {
    nextId: 1,
    expenses: [],
    budgets: {},
  };
}

function roundToTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isValidExpenseRecord(item: unknown): item is Expense {
  if (typeof item !== 'object' || item === null) {
    return false;
  }
  const record = item as Record<string, unknown>;
  return (
    typeof record.id === 'number' &&
    Number.isInteger(record.id) &&
    record.id > 0 &&
    typeof record.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(record.date) &&
    typeof record.description === 'string' &&
    record.description.trim().length > 0 &&
    typeof record.amount === 'number' &&
    Number.isFinite(record.amount) &&
    record.amount > 0 &&
    (record.category === undefined || typeof record.category === 'string')
  );
}

function normalizeStore(raw: unknown): ExpenseStore | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }

  const data = raw as Record<string, unknown>;
  if (!Array.isArray(data.expenses)) {
    return null;
  }

  const expenses: Expense[] = [];
  for (const item of data.expenses) {
    if (isValidExpenseRecord(item)) {
      const normalized: Expense = {
        id: item.id,
        date: item.date,
        description: item.description.trim(),
        amount: roundToTwoDecimals(item.amount),
      };
      if (item.category && item.category.trim().length > 0) {
        normalized.category = item.category.trim();
      }
      expenses.push(normalized);
    }
  }

  const maxId = expenses.reduce((max, exp) => Math.max(max, exp.id), 0);
  const rawNextId =
    typeof data.nextId === 'number' && Number.isInteger(data.nextId) && data.nextId > 0
      ? data.nextId
      : 1;
  // Never reuse an ID even if expenses were deleted or nextId was lower than maxId.
  const nextId = Math.max(rawNextId, maxId + 1);

  const budgets: Record<string, number> = {};
  if (typeof data.budgets === 'object' && data.budgets !== null && !Array.isArray(data.budgets)) {
    for (const [key, value] of Object.entries(data.budgets)) {
      if (
        /^\d{4}-\d{2}$/.test(key) &&
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value > 0
      ) {
        budgets[key] = roundToTwoDecimals(value);
      }
    }
  }

  return { nextId, expenses, budgets };
}

export function saveStore(filePath: string, store: ExpenseStore): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store, null, 2) + '\n', 'utf-8');
}

export function loadStore(
  filePath: string = getDefaultStorePath(),
  onWarn: (message: string) => void = (msg) => console.warn(msg)
): ExpenseStore {
  if (!fs.existsSync(filePath)) {
    const empty = createEmptyStore();
    saveStore(filePath, empty);
    return empty;
  }

  let rawContent: string;
  try {
    rawContent = fs.readFileSync(filePath, 'utf-8');
  } catch {
    onWarn(`Warning: Could not read "${filePath}". Starting with an empty expense store.`);
    return createEmptyStore();
  }

  if (rawContent.trim().length === 0) {
    return createEmptyStore();
  }

  try {
    const parsed: unknown = JSON.parse(rawContent);
    const normalized = normalizeStore(parsed);
    if (!normalized) {
      onWarn(`Warning: "${filePath}" has invalid data format. Starting with an empty expense store.`);
      return createEmptyStore();
    }
    return normalized;
  } catch {
    onWarn(`Warning: "${filePath}" contains corrupted JSON. Starting with an empty expense store.`);
    return createEmptyStore();
  }
}
