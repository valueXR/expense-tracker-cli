# Expense Tracker CLI

A command-line application to manage personal expenses, monthly budgets, and CSV exports, built with Node.js, TypeScript, and `commander`.

## Installation

```bash
# 1. Install dependencies
npm install

# 2. Build the TypeScript project
npm run build

# 3. Link the CLI globally so `expense-tracker` is available anywhere
npm link
```

Expenses are stored locally in `expenses.json` in your current working directory (created automatically on first run).

## Usage

### Add an expense

```bash
expense-tracker add --description "Lunch" --amount 20
# Expense added successfully (ID: 1)

expense-tracker add --description "Dinner" --amount 10 --category "Food"
# Expense added successfully (ID: 2)
```

### Update an expense

```bash
expense-tracker update --id 1 --description "Team Lunch" --amount 25
# Expense updated successfully
```

### Delete an expense

```bash
expense-tracker delete --id 2
# Expense deleted successfully
```

### List expenses

```bash
expense-tracker list
# ID  Date        Description  Amount
# 1   2026-12-17  Team Lunch   $25

expense-tracker list --category "Food"
```

### View expense summary

```bash
expense-tracker summary
# Total expenses: $30

expense-tracker summary --month 8
# Total expenses for August: $20
```

### Set a monthly budget

```bash
expense-tracker budget --month 12 --amount 200
# Budget for December 2026 set to $200
```

Whenever adding or updating an expense pushes that month's total over the configured budget, a warning is printed:

```text
Warning: Expenses for December ($220) exceed your monthly budget of $200.
```

### Export to CSV

```bash
expense-tracker export --file expenses.csv
# Expenses exported successfully to expenses.csv
```

## Running Tests & Manual Verification

Run the automated Vitest suite:

```bash
npm test
```

Manually verify every feature end-to-end in a fresh terminal directory:

```bash
# 1. Build and link
npm run build && npm link

# 2. Add expenses
expense-tracker add --description "Lunch" --amount 20
# Expected: Expense added successfully (ID: 1)

expense-tracker add --description "Dinner" --amount 10 --category "Food"
# Expected: Expense added successfully (ID: 2)

# 3. List all expenses and filter by category
expense-tracker list
# Expected:
# ID  Date        Description  Category  Amount
# 1   2026-12-17  Lunch        -         $20
# 2   2026-12-17  Dinner       Food      $10

expense-tracker list --category "Food"
# Expected:
# ID  Date        Description  Category  Amount
# 2   2026-12-17  Dinner       Food      $10

# 4. Update an expense
expense-tracker update --id 1 --amount 25
# Expected: Expense updated successfully

# 5. Summary (all and by current-year month)
expense-tracker summary
# Expected: Total expenses: $35

expense-tracker summary --month 12
# Expected: Total expenses for December: $35

# 6. Monthly budget warning
expense-tracker budget --month 12 --amount 30
# Expected: Budget for December 2026 set to $30

expense-tracker add --description "Coffee" --amount 5
# Expected:
# Expense added successfully (ID: 3)
# Warning: Expenses for December ($40) exceed your monthly budget of $30.

# 7. Delete an expense and verify IDs are never reused
expense-tracker delete --id 2
# Expected: Expense deleted successfully

expense-tracker add --description "Snack" --amount 4
# Expected: Expense added successfully (ID: 4)

# 8. Export to CSV
expense-tracker export --file expenses.csv
# Expected: Expenses exported successfully to expenses.csv

# 9. Validation errors (exit code 1, message on stderr)
expense-tracker add --description "   " --amount 10
# Expected (stderr): Error: Description is required and cannot be empty.

expense-tracker add --description "Bad" --amount=-5
# Expected (stderr): Error: Amount must be a positive number greater than 0.

expense-tracker delete --id 999
# Expected (stderr): Error: Expense with ID 999 not found.

expense-tracker summary --month 13
# Expected (stderr): Error: Month must be an integer between 1 and 12.
```
