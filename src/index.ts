#!/usr/bin/env node
import { Command } from 'commander';
import { exportExpensesToCsv } from './csv.js';
import {
  ExpenseError,
  addExpense,
  deleteExpense,
  listExpenses,
  setMonthlyBudget,
  summarizeExpenses,
  updateExpense,
} from './expenses.js';
import { formatCurrency, formatExpenseTable } from './format.js';
import { getDefaultStorePath, loadStore, saveStore } from './storage.js';

function handleError(error: unknown): never {
  if (error instanceof ExpenseError) {
    console.error(`Error: ${error.message}`);
  } else if (error instanceof Error) {
    console.error(`Error: ${error.message}`);
  } else {
    console.error('Error: An unexpected error occurred.');
  }
  process.exit(1);
}

export function createProgram(storePath: string = getDefaultStorePath()): Command {
  const program = new Command();

  program
    .name('expense-tracker')
    .description('A command-line application to manage personal expenses')
    .version('1.0.0');

  program
    .command('add')
    .description('Add a new expense')
    .requiredOption('-d, --description <description>', 'Expense description')
    .requiredOption('-a, --amount <amount>', 'Expense amount')
    .option('-c, --category <category>', 'Optional expense category')
    .action((options: { description: string; amount: string; category?: string }) => {
      try {
        const store = loadStore(storePath);
        const result = addExpense(store, {
          description: options.description,
          amount: options.amount,
          category: options.category,
        });
        saveStore(storePath, result.store);
        console.log(`Expense added successfully (ID: ${result.expense.id})`);
        if (result.budgetWarning) {
          console.warn(result.budgetWarning);
        }
      } catch (error) {
        handleError(error);
      }
    });

  program
    .command('update')
    .description('Update an existing expense by ID')
    .requiredOption('-i, --id <id>', 'Expense ID')
    .option('-d, --description <description>', 'Updated description')
    .option('-a, --amount <amount>', 'Updated amount')
    .option('-c, --category <category>', 'Updated category')
    .action(
      (options: { id: string; description?: string; amount?: string; category?: string }) => {
        try {
          const store = loadStore(storePath);
          const result = updateExpense(store, {
            id: options.id,
            description: options.description,
            amount: options.amount,
            category: options.category,
          });
          saveStore(storePath, result.store);
          console.log('Expense updated successfully');
          if (result.budgetWarning) {
            console.warn(result.budgetWarning);
          }
        } catch (error) {
          handleError(error);
        }
      }
    );

  program
    .command('delete')
    .description('Delete an expense by ID')
    .requiredOption('-i, --id <id>', 'Expense ID')
    .action((options: { id: string }) => {
      try {
        const store = loadStore(storePath);
        const result = deleteExpense(store, options.id);
        saveStore(storePath, result.store);
        console.log('Expense deleted successfully');
      } catch (error) {
        handleError(error);
      }
    });

  program
    .command('list')
    .description('List all expenses')
    .option('-c, --category <category>', 'Filter expenses by category')
    .action((options: { category?: string }) => {
      try {
        const store = loadStore(storePath);
        const expenses = listExpenses(store, { category: options.category });
        console.log(formatExpenseTable(expenses));
      } catch (error) {
        handleError(error);
      }
    });

  program
    .command('summary')
    .description('Show total expenses or expenses for a specific month of the current year')
    .option('-m, --month <month>', 'Month number (1-12)')
    .action((options: { month?: string }) => {
      try {
        const store = loadStore(storePath);
        const result = summarizeExpenses(store, { month: options.month });
        if (result.monthName !== undefined) {
          console.log(`Total expenses for ${result.monthName}: ${formatCurrency(result.total)}`);
        } else {
          console.log(`Total expenses: ${formatCurrency(result.total)}`);
        }
      } catch (error) {
        handleError(error);
      }
    });

  program
    .command('budget')
    .description('Set a monthly budget for the current year')
    .requiredOption('-m, --month <month>', 'Month number (1-12)')
    .requiredOption('-a, --amount <amount>', 'Monthly budget amount')
    .action((options: { month: string; amount: string }) => {
      try {
        const store = loadStore(storePath);
        const result = setMonthlyBudget(store, {
          month: options.month,
          amount: options.amount,
        });
        saveStore(storePath, result.store);
        console.log(
          `Budget for ${result.monthName} ${result.year} set to ${formatCurrency(result.amount)}`
        );
      } catch (error) {
        handleError(error);
      }
    });

  program
    .command('export')
    .description('Export all expenses to a CSV file')
    .requiredOption('-f, --file <file>', 'Output CSV file path')
    .action((options: { file: string }) => {
      try {
        const store = loadStore(storePath);
        exportExpensesToCsv(store.expenses, options.file);
        console.log(`Expenses exported successfully to ${options.file}`);
      } catch (error) {
        handleError(error);
      }
    });

  return program;
}

createProgram().parse(process.argv);
