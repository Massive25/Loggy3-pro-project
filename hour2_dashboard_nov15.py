"""
LOGGY3 HOUR 2 - Google Sheets dashboard simulation.
"""

import json
from datetime import datetime


HOUR = 2
DATE = "2026-11-15"
START_TIME = "11:52"
LEVEL_BEFORE = 0.50
LEVEL_AFTER = 0.75

expenses_hour1 = [
    {"amount": 200, "category": "Chai", "time": "07:30"},
    {"amount": 450, "category": "Data", "time": "07:35"},
    {"amount": 150, "category": "Boda", "time": "08:00"},
    {"amount": 350, "category": "Breakfast", "time": "08:15"},
    {"amount": 600, "category": "Airtime", "time": "08:30"},
]

hour2_expenses = [
    {"time": "11:55", "category": "Lunch", "amount": 850, "desc": "Java lunch Embu", "code": "QGI2A1"},
    {"time": "12:05", "category": "Data", "amount": 300, "desc": "Safaricom 1GB topup", "code": "QGI2A2"},
    {"time": "12:15", "category": "Transport", "amount": 500, "desc": "Matatu Embu-Kangaru", "code": "QGI2A3"},
    {"time": "12:25", "category": "Snacks", "amount": 200, "desc": "Soda and mandazi", "code": "QGI2A4"},
]


class GoogleSheetsDashboard:
    def __init__(self, sheet_name="Loggy3_Dashboard_Nov15"):
        self.sheet_name = sheet_name
        self.headers = [
            "ID", "Date", "Time", "Category", "Amount (KES)",
            "M-PESA Code", "Description", "Level",
        ]
        self.rows = []
        self.created_at = datetime.now().isoformat()
        print(f"[SHEETS] Dashboard '{sheet_name}' initialized")

    def add_row(self, id_num, date_str, time_str, category, amount, mpesa_code, desc, level):
        row = [id_num, date_str, time_str, category, amount, mpesa_code, desc, level]
        self.rows.append(row)
        print(f"[SHEETS] Row added: {category} - KES {amount} at {time_str}")
        return row

    def generate_sheet_data(self):
        total = sum(row[4] for row in self.rows)
        count = len(self.rows)
        average = total / count if count else 0
        print("\n" + "=" * 70)
        print(f"SHEET: {self.sheet_name}")
        print("=" * 70)
        print(" | ".join(self.headers))
        print("-" * 70)
        for row in self.rows:
            print(" | ".join(str(value) for value in row))
        print("-" * 70)
        print(f"TOTAL: KES {total} | COUNT: {count} | AVG: KES {average:.2f}")
        return {"total": total, "count": count, "average": average}


def main():
    print("=" * 70)
    print("HOUR 2 STARTED - 11:52 AM EAT - NOV 15")
    print("Level: 0.50 -> 0.75 | Target: Dashboard Pro")
    print("=" * 70)

    dashboard = GoogleSheetsDashboard()
    for index, expense in enumerate(expenses_hour1, start=1):
        dashboard.add_row(
            index, DATE, expense["time"], expense["category"], expense["amount"],
            f"QGI{index}B{index}", f"{expense['category']} expense Hour 1", LEVEL_BEFORE,
        )

    for index, expense in enumerate(hour2_expenses, start=6):
        dashboard.add_row(
            index, DATE, expense["time"], expense["category"], expense["amount"],
            expense["code"], expense["desc"], LEVEL_AFTER,
        )

    stats = dashboard.generate_sheet_data()
    hour1_total = sum(expense["amount"] for expense in expenses_hour1)
    hour2_total = sum(expense["amount"] for expense in hour2_expenses)
    growth = ((hour2_total / hour1_total) - 1) * 100 if hour1_total else 0

    print("\nHOUR 2 ANALYTICS")
    print(f"Hour 1 total: KES {hour1_total} ({len(expenses_hour1)} transactions)")
    print(f"Hour 2 total: KES {hour2_total} ({len(hour2_expenses)} transactions)")
    print(f"Combined total: KES {hour1_total + hour2_total}")
    print(f"Growth: {growth:.1f}% vs Hour 1")

    export_data = {
        "hour": HOUR,
        "date": DATE,
        "start": START_TIME,
        "level_before": LEVEL_BEFORE,
        "level_after": LEVEL_AFTER,
        "dashboard_name": dashboard.sheet_name,
        "total_rows": len(dashboard.rows),
        "status": "HOUR 2 COMPLETE",
        "analytics": stats,
    }
    print("\n[EXPORT]")
    print(json.dumps(export_data, indent=2))


if __name__ == "__main__":
    main()
