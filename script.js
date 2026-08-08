const STORAGE_KEY = "loan_management_records_v2";
const LEGACY_STORAGE_KEY = "loan_management_records_v1";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const loanForm = document.getElementById("loanForm");
const paymentForm = document.getElementById("paymentForm");
const loanList = document.getElementById("loanList");
const jsonFileInput = document.getElementById("jsonFileInput");
const loanModal = document.getElementById("loanModal");
const loanViewModal = document.getElementById("loanViewModal");
const paymentModal = document.getElementById("paymentModal");

const fields = {
    loanId: document.getElementById("loanId"),
    loanName: document.getElementById("loanName"),
    loanAmount: document.getElementById("loanAmount"),
    monthlyPayment: document.getElementById("monthlyPayment"),
    interestRate: document.getElementById("interestRate"),
    paymentFrequency: document.getElementById("paymentFrequency"),
    termValue: document.getElementById("termValue"),
    termUnit: document.getElementById("termUnit"),
    paymentMonth: document.getElementById("paymentMonth"),
    paymentDay: document.getElementById("paymentDay"),
    paymentsMade: document.getElementById("paymentsMade")
};

const paymentFields = {
    loanId: document.getElementById("paymentLoanId"),
    date: document.getElementById("paymentDate"),
    amount: document.getElementById("paymentAmount"),
    method: document.getElementById("paymentMethod"),
    note: document.getElementById("paymentNote")
};

const controls = {
    search: document.getElementById("searchInput"),
    status: document.getElementById("statusFilter"),
    sort: document.getElementById("sortSelect"),
    cardView: document.getElementById("cardViewButton"),
    tableView: document.getElementById("tableViewButton")
};

let loans = loadLoans();
let state = {
    view: "table",
    search: "",
    status: "all",
    sort: "nextDue"
};

function todayDate() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function toDateInputValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
}

function getMonthValue(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    return year + "-" + month;
}

function loadLoans() {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
        return [];
    }

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            return [];
        }

        const migrated = parsed.map(migrateLoan);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
    } catch (error) {
        console.error("Failed to read localStorage:", error);
        return [];
    }
}

function saveLoans() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loans));
}

function migrateLoan(loan, index = 0) {
    if (!loan || typeof loan !== "object") {
        throw new Error("Loan record " + (index + 1) + " is not an object.");
    }

    const paymentAmount = Number(loan.monthlyPayment || loan.paymentAmount) || 0;
    const startMonth = loan.paymentMonth || getMonthValue();
    const paymentDay = clampNumber(Number(loan.paymentDay) || 1, 1, 31);
    const createdAt = loan.createdAt || new Date().toISOString();
    const rawPayments = Array.isArray(loan.payments) ? loan.payments : [];
    const legacyPaymentsMade = Number(loan.paymentsMade) || 0;
    const paymentFrequency = ["monthly", "weekly"].includes(loan.paymentFrequency) ? loan.paymentFrequency : "monthly";
    const syntheticPayments = rawPayments.length ? [] : createLegacyPayments(legacyPaymentsMade, paymentAmount, startMonth, paymentDay, createdAt, paymentFrequency);

    return {
        id: loan.id || crypto.randomUUID(),
        loanName: String(loan.loanName || "Imported Loan " + (index + 1)).trim(),
        loanAmount: Number(loan.loanAmount) || 0,
        monthlyPayment: paymentAmount,
        interestRate: Number(loan.interestRate) || 0,
        paymentFrequency,
        termValue: Number(loan.termValue) || 0,
        termUnit: ["month", "year", "week"].includes(loan.termUnit) ? loan.termUnit : "month",
        paymentMonth: startMonth,
        paymentDay,
        paymentsMade: Math.max(legacyPaymentsMade, rawPayments.length),
        payments: [...rawPayments, ...syntheticPayments].map(normalizePayment).filter(Boolean),
        createdAt,
        updatedAt: loan.updatedAt || new Date().toISOString()
    };
}

function validateLoanForImport(loan, index) {
    const item = migrateLoan(loan, index);
    if (!item.loanName) {
        throw new Error("Loan record " + (index + 1) + " is missing a name.");
    }
    if (item.loanAmount <= 0 || item.monthlyPayment <= 0 || item.termValue <= 0) {
        throw new Error("Loan record " + (index + 1) + " has invalid amount, payment, or term.");
    }
    return item;
}

function createLegacyPayments(count, amount, startMonth, paymentDay, createdAt, frequency = "monthly") {
    const payments = [];
    for (let index = 0; index < count; index += 1) {
        const dueDate = addInstallments(getStartDate(startMonth, paymentDay), index, frequency);
        payments.push({
            id: crypto.randomUUID(),
            date: toDateInputValue(dueDate),
            amount,
            method: "Legacy",
            note: "Migrated from paid installment count",
            createdAt
        });
    }
    return payments;
}

function normalizePayment(payment) {
    const amount = Number(payment.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
        return null;
    }

    return {
        id: payment.id || crypto.randomUUID(),
        date: payment.date || toDateInputValue(todayDate()),
        amount,
        method: String(payment.method || "").trim(),
        note: String(payment.note || "").trim(),
        createdAt: payment.createdAt || new Date().toISOString()
    };
}

function formatCurrency(value) {
    return "PHP " + Number(value || 0).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatDate(value) {
    if (!value) {
        return "Not set";
    }

    const [year, month, day] = String(value).split("-").map(Number);
    const date = new Date(year, month - 1, day || 1);
    return date.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function formatMonthLabel(date) {
    return date.toLocaleDateString("en-PH", {
        month: "short",
        year: "numeric"
    });
}

function clampNumber(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function getInstallmentCount(termValue, termUnit, frequency = "monthly") {
    const value = Math.max(0, Number(termValue) || 0);

    if (frequency === "weekly") {
        if (termUnit === "year") {
            return value * 52;
        }
        if (termUnit === "month") {
            return value * 4;
        }
        return value;
    }

    if (termUnit === "year") {
        return value * 12;
    }
    if (termUnit === "week") {
        return Math.max(Math.ceil(value / 4), value ? 1 : 0);
    }
    return value;
}

function getScheduleLabel(termValue, termUnit, frequency) {
    const unitLabel = termUnit === "year" ? "year" : termUnit === "week" ? "week" : "month";
    const plural = Number(termValue) === 1 ? unitLabel : unitLabel + "s";
    const cadence = frequency === "weekly" ? "weekly" : "monthly";
    return termValue + " " + plural + " / " + cadence;
}

function getStartDate(paymentMonth, paymentDay) {
    const [year, month] = String(paymentMonth || getMonthValue()).split("-").map(Number);
    const safeYear = year || new Date().getFullYear();
    const safeMonth = month ? month - 1 : new Date().getMonth();
    const lastDay = new Date(safeYear, safeMonth + 1, 0).getDate();
    return new Date(safeYear, safeMonth, clampNumber(paymentDay, 1, lastDay));
}

function addInstallments(startDate, count, frequency) {
    const date = new Date(startDate);
    if (frequency === "weekly") {
        date.setDate(date.getDate() + count * 7);
        return date;
    }

    const originalDay = startDate.getDate();
    date.setMonth(date.getMonth() + count);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(originalDay, lastDay));
    return date;
}

function getPeriodRate(interestRate, frequency) {
    const monthlyRate = Math.max(0, Number(interestRate) || 0) / 100;
    return frequency === "weekly" ? monthlyRate / 4 : monthlyRate;
}

function getSortedPayments(loan) {
    return (loan.payments || [])
        .map(normalizePayment)
        .filter(Boolean)
        .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function normalizeLoan(loan) {
    const payments = getSortedPayments(loan);
    const totalInstallments = getInstallmentCount(loan.termValue, loan.termUnit, loan.paymentFrequency);
    const paidInstallments = Math.min(Math.max(Number(loan.paymentsMade) || 0, payments.length), totalInstallments);
    const paymentAmount = Number(loan.monthlyPayment) || 0;
    const scheduledTotal = paymentAmount * totalInstallments;
    const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const remainingScheduled = Math.max(scheduledTotal - totalPaid, 0);
    const impliedInterestTotal = Math.max(scheduledTotal - (Number(loan.loanAmount) || 0), 0);
    const startDate = getStartDate(loan.paymentMonth, loan.paymentDay);
    const complete = totalInstallments > 0 && paidInstallments >= totalInstallments;
    const nextDueDate = complete ? null : addInstallments(startDate, paidInstallments, loan.paymentFrequency);
    const daysUntilDue = nextDueDate ? Math.ceil((nextDueDate - todayDate()) / MS_PER_DAY) : null;
    const overdue = daysUntilDue !== null && daysUntilDue < 0;
    const dueThisMonth = nextDueDate && nextDueDate.getFullYear() === todayDate().getFullYear() && nextDueDate.getMonth() === todayDate().getMonth();
    const remainingBalance = calculateRemainingBalance(loan, payments, paidInstallments, remainingScheduled);
    const progress = totalInstallments ? (paidInstallments / totalInstallments) * 100 : 0;

    return {
        ...loan,
        loanAmount: Number(loan.loanAmount) || 0,
        monthlyPayment: paymentAmount,
        interestRate: Number(loan.interestRate) || 0,
        paymentFrequency: loan.paymentFrequency || "monthly",
        termValue: Number(loan.termValue) || 0,
        paymentDay: clampNumber(Number(loan.paymentDay) || 1, 1, 31),
        payments,
        paymentsMade: paidInstallments,
        totalInstallments,
        scheduledTotal,
        totalPaid,
        impliedInterestTotal,
        remainingInstallments: Math.max(totalInstallments - paidInstallments, 0),
        remainingScheduled,
        remainingBalance,
        progress,
        complete,
        nextDueDate,
        nextDueLabel: nextDueDate ? formatDate(toDateInputValue(nextDueDate)) : "Paid off",
        daysUntilDue,
        overdue,
        dueThisMonth
    };
}

function calculateRemainingBalance(loan, payments, paidInstallments, remainingScheduled) {
    const rate = getPeriodRate(loan.interestRate, loan.paymentFrequency);
    if (!rate) {
        return remainingScheduled;
    }

    const paymentAmount = Number(loan.monthlyPayment) || 0;
    let balance = Number(loan.loanAmount) || 0;

    for (let index = 0; index < paidInstallments; index += 1) {
        const payment = payments[index];
        const amount = payment ? payment.amount : paymentAmount;
        balance = (balance * (1 + rate)) - amount;
    }

    return Math.max(balance, 0);
}

function getStatus(loan) {
    if (loan.complete) {
        return "completed";
    }
    if (loan.overdue) {
        return "overdue";
    }
    if (loan.dueThisMonth) {
        return "due";
    }
    return "active";
}

function getStatusPill(loan) {
    if (loan.complete) {
        return '<span class="status-pill good"><i class="fas fa-circle-check"></i> Fully paid</span>';
    }
    if (loan.overdue) {
        return '<span class="status-pill bad"><i class="fas fa-triangle-exclamation"></i> Overdue</span>';
    }
    if (loan.dueThisMonth) {
        return '<span class="status-pill warn"><i class="fas fa-calendar-day"></i> Due this month</span>';
    }
    return '<span class="status-pill info"><i class="fas fa-clock"></i> Active</span>';
}

function resetForm() {
    loanForm.reset();
    fields.loanId.value = "";
    fields.paymentsMade.value = "0";
    fields.interestRate.value = "";
    fields.paymentFrequency.value = "monthly";
    fields.paymentMonth.value = getMonthValue();
    document.getElementById("formTitle").textContent = "Add Loan";
    document.getElementById("saveButton").innerHTML = '<i class="fas fa-floppy-disk"></i> Save Loan';
    updatePaymentsHelper();
}

function updatePaymentsHelper() {
    const totalInstallments = getInstallmentCount(fields.termValue.value, fields.termUnit.value, fields.paymentFrequency.value);
    const paidInstallments = clampNumber(Number(fields.paymentsMade.value) || 0, 0, totalInstallments || 0);
    const cadenceNote = fields.paymentFrequency.value === "weekly"
        ? " Weekly frequency uses one installment per week."
        : " Monthly frequency uses one installment per month.";
    document.getElementById("paymentsHelper").textContent =
        "Status will be saved as " + paidInstallments + "/" + totalInstallments + "." + cadenceNote;
}

function renderSummary(normalizedLoans) {
    const totals = normalizedLoans.reduce((acc, loan) => {
        acc.loans += 1;
        acc.remaining += loan.remainingScheduled;
        acc.scheduled += loan.scheduledTotal;
        acc.paid += loan.totalPaid;
        acc.monthly += loan.complete ? 0 : loan.paymentFrequency === "weekly" ? loan.monthlyPayment * 4 : loan.monthlyPayment;
        acc.overdue += loan.overdue ? 1 : 0;
        acc.dueMonth += loan.dueThisMonth && !loan.complete ? 1 : 0;
        acc.completed += loan.complete ? 1 : 0;
        return acc;
    }, {
        loans: 0,
        remaining: 0,
        scheduled: 0,
        paid: 0,
        monthly: 0,
        overdue: 0,
        dueMonth: 0,
        completed: 0
    });

    document.getElementById("summaryLoans").textContent = totals.loans;
    document.getElementById("summaryRemaining").textContent = formatCurrency(totals.remaining);
    document.getElementById("summaryScheduled").textContent = formatCurrency(totals.scheduled);
    document.getElementById("summaryPaid").textContent = formatCurrency(totals.paid);
    document.getElementById("summaryMonthly").textContent = formatCurrency(totals.monthly);
    document.getElementById("summaryOverdue").textContent = totals.overdue;
    document.getElementById("summaryDueMonth").textContent = totals.dueMonth;
    document.getElementById("summaryCompleted").textContent = totals.completed;
}

function renderPaymentOutlook(normalizedLoans) {
    const months = [];
    const current = todayDate();
    for (let index = 0; index < 6; index += 1) {
        months.push(new Date(current.getFullYear(), current.getMonth() + index, 1));
    }

    const totals = months.map((monthStart) => {
        const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
        const total = normalizedLoans.reduce((sum, loan) => {
            if (loan.complete || !loan.nextDueDate) {
                return sum;
            }

            let dueDate = new Date(loan.nextDueDate);
            let amount = 0;
            while (dueDate <= monthEnd && amount < loan.monthlyPayment * 6) {
                if (dueDate >= monthStart) {
                    amount += loan.monthlyPayment;
                }
                dueDate = addInstallments(dueDate, 1, loan.paymentFrequency);
            }
            return sum + amount;
        }, 0);

        return {
            label: formatMonthLabel(monthStart),
            total
        };
    });

    document.getElementById("paymentOutlook").innerHTML = totals.map((item) => {
        return `
            <div class="outlook-item">
                <div class="outlook-month">${escapeHtml(item.label)}</div>
                <div class="outlook-amount">${escapeHtml(formatCurrency(item.total))}</div>
                <div class="outlook-caption">estimated due</div>
            </div>
        `;
    }).join("");
}

function getVisibleLoans() {
    const normalized = loans.map(normalizeLoan);
    const search = state.search.trim().toLowerCase();

    return normalized
        .filter((loan) => {
            const matchesSearch = !search || loan.loanName.toLowerCase().includes(search);
            const status = getStatus(loan);
            const matchesStatus = state.status === "all" || state.status === status;
            return matchesSearch && matchesStatus;
        })
        .sort(sortLoans);
}

function sortLoans(a, b) {
    if (state.sort === "balanceDesc") {
        return b.remainingScheduled - a.remainingScheduled;
    }
    if (state.sort === "progressDesc") {
        return b.progress - a.progress;
    }
    if (state.sort === "newest") {
        return new Date(b.createdAt) - new Date(a.createdAt);
    }
    if (state.sort === "nameAsc") {
        return a.loanName.localeCompare(b.loanName);
    }

    const aDue = a.nextDueDate ? a.nextDueDate.getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.nextDueDate ? b.nextDueDate.getTime() : Number.MAX_SAFE_INTEGER;
    return aDue - bDue;
}

function renderLoans() {
    const normalized = loans.map(normalizeLoan);
    const visibleLoans = getVisibleLoans();

    renderSummary(normalized);
    renderPaymentOutlook(normalized);
    updateViewButtons();
    document.getElementById("resultCount").textContent = visibleLoans.length + " of " + normalized.length + " loans shown";

    if (!visibleLoans.length) {
        loanList.innerHTML = '<div class="empty-state"><i class="fas fa-folder-open fa-2x mb-3"></i><div>No loans match the current view.</div></div>';
        return;
    }

    loanList.innerHTML = state.view === "table" ? renderTable(visibleLoans) : visibleLoans.map(renderCard).join("");
}

function renderCard(loan) {
    const recentPayments = loan.payments.slice(-3).reverse();
    const historyHtml = recentPayments.length
        ? recentPayments.map((payment) => renderHistoryItem(payment, loan.id)).join("")
        : '<div class="helper-text">No payment records yet.</div>';

    return `
        <article class="loan-card">
            <div class="loan-card-top">
                <div>
                    <h3>${escapeHtml(loan.loanName)}</h3>
                    <div class="loan-meta">
                        Next due: ${escapeHtml(loan.nextDueLabel)} | ${escapeHtml(getScheduleLabel(loan.termValue, loan.termUnit, loan.paymentFrequency))}
                    </div>
                </div>
                <div class="status-stack">
                    ${getStatusPill(loan)}
                    <span class="status-pill info">${loan.paymentsMade}/${loan.totalInstallments} paid</span>
                </div>
            </div>

            <div class="detail-grid">
                ${detailBox("Loan Amount", formatCurrency(loan.loanAmount))}
                ${detailBox("Installment", formatCurrency(loan.monthlyPayment))}
                ${detailBox("Interest", getInterestDetailLabel(loan))}
                ${detailBox("Remaining To Pay", formatCurrency(loan.remainingScheduled))}
                ${detailBox("Estimated Principal Balance", formatCurrency(loan.remainingBalance))}
                ${detailBox("Scheduled Total", formatCurrency(loan.scheduledTotal))}
                ${detailBox("Paid So Far", formatCurrency(loan.totalPaid))}
                ${detailBox("Remaining", loan.remainingInstallments + " installment(s)")}
                ${detailBox("Last Updated", formatDate((loan.updatedAt || loan.createdAt).slice(0, 10)))}
            </div>

            <div class="progress">
                <div class="progress-bar" role="progressbar" aria-valuenow="${loan.progress.toFixed(0)}" aria-valuemin="0" aria-valuemax="100" style="width: ${loan.progress.toFixed(2)}%"></div>
            </div>

            <div class="payment-history">
                <div class="history-title">Recent Payments</div>
                <div class="history-list">${historyHtml}</div>
            </div>

            <div class="card-actions">
                <button type="button" class="btn btn-accent" data-action="open-payment" data-id="${escapeHtml(loan.id)}" ${loan.complete ? "disabled" : ""}>
                    <i class="fas fa-hand-holding-dollar"></i> Pay
                </button>
                <button type="button" class="btn btn-soft" data-action="edit-loan" data-id="${escapeHtml(loan.id)}">
                    <i class="fas fa-pen"></i> Edit
                </button>
                <button type="button" class="btn btn-outline-danger" data-action="delete-loan" data-id="${escapeHtml(loan.id)}">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </article>
    `;
}

function detailBox(label, value) {
    return `
        <div class="detail-box">
            <div class="label">${escapeHtml(label)}</div>
            <div class="value">${escapeHtml(value)}</div>
        </div>
    `;
}

function getInterestLabel(loan) {
    if (loan.interestRate) {
        return loan.interestRate + "% monthly";
    }
    if (loan.impliedInterestTotal > 0) {
        return "Included in payment";
    }
    return "None";
}

function getInterestDetailLabel(loan) {
    if (loan.interestRate) {
        return loan.interestRate + "% monthly";
    }
    if (loan.impliedInterestTotal > 0) {
        return "Included: " + formatCurrency(loan.impliedInterestTotal);
    }
    return "None";
}

function renderHistoryItem(payment, loanId) {
    const note = [payment.method, payment.note].filter(Boolean).join(" - ") || "No note";
    return `
        <div class="history-item">
            <strong>${escapeHtml(formatDate(payment.date))}</strong>
            <span>${escapeHtml(formatCurrency(payment.amount))}</span>
            <span class="history-note">${escapeHtml(note)}</span>
            <button type="button" class="btn btn-soft" data-action="delete-payment" data-id="${escapeHtml(loanId)}" data-payment-id="${escapeHtml(payment.id)}">
                <i class="fas fa-rotate-left"></i> Undo
            </button>
        </div>
    `;
}

function renderTable(visibleLoans) {
    return `
        <div class="table-wrap">
            <table class="loan-table">
                <thead>
                    <tr>
                        <th>Loan</th>
                        <th>Status</th>
                        <th>Schedule</th>
                        <th>Loan Amount</th>
                        <th>Installment</th>
                        <th>Interest</th>
                        <th>Total To Pay</th>
                        <th>Paid So Far</th>
                        <th>Remaining To Pay</th>
                        <th>Progress</th>
                        <th>Payment History</th>
                        <th>Updated</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${visibleLoans.map(renderTableRow).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function renderTableRow(loan) {
    const latestPayment = loan.payments.length ? loan.payments[loan.payments.length - 1] : null;
    const latestPaymentLabel = latestPayment
        ? formatDate(latestPayment.date) + " / " + formatCurrency(latestPayment.amount)
        : "No payments";

    return `
        <tr>
            <td>
                <strong>${escapeHtml(loan.loanName)}</strong>
                <div class="loan-meta">Started ${escapeHtml(loan.paymentMonth || "Not set")}</div>
            </td>
            <td>${getStatusPill(loan)}</td>
            <td>
                <strong>${escapeHtml(loan.nextDueLabel)}</strong>
                <div class="loan-meta">${escapeHtml(getScheduleLabel(loan.termValue, loan.termUnit, loan.paymentFrequency))}</div>
            </td>
            <td>${escapeHtml(formatCurrency(loan.loanAmount))}</td>
            <td>${escapeHtml(formatCurrency(loan.monthlyPayment))}</td>
            <td>${escapeHtml(getInterestLabel(loan))}</td>
            <td>${escapeHtml(formatCurrency(loan.scheduledTotal))}</td>
            <td>
                <strong>${escapeHtml(formatCurrency(loan.totalPaid))}</strong>
                <div class="loan-meta">${loan.paymentsMade}/${loan.totalInstallments} installments</div>
            </td>
            <td>
                <strong>${escapeHtml(formatCurrency(loan.remainingScheduled))}</strong>
                <div class="loan-meta">${loan.remainingInstallments} left</div>
                <div class="loan-meta">Est. principal ${escapeHtml(formatCurrency(loan.remainingBalance))}</div>
            </td>
            <td>
                <strong>${loan.progress.toFixed(0)}%</strong>
                <div class="mini-progress">
                    <div style="width: ${loan.progress.toFixed(2)}%"></div>
                </div>
            </td>
            <td>
                ${escapeHtml(latestPaymentLabel)}
                <div class="loan-meta">${loan.payments.length} payment record(s)</div>
            </td>
            <td>${escapeHtml(formatDate((loan.updatedAt || loan.createdAt).slice(0, 10)))}</td>
            <td>
                <div class="table-actions">
                    <button type="button" class="btn btn-soft" data-action="view-loan" data-id="${escapeHtml(loan.id)}" title="View">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button type="button" class="btn btn-accent" data-action="open-payment" data-id="${escapeHtml(loan.id)}" ${loan.complete ? "disabled" : ""} title="Pay">
                        <i class="fas fa-hand-holding-dollar"></i>
                    </button>
                    <button type="button" class="btn btn-soft" data-action="edit-loan" data-id="${escapeHtml(loan.id)}" title="Edit">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button type="button" class="btn btn-outline-danger" data-action="delete-loan" data-id="${escapeHtml(loan.id)}" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        </tr>
    `;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getFormData() {
    const termValue = Number(fields.termValue.value);
    const monthlyPayment = Number(fields.monthlyPayment.value);
    const loanAmount = Number(fields.loanAmount.value);
    const paymentDay = Number(fields.paymentDay.value);
    const interestRate = Number(fields.interestRate.value) || 0;
    const totalInstallments = getInstallmentCount(termValue, fields.termUnit.value, fields.paymentFrequency.value);
    const paidInstallments = clampNumber(Number(fields.paymentsMade.value) || 0, 0, totalInstallments);
    const existingLoan = fields.loanId.value ? findLoan(fields.loanId.value) : null;

    if (!fields.loanName.value.trim()) {
        throw new Error("Loan name is required.");
    }
    if (loanAmount <= 0 || monthlyPayment <= 0 || termValue <= 0) {
        throw new Error("Loan amount, payment amount, and term must be greater than zero.");
    }
    if (interestRate < 0) {
        throw new Error("Interest rate cannot be negative.");
    }
    if (paymentDay < 1 || paymentDay > 31) {
        throw new Error("Payment day must be between 1 and 31.");
    }

    return {
        id: fields.loanId.value || crypto.randomUUID(),
        loanName: fields.loanName.value.trim(),
        loanAmount,
        monthlyPayment,
        interestRate,
        paymentFrequency: fields.paymentFrequency.value,
        termValue,
        termUnit: fields.termUnit.value,
        paymentMonth: fields.paymentMonth.value,
        paymentDay,
        paymentsMade: Math.max(paidInstallments, existingLoan ? getSortedPayments(existingLoan).length : 0),
        payments: existingLoan ? getSortedPayments(existingLoan) : createLegacyPayments(paidInstallments, monthlyPayment, fields.paymentMonth.value, paymentDay, new Date().toISOString(), fields.paymentFrequency.value),
        createdAt: existingLoan ? existingLoan.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
}

function findLoan(id) {
    return loans.find((loan) => loan.id === id);
}

function updateViewButtons() {
    controls.cardView.classList.toggle("active", state.view === "cards");
    controls.tableView.classList.toggle("active", state.view === "table");
}

function openLoanModal(mode = "add") {
    if (mode === "add") {
        resetForm();
    }
    loanModal.classList.add("open");
    loanModal.setAttribute("aria-hidden", "false");
    fields.loanName.focus();
}

function closeLoanModal() {
    loanModal.classList.remove("open");
    loanModal.setAttribute("aria-hidden", "true");
}

function openLoanViewModal(id) {
    const rawLoan = findLoan(id);
    if (!rawLoan) {
        return;
    }

    const loan = normalizeLoan(rawLoan);
    const historyHtml = loan.payments.length
        ? loan.payments.slice().reverse().map((payment) => renderHistoryItem(payment, loan.id)).join("")
        : '<div class="helper-text">No payment records yet.</div>';

    document.getElementById("loanViewTitle").textContent = loan.loanName;
    document.getElementById("loanViewContent").innerHTML = `
        <div class="view-summary">
            ${getStatusPill(loan)}
            <span class="status-pill info">${loan.paymentsMade}/${loan.totalInstallments} paid</span>
        </div>
        <div class="detail-grid">
            ${detailBox("Loan Amount", formatCurrency(loan.loanAmount))}
            ${detailBox("Installment", formatCurrency(loan.monthlyPayment))}
            ${detailBox("Interest", getInterestDetailLabel(loan))}
            ${detailBox("Implied Finance Charge", formatCurrency(loan.impliedInterestTotal))}
            ${detailBox("Total To Pay", formatCurrency(loan.scheduledTotal))}
            ${detailBox("Paid So Far", formatCurrency(loan.totalPaid))}
            ${detailBox("Remaining To Pay", formatCurrency(loan.remainingScheduled))}
            ${detailBox("Estimated Principal Balance", formatCurrency(loan.remainingBalance))}
            ${detailBox("Progress", loan.progress.toFixed(0) + "%")}
            ${detailBox("Next Due", loan.nextDueLabel)}
            ${detailBox("Term", getScheduleLabel(loan.termValue, loan.termUnit, loan.paymentFrequency))}
            ${detailBox("Due Day", "Day " + loan.paymentDay)}
            ${detailBox("Last Updated", formatDate((loan.updatedAt || loan.createdAt).slice(0, 10)))}
        </div>
        <div class="payment-history">
            <div class="history-title">Payment History</div>
            <div class="history-list">${historyHtml}</div>
        </div>
        <div class="modal-actions">
            <button type="button" class="btn btn-accent" data-action="open-payment" data-id="${escapeHtml(loan.id)}" ${loan.complete ? "disabled" : ""}>
                <i class="fas fa-hand-holding-dollar"></i> Pay
            </button>
            <button type="button" class="btn btn-soft" data-action="edit-loan" data-id="${escapeHtml(loan.id)}">
                <i class="fas fa-pen"></i> Edit
            </button>
        </div>
    `;
    loanViewModal.classList.add("open");
    loanViewModal.setAttribute("aria-hidden", "false");
}

function closeLoanViewModal() {
    loanViewModal.classList.remove("open");
    loanViewModal.setAttribute("aria-hidden", "true");
    document.getElementById("loanViewContent").innerHTML = "";
}

function openPaymentModal(id) {
    const rawLoan = findLoan(id);
    if (!rawLoan) {
        return;
    }

    const loan = normalizeLoan(rawLoan);
    if (loan.complete) {
        return;
    }

    paymentFields.loanId.value = id;
    paymentFields.date.value = toDateInputValue(todayDate());
    paymentFields.amount.value = loan.monthlyPayment.toFixed(2);
    paymentFields.method.value = "";
    paymentFields.note.value = "";
    document.getElementById("paymentModalTitle").textContent = loan.loanName;
    closeLoanViewModal();
    paymentModal.classList.add("open");
    paymentModal.setAttribute("aria-hidden", "false");
    paymentFields.amount.focus();
}

function closePaymentModal() {
    paymentModal.classList.remove("open");
    paymentModal.setAttribute("aria-hidden", "true");
    paymentForm.reset();
}

function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast-message";
    toast.textContent = message;
    document.getElementById("toastRegion").appendChild(toast);
    setTimeout(() => toast.remove(), 2800);
}

function downloadJsonBackup(filePrefix = "loan-management-data") {
    const blob = new Blob([JSON.stringify(loans, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filePrefix + "-" + toDateInputValue(todayDate()) + ".json";
    link.click();
    URL.revokeObjectURL(url);
}

loanForm.addEventListener("submit", (event) => {
    event.preventDefault();

    try {
        const loan = getFormData();
        const existingIndex = loans.findIndex((item) => item.id === loan.id);

        if (existingIndex >= 0) {
            loans[existingIndex] = loan;
            showToast("Loan updated.");
        } else {
            loans.push(loan);
            showToast("Loan saved.");
        }

        saveLoans();
        renderLoans();
        resetForm();
        closeLoanModal();
    } catch (error) {
        showToast(error.message);
    }
});

paymentForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const loan = findLoan(paymentFields.loanId.value);
    if (!loan) {
        return;
    }

    const normalized = normalizeLoan(loan);
    const amount = Number(paymentFields.amount.value);
    if (!Number.isFinite(amount) || amount <= 0) {
        showToast("Payment amount must be greater than zero.");
        return;
    }

    loan.payments = getSortedPayments(loan);
    loan.payments.push({
        id: crypto.randomUUID(),
        date: paymentFields.date.value,
        amount,
        method: paymentFields.method.value.trim(),
        note: paymentFields.note.value.trim(),
        createdAt: new Date().toISOString()
    });
    loan.paymentsMade = Math.min(normalized.totalInstallments, Math.max(Number(loan.paymentsMade) || 0, loan.payments.length));
    loan.updatedAt = new Date().toISOString();
    saveLoans();
    closePaymentModal();
    renderLoans();
    showToast("Payment recorded.");
});

document.getElementById("openLoanModalButton").addEventListener("click", () => openLoanModal("add"));
document.getElementById("cancelEditButton").addEventListener("click", resetForm);
document.getElementById("closeLoanModal").addEventListener("click", closeLoanModal);
document.getElementById("closeLoanViewModal").addEventListener("click", closeLoanViewModal);
document.getElementById("closePaymentModal").addEventListener("click", closePaymentModal);
document.getElementById("cancelPaymentButton").addEventListener("click", closePaymentModal);

loanModal.addEventListener("click", (event) => {
    if (event.target === loanModal) {
        closeLoanModal();
    }
});

loanViewModal.addEventListener("click", (event) => {
    if (event.target === loanViewModal) {
        closeLoanViewModal();
    }
});

paymentModal.addEventListener("click", (event) => {
    if (event.target === paymentModal) {
        closePaymentModal();
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && loanModal.classList.contains("open")) {
        closeLoanModal();
    }
    if (event.key === "Escape" && loanViewModal.classList.contains("open")) {
        closeLoanViewModal();
    }
    if (event.key === "Escape" && paymentModal.classList.contains("open")) {
        closePaymentModal();
    }
});

document.getElementById("exportJsonButton").addEventListener("click", () => {
    downloadJsonBackup();
    showToast("Export created.");
});

document.getElementById("importJsonButton").addEventListener("click", () => {
    jsonFileInput.click();
});

jsonFileInput.addEventListener("change", async (event) => {
    const [file] = event.target.files;
    if (!file) {
        return;
    }

    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) {
            throw new Error("JSON file must contain an array of loans.");
        }

        loans = parsed.map(validateLoanForImport);
        saveLoans();
        renderLoans();
        resetForm();
        showToast("Import complete.");
    } catch (error) {
        showToast("Import failed: " + error.message);
    } finally {
        jsonFileInput.value = "";
    }
});

document.getElementById("resetStorageButton").addEventListener("click", () => {
    const confirmed = confirm("Delete all saved loan data from localStorage? Export a backup first if you need it.");
    if (!confirmed) {
        return;
    }

    if (loans.length) {
        downloadJsonBackup("loan-management-backup-before-reset");
    }

    loans = [];
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    renderLoans();
    resetForm();
    showToast("Storage reset.");
});

loanList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) {
        return;
    }

    const id = button.dataset.id;
    const action = button.dataset.action;
    if (action === "view-loan") {
        openLoanViewModal(id);
    }
    if (action === "open-payment") {
        openPaymentModal(id);
    }
    if (action === "edit-loan") {
        editLoan(id);
    }
    if (action === "delete-loan") {
        deleteLoan(id);
    }
    if (action === "delete-payment") {
        deletePayment(id, button.dataset.paymentId);
    }
});

document.getElementById("loanViewContent").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) {
        return;
    }

    const id = button.dataset.id;
    const action = button.dataset.action;
    if (action === "open-payment") {
        openPaymentModal(id);
    }
    if (action === "edit-loan") {
        editLoan(id);
    }
    if (action === "delete-payment") {
        deletePayment(id, button.dataset.paymentId);
    }
});

function editLoan(id) {
    const loan = findLoan(id);
    if (!loan) {
        return;
    }
    const item = normalizeLoan(loan);

    fields.loanId.value = item.id;
    fields.loanName.value = item.loanName;
    fields.loanAmount.value = item.loanAmount;
    fields.monthlyPayment.value = item.monthlyPayment;
    fields.interestRate.value = item.interestRate || "";
    fields.paymentFrequency.value = item.paymentFrequency;
    fields.termValue.value = item.termValue;
    fields.termUnit.value = item.termUnit;
    fields.paymentMonth.value = item.paymentMonth;
    fields.paymentDay.value = item.paymentDay;
    fields.paymentsMade.value = item.paymentsMade;

    document.getElementById("formTitle").textContent = "Edit Loan";
    document.getElementById("saveButton").innerHTML = '<i class="fas fa-floppy-disk"></i> Update Loan';
    updatePaymentsHelper();
    closeLoanViewModal();
    openLoanModal("edit");
}

function deleteLoan(id) {
    const loan = findLoan(id);
    if (!loan) {
        return;
    }

    const confirmed = confirm('Delete "' + loan.loanName + '"?');
    if (!confirmed) {
        return;
    }

    loans = loans.filter((item) => item.id !== id);
    saveLoans();
    renderLoans();

    if (fields.loanId.value === id) {
        resetForm();
    }
    showToast("Loan deleted.");
}

function deletePayment(id, paymentId) {
    const loan = findLoan(id);
    if (!loan) {
        return;
    }

    loan.payments = getSortedPayments(loan).filter((payment) => payment.id !== paymentId);
    loan.paymentsMade = Math.min(Number(loan.paymentsMade) || 0, loan.payments.length);
    loan.updatedAt = new Date().toISOString();
    saveLoans();
    renderLoans();
    showToast("Payment removed.");
}

controls.search.addEventListener("input", (event) => {
    state.search = event.target.value;
    renderLoans();
});

controls.status.addEventListener("change", (event) => {
    state.status = event.target.value;
    renderLoans();
});

controls.sort.addEventListener("change", (event) => {
    state.sort = event.target.value;
    renderLoans();
});

[controls.cardView, controls.tableView].forEach((button) => {
    button.addEventListener("click", () => {
        state.view = button.dataset.view;
        renderLoans();
    });
});

["termValue", "termUnit", "paymentsMade", "paymentFrequency"].forEach((key) => {
    fields[key].addEventListener("input", updatePaymentsHelper);
    fields[key].addEventListener("change", updatePaymentsHelper);
});

resetForm();
renderLoans();
