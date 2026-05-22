        const STORAGE_KEY = "loan_management_records_v1";
        const loanForm = document.getElementById("loanForm");
        const loanList = document.getElementById("loanList");
        const jsonFileInput = document.getElementById("jsonFileInput");

        const fields = {
            loanId: document.getElementById("loanId"),
            loanName: document.getElementById("loanName"),
            loanAmount: document.getElementById("loanAmount"),
            monthlyPayment: document.getElementById("monthlyPayment"),
            termValue: document.getElementById("termValue"),
            termUnit: document.getElementById("termUnit"),
            paymentMonth: document.getElementById("paymentMonth"),
            paymentDay: document.getElementById("paymentDay"),
            paymentsMade: document.getElementById("paymentsMade")
        };

        let loans = loadLoans();

        function loadLoans() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) {
                    return [];
                }

                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            } catch (error) {
                console.error("Failed to read localStorage:", error);
                return [];
            }
        }

        function saveLoans() {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(loans));
        }

        function formatCurrency(value) {
            return "PHP " + Number(value || 0).toLocaleString("en-PH", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });
        }

        function getInstallmentCount(termValue, termUnit) {
            const value = Number(termValue) || 0;

            if (termUnit === "year") {
                return value * 12;
            }

            if (termUnit === "week") {
                return Math.max(Math.ceil(value / 4), 1);
            }

            return value;
        }

        function getScheduleLabel(termValue, termUnit) {
            const unitLabel = termUnit === "year" ? "year" : termUnit === "week" ? "week" : "month";
            const plural = Number(termValue) === 1 ? unitLabel : unitLabel + "s";
            return termValue + " " + plural;
        }

        function clampPaymentsMade(paymentsMade, totalInstallments) {
            const paid = Math.max(0, Number(paymentsMade) || 0);
            return Math.min(paid, totalInstallments);
        }

        function normalizeLoan(loan) {
            const totalInstallments = getInstallmentCount(loan.termValue, loan.termUnit);
            const paidInstallments = clampPaymentsMade(loan.paymentsMade, totalInstallments);
            const scheduledTotal = (Number(loan.monthlyPayment) || 0) * totalInstallments;
            const totalPaid = (Number(loan.monthlyPayment) || 0) * paidInstallments;

            return {
                ...loan,
                loanAmount: Number(loan.loanAmount) || 0,
                monthlyPayment: Number(loan.monthlyPayment) || 0,
                termValue: Number(loan.termValue) || 0,
                paymentDay: Number(loan.paymentDay) || 1,
                paymentsMade: paidInstallments,
                totalInstallments,
                scheduledTotal,
                totalPaid,
                remainingInstallments: Math.max(totalInstallments - paidInstallments, 0),
                remainingScheduled: Math.max(scheduledTotal - totalPaid, 0)
            };
        }

        function resetForm() {
            loanForm.reset();
            fields.loanId.value = "";
            fields.paymentsMade.value = "0";
            fields.paymentMonth.value = new Date().toISOString().slice(0, 7);
            document.getElementById("formTitle").textContent = "Add Loan";
            document.getElementById("saveButton").innerHTML = '<i class="fas fa-floppy-disk"></i> Save Loan';
            updatePaymentsHelper();
        }

        function updatePaymentsHelper() {
            const totalInstallments = getInstallmentCount(fields.termValue.value, fields.termUnit.value);
            const paidInstallments = clampPaymentsMade(fields.paymentsMade.value, totalInstallments);
            const unitNote = fields.termUnit.value === "week"
                ? " Weekly terms are converted into monthly installments."
                : "";
            document.getElementById("paymentsHelper").textContent =
                "Status will be saved as " + paidInstallments + "/" + totalInstallments + "." + unitNote;
        }

        function renderSummary() {
            const normalized = loans.map(normalizeLoan);

            const totals = normalized.reduce((acc, loan) => {
                acc.loans += 1;
                acc.amount += loan.loanAmount;
                acc.scheduled += loan.scheduledTotal;
                acc.paid += loan.totalPaid;
                return acc;
            }, {
                loans: 0,
                amount: 0,
                scheduled: 0,
                paid: 0
            });

            document.getElementById("summaryLoans").textContent = totals.loans;
            document.getElementById("summaryAmount").textContent = formatCurrency(totals.amount);
            document.getElementById("summaryScheduled").textContent = formatCurrency(totals.scheduled);
            document.getElementById("summaryPaid").textContent = formatCurrency(totals.paid);
        }

        function renderLoans() {
            renderSummary();

            if (!loans.length) {
                loanList.innerHTML = '<div class="empty-state"><i class="fas fa-folder-open fa-2x mb-3"></i><div>No loans saved yet. Add your first loan on the left.</div></div>';
                return;
            }

            const sortedLoans = [...loans].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

            loanList.innerHTML = sortedLoans.map((loan) => {
                const item = normalizeLoan(loan);
                const progress = item.totalInstallments ? (item.paymentsMade / item.totalInstallments) * 100 : 0;
                const complete = item.paymentsMade >= item.totalInstallments && item.totalInstallments > 0;
                const paymentMonth = item.paymentMonth || "Not set";

                return `
                    <article class="loan-card">
                        <div class="loan-card-top">
                            <div>
                                <h3>${escapeHtml(item.loanName)}</h3>
                                <div class="loan-meta">
                                    Start month: ${escapeHtml(paymentMonth)} | Pay every month on day ${item.paymentDay}
                                </div>
                            </div>
                            <div class="status-pill ${complete ? "good" : "warn"}">
                                <i class="fas ${complete ? "fa-circle-check" : "fa-hourglass-half"}"></i>
                                ${item.paymentsMade}/${item.totalInstallments} paid
                            </div>
                        </div>

                        <div class="detail-grid">
                            <div class="detail-box">
                                <div class="label">Loan Amount</div>
                                <div class="value">${formatCurrency(item.loanAmount)}</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Monthly Payment</div>
                                <div class="value">${formatCurrency(item.monthlyPayment)}</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Loan Term</div>
                                <div class="value">${escapeHtml(getScheduleLabel(item.termValue, item.termUnit))}</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Remaining</div>
                                <div class="value">${item.remainingInstallments} installment(s)</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Scheduled Total</div>
                                <div class="value">${formatCurrency(item.scheduledTotal)}</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Paid So Far</div>
                                <div class="value">${formatCurrency(item.totalPaid)}</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Unpaid Balance</div>
                                <div class="value">${formatCurrency(item.remainingScheduled)}</div>
                            </div>
                            <div class="detail-box">
                                <div class="label">Record</div>
                                <div class="value">${item.paymentsMade}/${item.totalInstallments}</div>
                            </div>
                        </div>

                        <div class="progress">
                            <div class="progress-bar" role="progressbar" style="width: ${progress.toFixed(2)}%"></div>
                        </div>

                        <div class="card-actions">
                            <button type="button" class="btn btn-accent" onclick="payLoan('${item.id}')" ${complete ? "disabled" : ""}>
                                <i class="fas fa-hand-holding-dollar"></i> Pay Loan
                            </button>
                            <button type="button" class="btn btn-soft" onclick="editLoan('${item.id}')">
                                <i class="fas fa-pen"></i> Edit
                            </button>
                            <button type="button" class="btn btn-outline-danger" onclick="deleteLoan('${item.id}')">
                                <i class="fas fa-trash"></i> Delete
                            </button>
                        </div>
                    </article>
                `;
            }).join("");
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
            const totalInstallments = getInstallmentCount(termValue, fields.termUnit.value);
            const paymentsMade = clampPaymentsMade(fields.paymentsMade.value, totalInstallments);

            if (!fields.loanName.value.trim()) {
                throw new Error("Loan name is required.");
            }

            if (loanAmount <= 0 || monthlyPayment <= 0 || termValue <= 0) {
                throw new Error("Loan amount, monthly payment, and term must be greater than zero.");
            }

            if (paymentDay < 1 || paymentDay > 31) {
                throw new Error("Payment day must be between 1 and 31.");
            }

            return {
                id: fields.loanId.value || crypto.randomUUID(),
                loanName: fields.loanName.value.trim(),
                loanAmount,
                monthlyPayment,
                termValue,
                termUnit: fields.termUnit.value,
                paymentMonth: fields.paymentMonth.value,
                paymentDay,
                paymentsMade,
                createdAt: fields.loanId.value ? findLoan(fields.loanId.value).createdAt : new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
        }

        function findLoan(id) {
            return loans.find((loan) => loan.id === id);
        }

        loanForm.addEventListener("submit", (event) => {
            event.preventDefault();

            try {
                const loan = getFormData();
                const existingIndex = loans.findIndex((item) => item.id === loan.id);

                if (existingIndex >= 0) {
                    loans[existingIndex] = loan;
                } else {
                    loans.push(loan);
                }

                saveLoans();
                renderLoans();
                resetForm();
            } catch (error) {
                alert(error.message);
            }
        });

        document.getElementById("cancelEditButton").addEventListener("click", resetForm);

        document.getElementById("exportJsonButton").addEventListener("click", () => {
            const blob = new Blob([JSON.stringify(loans, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "loan-management-data.json";
            link.click();
            URL.revokeObjectURL(url);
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

                loans = parsed.map((loan, index) => ({
                    id: loan.id || crypto.randomUUID(),
                    loanName: loan.loanName || "Imported Loan " + (index + 1),
                    loanAmount: Number(loan.loanAmount) || 0,
                    monthlyPayment: Number(loan.monthlyPayment) || 0,
                    termValue: Number(loan.termValue) || 0,
                    termUnit: ["month", "year", "week"].includes(loan.termUnit) ? loan.termUnit : "month",
                    paymentMonth: loan.paymentMonth || new Date().toISOString().slice(0, 7),
                    paymentDay: Number(loan.paymentDay) || 1,
                    paymentsMade: Number(loan.paymentsMade) || 0,
                    createdAt: loan.createdAt || new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                }));

                saveLoans();
                renderLoans();
                resetForm();
            } catch (error) {
                alert("Import failed: " + error.message);
            } finally {
                jsonFileInput.value = "";
            }
        });

        document.getElementById("resetStorageButton").addEventListener("click", () => {
            const confirmed = confirm("Delete all saved loan data from localStorage?");
            if (!confirmed) {
                return;
            }

            loans = [];
            localStorage.removeItem(STORAGE_KEY);
            renderLoans();
            resetForm();
        });

        window.editLoan = function(id) {
            const loan = findLoan(id);
            if (!loan) {
                return;
            }

            fields.loanId.value = loan.id;
            fields.loanName.value = loan.loanName;
            fields.loanAmount.value = loan.loanAmount;
            fields.monthlyPayment.value = loan.monthlyPayment;
            fields.termValue.value = loan.termValue;
            fields.termUnit.value = loan.termUnit;
            fields.paymentMonth.value = loan.paymentMonth;
            fields.paymentDay.value = loan.paymentDay;
            fields.paymentsMade.value = loan.paymentsMade;

            document.getElementById("formTitle").textContent = "Edit Loan";
            document.getElementById("saveButton").innerHTML = '<i class="fas fa-floppy-disk"></i> Update Loan';
            updatePaymentsHelper();
            window.scrollTo({ top: 0, behavior: "smooth" });
        };

        window.deleteLoan = function(id) {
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
        };

        window.payLoan = function(id) {
            const loan = findLoan(id);
            if (!loan) {
                return;
            }

            const totalInstallments = getInstallmentCount(loan.termValue, loan.termUnit);
            if (loan.paymentsMade >= totalInstallments) {
                alert("This loan is already fully paid.");
                return;
            }

            loan.paymentsMade += 1;
            loan.updatedAt = new Date().toISOString();
            saveLoans();
            renderLoans();

            if (fields.loanId.value === id) {
                fields.paymentsMade.value = loan.paymentsMade;
                updatePaymentsHelper();
            }
        };

        ["termValue", "termUnit", "paymentsMade"].forEach((key) => {
            fields[key].addEventListener("input", updatePaymentsHelper);
            fields[key].addEventListener("change", updatePaymentsHelper);
        });

        resetForm();
        renderLoans();