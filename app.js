const STORAGE_KEY = "loggy3-mpesa-transactions-v2";

const smsInput = document.querySelector("#smsInput");
const categoryInput = document.querySelector("#categoryInput");
const searchInput = document.querySelector("#searchInput");
const addBtn = document.querySelector("#addBtn");
const exportBtn = document.querySelector("#exportBtn");
const clearBtn = document.querySelector("#clearBtn");
const message = document.querySelector("#message");

let transactions = loadTransactions();

function loadTransactions() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function parseMpesaSms(text, category) {
  const sms = text.trim().replace(/\s+/g, " ");
  if (!sms) throw new Error("Paste an M-PESA SMS first.");

  const amountMatch = sms.match(/(?:Ksh(?:s)?|KES)[.\s]*([\d,]+(?:\.\d{1,2})?)\.?/i);
  if (!amountMatch) throw new Error("No valid M-PESA amount found.");

  const amount = Number(amountMatch[1].replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("The amount is invalid.");

  const codeMatch = sms.match(/\b([A-Z]\w{9,11})\b/i)
    || sms.match(/transaction\s+(?:code|ID)[:\s]*([A-Z0-9]+)/i);

  let type = "other";
  let party = "";

  if (/you have received|received from/i.test(sms)) {
    type = "received";
    party = sms.match(/(?:from)\s+(.+?)\s+(?:on|\.\s*(?:New|Transaction))/i)?.[1]?.trim() || "";
  } else if (/sent to/i.test(sms)) {
    type = "sent";
    party = sms.match(/sent to\s+(.+?)\s+(?:on|for|\.\s*New)/i)?.[1]?.trim() || "";
  } else if (/paid to/i.test(sms)) {
    type = "purchase";
    party = sms.match(/paid to\s+(.+?)\s+(?:on|for|\.\s*New)/i)?.[1]?.trim() || "";
  } else if (/bought airtime|airtime/i.test(sms)) {
    type = "airtime";
  } else if (/withdrawn/i.test(sms)) {
    type = "withdrawal";
  } else if (/pay bill|business number/i.test(sms)) {
    type = "bill payment";
  }

  const dateMatch = sms.match(/(?:on|dated)\s+(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i);
  const balanceMatch = sms.match(/(?:New )?M-PESA balance(?: is)?(?: Ksh(?:s)?| KES)?[.\s]*([\d,]+(?:\.\d{1,2})?)|balance(?: is)?(?: Ksh(?:s)?| KES)?[.\s]*([\d,]+(?:\.\d{1,2})?)/i);
  const balanceValue = balanceMatch?.[1] || balanceMatch?.[2] || null;

  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    code: codeMatch?.[1]?.toUpperCase() || "—",
    amount,
    type,
    party,
    category,
    date: dateMatch?.[1] || new Date().toISOString().slice(0, 10),
    balance: balanceValue ? Number(balanceValue.replace(/,/g, "")) : null,
    raw: sms,
    createdAt: new Date().toISOString()
  };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function filteredTransactions() {
  const term = searchInput.value.trim().toLowerCase();
  if (!term) return [...transactions].reverse();
  return [...transactions].reverse().filter(tx =>
    [tx.date, tx.code, tx.type, tx.party, tx.category, tx.amount]
      .some(value => String(value || "").toLowerCase().includes(term))
  );
}

function render() {
  const rows = filteredTransactions();
  document.querySelector("#transactions").innerHTML = rows.map(tx => `
    <tr>
      <td>${escapeHtml(tx.date)}</td>
      <td>${escapeHtml(tx.code)}</td>
      <td><span class="type ${tx.type === "received" ? "received" : ""}">${escapeHtml(tx.type)}</span></td>
      <td>${escapeHtml(tx.party || "—")}</td>
      <td>${escapeHtml(tx.category || "Uncategorised")}</td>
      <td class="amount">KES ${Number(tx.amount).toFixed(2)}</td>
      <td><button class="delete-row" type="button" data-id="${escapeHtml(tx.id)}" aria-label="Delete transaction">×</button></td>
    </tr>
  `).join("") || '<tr class="empty-row"><td colspan="7">No transactions found</td></tr>';

  const spent = transactions
    .filter(tx => tx.type !== "received")
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const latestBalance = [...transactions].reverse().find(tx => tx.balance !== null && tx.balance !== undefined)?.balance;

  document.querySelector("#count").textContent = transactions.length;
  document.querySelector("#total").textContent = `KES ${spent.toFixed(2)}`;
  document.querySelector("#balance").textContent = latestBalance == null ? "Not found" : `KES ${latestBalance.toFixed(2)}`;
}

function showMessage(text, error = false) {
  message.textContent = text;
  message.className = `message ${error ? "error" : "success"}`;
}

addBtn.addEventListener("click", () => {
  try {
    const transaction = parseMpesaSms(smsInput.value, categoryInput.value);
    if (transaction.code !== "—" && transactions.some(tx => tx.code === transaction.code)) {
      throw new Error("This M-PESA transaction has already been added.");
    }
    transactions.push(transaction);
    saveTransactions();
    render();
    smsInput.value = "";
    showMessage("Transaction added successfully.");
  } catch (error) {
    showMessage(error.message, true);
  }
});

searchInput.addEventListener("input", render);

document.querySelector("#transactions").addEventListener("click", event => {
  const button = event.target.closest(".delete-row");
  if (!button) return;
  transactions = transactions.filter(tx => tx.id !== button.dataset.id);
  saveTransactions();
  render();
  showMessage("Transaction deleted.");
});

exportBtn.addEventListener("click", () => {
  if (!transactions.length) {
    showMessage("Nothing to export yet.", true);
    return;
  }

  const headers = ["Date", "Code", "Type", "Party", "Category", "Amount", "Balance", "Raw SMS"];
  const rows = transactions.map(tx => [tx.date, tx.code, tx.type, tx.party, tx.category, tx.amount, tx.balance ?? "", tx.raw]);
  const csv = [headers, ...rows]
    .map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\n");

  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "loggy3-mpesa-transactions.csv";
  link.click();
  URL.revokeObjectURL(url);
  showMessage("CSV export downloaded.");
});

clearBtn.addEventListener("click", () => {
  if (!transactions.length || confirm("Delete every saved transaction?")) {
    transactions = [];
    saveTransactions();
    render();
    showMessage("All transactions cleared.");
  }
});

render();
