"""LOGGY3 PRO PROJECT - HOUR 1 FULL SYSTEM

M-PESA expense tracker, daily logger, and level tracker.
"""

import json
import time
from datetime import datetime
from pathlib import Path

# SECTION 1: CONFIGURATION & CONSTANTS
APP_NAME = "Loggy3 M-PESA Tracker Pro"
VERSION = "2.0 - Hour 1 Nov 15"
LOCATION = "Embu, Eastern Province, KE"
DEVELOPER = "Massive25"
TIER = "Tier $1 Pro - 10 Hours Challenge"
CURRENT_LEVEL = 0.25
TARGET_LEVEL = 0.50
REPORT_DATE = "2026-11-15"
STARTING_BALANCE = 15_000
JSON_OUTPUT = Path("hour1_dashboard_nov15.json")

print("=" * 70)
print(f"{APP_NAME} v{VERSION}")
print(f"Developer: {DEVELOPER} | Location: {LOCATION}")
print(f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M')} EAT")
print(f"Level: {CURRENT_LEVEL} -> {TARGET_LEVEL}")
print("=" * 70)

# SECTION 2: DATA STORAGE
# Yesterday's data (Nov 14)
expenses_nov14 = [
    {"id": 1, "amount": 500, "category": "Data", "desc": "Safaricom 5GB",
     "mpesa_code": "QGH7T8", "date": "2026-11-14", "time": "08:30"},
    {"id": 2, "amount": 1200, "category": "Lunch", "desc": "Naivas Embu",
     "mpesa_code": "QGH7T9", "date": "2026-11-14", "time": "13:15"},
    {"id": 3, "amount": 300, "category": "Boda", "desc": "To office",
     "mpesa_code": "QGH7U0", "date": "2026-11-14", "time": "07:45"},
    {"id": 4, "amount": 800, "category": "Airtime", "desc": "M-PESA float",
     "mpesa_code": "QGH7U1", "date": "2026-11-14", "time": "09:00"},
    {"id": 5, "amount": 1500, "category": "Rent", "desc": "Office share",
     "mpesa_code": "QGH7U2", "date": "2026-11-14", "time": "10:00"},
]

# Today's data (Nov 15) - Hour 1
expenses_nov15 = []
# All expenses combined; yesterday's records are loaded in main().
all_expenses = []


# SECTION 3: CORE FUNCTIONS
def add_expense(
    amount,
    category,
    desc,
    mpesa_code,
    expense_date=REPORT_DATE,
    expense_time=None,
):
    """Validate and add one expense to the appropriate collections."""
    if not isinstance(amount, (int, float)) or isinstance(amount, bool) or amount <= 0:
        print(f"[ERROR] Amount must be a positive number: {amount!r}")
        return False
    if not isinstance(category, str) or not category.strip():
        print("[ERROR] Category is required")
        return False
    if not isinstance(desc, str) or not desc.strip():
        print("[ERROR] Description is required")
        return False
    if not isinstance(expense_date, str) or not expense_date.strip():
        print("[ERROR] Expense date is required")
        return False

    if expense_time is None:
        expense_time = datetime.now().strftime("%H:%M")

    expense = {
        "id": max((item["id"] for item in all_expenses), default=0) + 1,
        "amount": amount,
        "category": category.strip(),
        "desc": desc.strip(),
        "date": expense_date,
        "mpesa_code": mpesa_code,
        "time": expense_time,
        "location": LOCATION,
        "added_by": DEVELOPER,
        "timestamp": datetime.now().isoformat(timespec="seconds"),
    }

    if expense_date == REPORT_DATE:
        expenses_nov15.append(expense)
    all_expenses.append(expense)
    print(
        f"[SUCCESS] Added Expense #{expense['id']}: {expense['category']} | "
        f"KES {amount} | {expense['desc']} | code: {mpesa_code}"
    )
    return True


def calculate_totals():
    """Calculate totals and transaction counts for all reporting periods."""
    return {
        "total_all": sum(expense["amount"] for expense in all_expenses),
        "total_today": sum(expense["amount"] for expense in expenses_nov15),
        "total_yesterday": sum(expense["amount"] for expense in expenses_nov14),
        "count_all": len(all_expenses),
        "count_today": len(expenses_nov15),
        "count_yesterday": len(expenses_nov14),
    }


def breakdown_by_category(expenses_list):
    """Return expense totals, counts, and items grouped by category."""
    breakdown = {}
    for expense in expenses_list:
        category = expense["category"]
        if category not in breakdown:
            breakdown[category] = {"total": 0, "count": 0, "items": []}
        breakdown[category]["total"] += expense["amount"]
        breakdown[category]["count"] += 1
        breakdown[category]["items"].append(expense)
    return breakdown


def generate_hourly_report(hour_number, date_str):
    """Print a summary report for the current hour and reporting date."""
    print("\n" + "=" * 70)
    print(f"HOUR {hour_number} REPORT - {date_str}")
    print("=" * 70)

    totals = calculate_totals()
    print("\nOVERALL SUMMARY:")
    print(f" Total Transactions: {totals['count_all']}")
    print(f" Total Amount: KES {totals['total_all']}")
    print(
        f" Today ({date_str}): {totals['count_today']} transactions, "
        f"KES {totals['total_today']}"
    )
    print(
        f" Yesterday: {totals['count_yesterday']} transactions, "
        f"KES {totals['total_yesterday']}"
    )

    print(f"\nTODAY'S BREAKDOWN ({date_str}):")
    if expenses_nov15:
        for category, data in breakdown_by_category(expenses_nov15).items():
            average = data["total"] / data["count"]
            print(
                f" - {category}: KES {data['total']} "
                f"({data['count']} items, avg KES {average:.2f})"
            )
    else:
        print(" No expenses today yet")

    current_balance = STARTING_BALANCE - totals["total_all"]
    print("\nBALANCE SIMULATION:")
    print(f" Starting: KES {STARTING_BALANCE}")
    print(f" Spent: KES {totals['total_all']}")
    print(f" Remaining: KES {current_balance}")

    progress = CURRENT_LEVEL / TARGET_LEVEL * 100 if TARGET_LEVEL else 0
    print("\nLEVEL PROGRESS:")
    print(f" Current: {CURRENT_LEVEL}")
    print(f" Target: {TARGET_LEVEL}")
    print(f" Progress: {progress:.1f}%")
    print("=" * 70)
    print(f"END OF HOUR {hour_number} REPORT")
    print("=" * 70)


def export_for_google_sheets():
    """Print all expenses as comma-separated values for Google Sheets."""
    print("\n" + "_" * 70)
    print("GOOGLE SHEETS EXPORT FORMAT")
    print("_" * 70)
    print("Copy below to Sheets:")
    print("ID, Date, Time, Category, Amount, Desc, M-PESA Code, Location")
    for expense in all_expenses:
        print(
            f"{expense['id']}, {expense['date']}, {expense['time']}, "
            f"{expense['category']}, {expense['amount']}, {expense['desc']}, "
            f"{expense['mpesa_code']}, {expense.get('location', LOCATION)}"
        )


def main():
    """Load sample data, record today's expenses, and export the report."""
    print("\n[INIT] Loading yesterday's data...")
    all_expenses.extend(expenses_nov14)
    print(f"[INIT] Loaded {len(expenses_nov14)} transactions from yesterday")

    print("\n[START] Starting Hour 1 - Nov 15 tasks...")
    print("[TASK] Adding today's expenses...")
    today_expenses = [
        (200, "Chai", "Morning tea at Embu Java", "QG1A2", "07:25"),
        (450, "Data", "Airtel 2GB morning bundle", "QG1A3", "07:35"),
        (150, "Boda", "Boda to Embu market", "QG1A4", "08:00"),
        (350, "Breakfast", "Mandazi+chai", "QG1A5", "08:15"),
        (600, "Airtime", "M-PESA float topup", "QG1A6", "08:30"),
    ]
    for index, (amount, category, desc, code, expense_time) in enumerate(today_expenses):
        add_expense(amount, category, desc, code, REPORT_DATE, expense_time)
        if index < len(today_expenses) - 1:
            time.sleep(0.1)

    generate_hourly_report(1, REPORT_DATE)
    export_for_google_sheets()

    print("\n" + "🔥" * 35)
    print("HOUR 1 COMPLETE FOR TODAY!")
    print("Next: Push to GitHub, update README, and go to Hour 2")
    print("Level will upgrade from 0.25 -> 0.50 after README update")
    print("🔥" * 35)

    output_data = {
        "app": APP_NAME,
        "version": VERSION,
        "date": REPORT_DATE,
        "hour": 1,
        "level": CURRENT_LEVEL,
        "target_level": TARGET_LEVEL,
        "expenses": all_expenses,
        "totals": calculate_totals(),
        "developer": DEVELOPER,
        "location": LOCATION,
        "tier": TIER,
    }
    JSON_OUTPUT.write_text(json.dumps(output_data, indent=2), encoding="utf-8")
    print("\n[JSON] Dashboard data exported")
    print(f"[JSON] Total records: {len(all_expenses)}")
    print(f"[JSON] File written: {JSON_OUTPUT}")


if __name__ == "__main__":
    main()
