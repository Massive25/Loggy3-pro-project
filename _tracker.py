"""Loggy3 pro M-PESA expense tracker demo."""

expenses = []


def add_expense(amount, category, desc):
    """Validate and add an expense."""
    if not isinstance(amount, (int, float)) or isinstance(amount, bool) or amount <= 0:
        print("Invalid amount")
        return False
    if not isinstance(category, str) or not category.strip():
        print("Invalid category")
        return False

    expenses.append({"amount": amount, "category": category.strip(), "desc": desc})
    print(f"Added {category.strip()}: KES {amount}")
    return True


def total():
    return sum(expense["amount"] for expense in expenses)


def report():
    print("\n---Loggy3 Report---")
    for expense in expenses:
        print(
            f"{expense['category']}: KES {expense['amount']} - {expense['desc']}"
        )
    print(f"Total: KES {total()}")


if __name__ == "__main__":
    add_expense(500, "Data", "Safaricom 5GB")
    add_expense(1200, "Lunch", "Embu Town")
    add_expense(300, "Boda", "To office")
    report()
