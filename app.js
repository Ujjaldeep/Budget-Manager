// app.js — Full updated file
// Features:
// - Transaction add / edit (inline two-column form) / delete
// - Validation (no negative, no letters in amount, required fields)
// - Analytics (Chart.js) with category, trend, budget-vs-spent
// - Export CSV / JSON
// - Budget alerts + toast
// - Theme toggle (light/dark)
// - Persists to localStorage

// -------------------- Transaction Model --------------------
class Transaction {
    constructor(description, amount, date) {
      this.id = Date.now() + Math.random();
      this.description = description;
      this.amount = parseFloat(amount);
      this.date = date;
    }
  
    getFormattedDate() {
      return new Date(this.date).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    }
  }
  
  // -------------------- Budget Model --------------------
  class Budget {
    constructor(name, allocatedAmount = 0) {
      this.name = name;
      this.allocatedAmount = parseFloat(allocatedAmount) || 0;
      this.transactions = [];
    }
  
    addTransaction(transaction) {
      this.transactions.push(transaction);
      this.saveToLocalStorage();
    }
  
    removeTransaction(transactionId) {
      this.transactions = this.transactions.filter(t => t.id !== transactionId);
      this.saveToLocalStorage();
    }
  
    getTotalSpent() {
      return this.transactions.reduce((total, t) => total + t.amount, 0);
    }
  
    getRemaining() {
      return this.allocatedAmount - this.getTotalSpent();
    }
  
    getPercentageSpent() {
      if (this.allocatedAmount === 0) return 0;
      return (this.getTotalSpent() / this.allocatedAmount) * 100;
    }
  
    getPercentageRemaining() {
      if (this.allocatedAmount === 0) return 0;
      return (this.getRemaining() / this.allocatedAmount) * 100;
    }
  
    setAllocatedAmount(amount) {
      this.allocatedAmount = parseFloat(amount) || 0;
      this.saveToLocalStorage();
    }
  
    saveToLocalStorage() {
      // handled by BudgetManager
    }
  }
  
  // -------------------- Budget Manager --------------------
  class BudgetManager {
    constructor() {
      this.income = 0;
      this.budgets = {
        food: new Budget('Food'),
        lifestyle: new Budget('Lifestyle'),
        misc: new Budget('Misc')
      };
      this.loadFromLocalStorage();
    }
  
    setIncome(amount) {
      this.income = parseFloat(amount) || 0;
      this.saveToLocalStorage();
    }
  
    setBudgetAllocation(budgetName, amount) {
      if (this.budgets[budgetName]) {
        this.budgets[budgetName].setAllocatedAmount(amount);
        this.saveToLocalStorage();
      }
    }
  
    addTransaction(budgetName, transaction) {
      if (this.budgets[budgetName]) {
        this.budgets[budgetName].addTransaction(transaction);
        this.saveToLocalStorage();
      }
    }
  
    removeTransaction(budgetName, transactionId) {
      if (this.budgets[budgetName]) {
        this.budgets[budgetName].removeTransaction(transactionId);
        this.saveToLocalStorage();
      }
    }
  
    getTotalAllocated() {
      return Object.values(this.budgets).reduce((total, budget) => total + (budget.allocatedAmount || 0), 0);
    }
  
    getTotalSpent() {
      return Object.values(this.budgets).reduce((total, budget) => total + budget.getTotalSpent(), 0);
    }
  
    getRemainingIncome() {
      return this.income - this.getTotalAllocated();
    }
  
    saveToLocalStorage() {
      const data = {
        income: this.income,
        budgets: {}
      };
  
      for (const [key, budget] of Object.entries(this.budgets)) {
        data.budgets[key] = {
          name: budget.name,
          allocatedAmount: budget.allocatedAmount,
          transactions: budget.transactions
        };
      }
  
      localStorage.setItem('budgetManager', JSON.stringify(data));
    }
  
    loadFromLocalStorage() {
      const saved = localStorage.getItem('budgetManager');
      if (!saved) return;
      try {
        const data = JSON.parse(saved);
        this.income = data.income || 0;
        for (const [key, budgetData] of Object.entries(data.budgets || {})) {
          if (this.budgets[key]) {
            this.budgets[key].allocatedAmount = budgetData.allocatedAmount || 0;
            this.budgets[key].transactions = (budgetData.transactions || []).map(t => new Transaction(t.description, t.amount, t.date));
          }
        }
      } catch (err) {
        console.error('Failed to parse budgetManager from localStorage', err);
      }
    }
  }
  
  // -------------------- UI Controller --------------------
  class UIController {
    constructor(budgetManager) {
      this.budgetManager = budgetManager;
      this.currentPage = 'overview';
  
      // editing state
      this.editingTransactionId = null; // id of transaction currently being edited
  
      // alert state to avoid repeating toasts too often
      this.budgetAlertState = {
        food: false,
        lifestyle: false,
        misc: false
      };
  
      // chart holders
      this.categoryChart = null;
      this.trendChart = null;
      this.budgetChart = null;
  
      this.toastTimeout = null;
  
      this.initializeEventListeners();
      this.updateAllPages();
    }
  
    initializeEventListeners() {
      // Navigation
      document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const page = e.target.dataset.page;
          if (!page) return;
          this.showPage(page);
        });
      });
  
      // Transaction forms - Add
      const fForm = document.getElementById('food-transaction-form');
      if (fForm) fForm.addEventListener('submit', (e) => { e.preventDefault(); this.handleAddTransaction('food'); });
  
      const lForm = document.getElementById('lifestyle-transaction-form');
      if (lForm) lForm.addEventListener('submit', (e) => { e.preventDefault(); this.handleAddTransaction('lifestyle'); });
  
      const mForm = document.getElementById('misc-transaction-form');
      if (mForm) mForm.addEventListener('submit', (e) => { e.preventDefault(); this.handleAddTransaction('misc'); });
  
      // Settings save
      const settingsForm = document.getElementById('settings-form');
      if (settingsForm) settingsForm.addEventListener('submit', (e) => { e.preventDefault(); this.handleSaveSettings(); });
  
      // Export buttons
      const exportCsvBtn = document.getElementById('export-csv');
      if (exportCsvBtn) exportCsvBtn.addEventListener('click', () => this.handleExportCSV());
  
      const exportJsonBtn = document.getElementById('export-json');
      if (exportJsonBtn) exportJsonBtn.addEventListener('click', () => this.handleExportJSON());
  
      // Delegated click: edit / delete / cancel start
      document.addEventListener('click', (e) => {
        const target = e.target;
  
        // Edit button: enter inline edit mode
        if (target.classList.contains('edit-btn')) {
          const id = Number(target.dataset.id);
          this.editingTransactionId = id;
          this.deletingTransactionId = null; // clear delete state
          this.updateAllPages();
          // focus first input after a tick
          setTimeout(() => {
            const input = document.querySelector(`.transaction-edit-form[data-id="${id}"] .edit-desc`);
            if (input) input.focus();
          }, 60);
          return;
        }
  
        // Delete button: enter delete confirmation mode
        if (target.classList.contains('delete-btn')) {
          const id = Number(target.dataset.id);
          this.deletingTransactionId = id;
          this.editingTransactionId = null; // clear edit state
          this.updateAllPages();
          return;
        }
  
        // Confirm delete button
        if (target.classList.contains('confirm-delete-btn')) {
          const id = Number(target.dataset.id);
          const budget = target.dataset.budget;
          const input = document.querySelector(`.delete-confirm-input`);
          if (input && input.value.trim().toLowerCase() === 'delete') {
            this.budgetManager.removeTransaction(budget, id);
            this.deletingTransactionId = null;
            this.updateAllPages();
          } else {
            this.showToast('Type "delete" to confirm.');
          }
          return;
        }
  
        // Cancel delete button
        if (target.classList.contains('cancel-delete-btn')) {
          this.deletingTransactionId = null;
          this.updateAllPages();
          return;
        }
  
        // Cancel button inside inline form
        if (target.classList.contains('cancel-btn')) {
          this.editingTransactionId = null;
          this.updateAllPages();
          return;
        }
      });
  
      // Delegated submit: inline edit save
      document.addEventListener('submit', (e) => {
        if (e.target && e.target.classList && e.target.classList.contains('transaction-edit-form')) {
          e.preventDefault();
          const form = e.target;
          const id = Number(form.dataset.id);
          const budget = form.dataset.budget;
  
          const desc = (form.querySelector('.edit-desc')?.value || '').trim();
          const amountStr = (form.querySelector('.edit-amount')?.value || '').trim();
          const date = (form.querySelector('.edit-date')?.value || '').trim();
  
          // validation
          if (!desc) {
            this.showToast('Description cannot be empty.');
            return;
          }
  
          // allow only numeric amounts (no letters), positive
          const amount = parseFloat(amountStr);
          if (!isFinite(amount) || amount <= 0) {
            this.showToast('Amount must be a positive number.');
            return;
          }
  
          if (!date) {
            this.showToast('Date is required.');
            return;
          }
  
          // update transaction
          const budgetObj = this.budgetManager.budgets[budget];
          if (!budgetObj) {
            this.showToast('Invalid budget category.');
            return;
          }
  
          const tx = budgetObj.transactions.find(t => t.id === id);
          if (!tx) {
            this.showToast('Transaction not found.');
            return;
          }
  
          tx.description = desc;
          tx.amount = amount;
          tx.date = date;
  
          this.editingTransactionId = null;
          this.budgetManager.saveToLocalStorage();
          this.updateAllPages();
        }
      });
  
      // set today's date defaults
      const today = new Date().toISOString().split('T')[0];
      const fd = document.getElementById('food-date');
      const ld = document.getElementById('lifestyle-date');
      const md = document.getElementById('misc-date');
      if (fd) fd.value = today;
      if (ld) ld.value = today;
      if (md) md.value = today;
    }
  
    showPage(pageName) {
      if (!pageName) return;
      // hide all
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  
      const pageEl = document.getElementById(`${pageName}-page`);
      if (pageEl) pageEl.classList.add('active');
  
      const navBtn = document.querySelector(`.nav-btn[data-page="${pageName}"]`);
      if (navBtn) navBtn.classList.add('active');
  
      this.currentPage = pageName;
      this.updateAllPages();
  
      // update charts when analytics is shown
      if (pageName === 'analytics') {
        setTimeout(() => this.updateAnalyticsPage(), 120);
      }
    }
  
    handleAddTransaction(budgetName) {
      const descEl = document.getElementById(`${budgetName}-description`);
      const amountEl = document.getElementById(`${budgetName}-amount`);
      const dateEl = document.getElementById(`${budgetName}-date`);
  
      if (!descEl || !amountEl || !dateEl) return;
  
      const desc = descEl.value.trim();
      const amountStr = amountEl.value.trim();
      const date = dateEl.value;
  
      // validation
      if (!desc) {
        this.showToast('Description cannot be empty.');
        return;
      }
      const amount = parseFloat(amountStr);
      if (!isFinite(amount) || amount <= 0) {
        this.showToast('Amount must be a positive number.');
        return;
      }
      if (!date) {
        this.showToast('Date is required.');
        return;
      }
  
      const t = new Transaction(desc, amount, date);
      this.budgetManager.addTransaction(budgetName, t);
  
      // reset form
      descEl.value = '';
      amountEl.value = '';
      dateEl.value = new Date().toISOString().split('T')[0];
  
      // ensure any editing state cleared
      this.editingTransactionId = null;
  
      this.updateAllPages();
    }
  
    handleSaveSettings() {
      const income = document.getElementById('income')?.value || 0;
      const f = document.getElementById('food-budget')?.value || 0;
      const l = document.getElementById('lifestyle-budget')?.value || 0;
      const m = document.getElementById('misc-budget')?.value || 0;
  
      // basic validation: non-negative numeric
      const inc = parseFloat(income);
      if (!isFinite(inc) || inc < 0) {
        this.showToast('Income must be a non-negative number.');
        return;
      }
  
      this.budgetManager.setIncome(inc);
      this.budgetManager.setBudgetAllocation('food', parseFloat(f) || 0);
      this.budgetManager.setBudgetAllocation('lifestyle', parseFloat(l) || 0);
      this.budgetManager.setBudgetAllocation('misc', parseFloat(m) || 0);
  
      this.updateAllPages();
      alert('Settings saved successfully!');
    }
  
    handleExportCSV() {
      const rows = [['Category', 'Description', 'Amount', 'Date']];
  
      for (const [key, budget] of Object.entries(this.budgetManager.budgets)) {
        budget.transactions.forEach(t => rows.push([budget.name, t.description, t.amount, t.date]));
      }
  
      const csv = rows.map(r => r.map(cell => {
        // escape commas/quotes
        const s = String(cell).replace(/"/g, '""');
        return `"${s}"`;
      }).join(',')).join('\n');
  
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'budget_data.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
  
      this.showToast('CSV exported.');
    }
  
    handleExportJSON() {
      this.budgetManager.saveToLocalStorage();
      const raw = localStorage.getItem('budgetManager') || '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'budget_data.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
  
      this.showToast('JSON exported.');
    }
  
    showToast(message) {
      const t = document.getElementById('toast');
      if (!t) {
        console.warn('Toast element missing');
        return;
      }
      t.textContent = message;
      t.classList.add('show');
      if (this.toastTimeout) clearTimeout(this.toastTimeout);
      this.toastTimeout = setTimeout(() => t.classList.remove('show'), 3000);
    }
  
    // -------------------- Rendering & Updates --------------------
    updateAllPages() {
      this.updateOverviewPage();
      this.updateBudgetPage('food');
      this.updateBudgetPage('lifestyle');
      this.updateBudgetPage('misc');
      this.updateSettingsPage();
      // analytics page update is heavy; call only when needed
      if (this.currentPage === 'analytics') this.updateAnalyticsPage();
    }
  
    updateOverviewPage() {
      const income = this.budgetManager.income;
      const totalAllocated = this.budgetManager.getTotalAllocated();
      const totalSpent = this.budgetManager.getTotalSpent();
      const remaining = this.budgetManager.getRemainingIncome();
  
      const elIncome = document.getElementById('total-income');
      const elAllocated = document.getElementById('total-allocated');
      const elSpent = document.getElementById('total-spent');
      const elRemaining = document.getElementById('remaining-income');
  
      if (elIncome) elIncome.textContent = (income || 0).toFixed(2);
      if (elAllocated) elAllocated.textContent = (totalAllocated || 0).toFixed(2);
      if (elSpent) elSpent.textContent = (totalSpent || 0).toFixed(2);
      if (elRemaining) elRemaining.textContent = (remaining || 0).toFixed(2);
  
      // budgets summary
      const overviewContainer = document.getElementById('budgets-overview');
      if (!overviewContainer) return;
      overviewContainer.innerHTML = '';
  
      for (const [key, budget] of Object.entries(this.budgetManager.budgets)) {
        const spent = budget.getTotalSpent();
        const remainingB = budget.getRemaining();
        const percentage = budget.getPercentageSpent();
  
        const item = document.createElement('div');
        item.className = 'budget-summary-item';
        item.innerHTML = `
          <h4>${budget.name} Budget</h4>
          <p>Allocated: ₹${(budget.allocatedAmount || 0).toFixed(2)}</p>
          <p>Spent: ₹${spent.toFixed(2)}</p>
          <p>Remaining: ₹${remainingB.toFixed(2)}</p>
          <div class="progress-container" style="margin-top:10px;">
            <div class="progress-bar">
              <div class="progress-fill" style="width:${Math.min(percentage,100)}%" data-value="${percentage.toFixed(1)}%"></div>
            </div>
            <span class="progress-text">${percentage.toFixed(1)}% spent</span>
          </div>
        `;
        overviewContainer.appendChild(item);
      }
    }
  
    updateBudgetPage(budgetName) {
      const budget = this.budgetManager.budgets[budgetName];
      if (!budget) return;
  
      // top numbers
      const allocatedEl = document.getElementById(`${budgetName}-allocated`);
      const spentEl = document.getElementById(`${budgetName}-spent`);
      const remainingEl = document.getElementById(`${budgetName}-remaining`);
      if (allocatedEl) allocatedEl.textContent = (budget.allocatedAmount || 0).toFixed(2);
      if (spentEl) spentEl.textContent = (budget.getTotalSpent() || 0).toFixed(2);
      if (remainingEl) remainingEl.textContent = (budget.getRemaining() || 0).toFixed(2);
  
      // update progress and alerts
      const progressFill = document.getElementById(`${budgetName}-progress`);
      const percentage = budget.getPercentageSpent();
      const percentageRemaining = budget.getPercentageRemaining();
  
      if (progressFill) {
        progressFill.style.width = `${Math.min(percentage, 100)}%`;
        progressFill.dataset.value = `${percentageRemaining.toFixed(1)}% left`;
        // reset background
        progressFill.style.background = '';
  
        if (percentage >= 90) {
          progressFill.style.background = 'linear-gradient(90deg,#8b0000,#b22222)';
          if (!this.budgetAlertState[budgetName]) {
            this.showToast(`⚠ ${budget.name} budget almost exhausted (${percentage.toFixed(1)}% spent)`);
            this.budgetAlertState[budgetName] = true;
          }
        } else if (percentage >= 75) {
          progressFill.style.background = 'linear-gradient(90deg,#b36b00,#e67e22)';
          if (!this.budgetAlertState[budgetName]) {
            this.showToast(`⚠ ${budget.name} budget getting low (${percentage.toFixed(1)}% spent)`);
            this.budgetAlertState[budgetName] = true;
          }
        } else {
          // below thresholds -> reset alert state
          this.budgetAlertState[budgetName] = false;
        }
      }
  
      // transactions list
      const transactionsContainer = document.getElementById(`${budgetName}-transactions`);
      if (!transactionsContainer) return;
      transactionsContainer.innerHTML = '';
  
      if (!budget.transactions || budget.transactions.length === 0) {
        transactionsContainer.innerHTML = '<div class="empty-state"><p>No transactions yet. Add your first transaction above!</p></div>';
        return;
      }
  
      // newest-first
      const sortedTransactions = [...budget.transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
      sortedTransactions.forEach((transaction, idx) => {
        const transactionItem = document.createElement('div');
        transactionItem.className = 'transaction-item';
        transactionItem.style.setProperty('--i', idx);
  
        const isEditing = (this.editingTransactionId === transaction.id);
        const isDeleting = (this.deletingTransactionId === transaction.id);
  
        if (!isEditing && !isDeleting) {
          transactionItem.innerHTML = `
            <div class="transaction-details">
              <div class="transaction-description">${this._escapeHtml(transaction.description)}</div>
              <div class="transaction-date">${transaction.getFormattedDate()}</div>
            </div>
  
            <div class="transaction-actions">
              <button class="edit-btn" data-id="${transaction.id}" data-budget="${budgetName}" title="Edit">Edit</button>
              <button class="delete-btn" data-id="${transaction.id}" data-budget="${budgetName}" title="Delete">Delete</button>
            </div>
  
            <div class="transaction-amount">-₹${transaction.amount.toFixed(2)}</div>
          `;
        } else if (isDeleting) {
          transactionItem.innerHTML = `
            <div class="transaction-details">
              <div class="transaction-description">${this._escapeHtml(transaction.description)}</div>
              <div class="transaction-date">${transaction.getFormattedDate()}</div>
            </div>
  
            <div class="transaction-actions">
              <input type="text" class="delete-confirm-input" placeholder="Type 'delete' to confirm" />
              <button class="confirm-delete-btn" data-id="${transaction.id}" data-budget="${budgetName}">Confirm</button>
              <button class="cancel-delete-btn" data-id="${transaction.id}" data-budget="${budgetName}">Cancel</button>
            </div>
  
            <div class="transaction-amount">-₹${transaction.amount.toFixed(2)}</div>
          `;
        } else {
          // EDIT MODE: two-column layout
          transactionItem.innerHTML = `
            <form class="transaction-edit-form" data-id="${transaction.id}" data-budget="${budgetName}">
              <input type="text" class="edit-desc" value="${this._escapeHtmlAttr(transaction.description)}" placeholder="Description" required>
              <input type="number" class="edit-amount" value="${transaction.amount}" min="0.01" step="0.01" placeholder="Amount" required>
              <input type="date" class="edit-date transaction-edit-date" value="${transaction.date}" required>
              <div class="transaction-edit-actions">
                <button type="submit" class="save-btn">Save</button>
                <button type="button" class="cancel-btn">Cancel</button>
              </div>
            </form>
          `;
          transactionItem.classList.add('editing');
        }
  
        transactionsContainer.appendChild(transactionItem);
      });
    }
  
    updateSettingsPage() {
      const incomeEl = document.getElementById('income');
      if (incomeEl) incomeEl.value = (this.budgetManager.income || 0);
  
      const f = document.getElementById('food-budget');
      const l = document.getElementById('lifestyle-budget');
      const m = document.getElementById('misc-budget');
  
      if (f) f.value = (this.budgetManager.budgets.food.allocatedAmount || 0);
      if (l) l.value = (this.budgetManager.budgets.lifestyle.allocatedAmount || 0);
      if (m) m.value = (this.budgetManager.budgets.misc.allocatedAmount || 0);
    }
  
    // -------------------- Analytics (Chart.js) --------------------
    updateAnalyticsPage() {
      if (typeof Chart === 'undefined') {
        console.warn('Chart.js not loaded');
        return;
      }
  
      // destroy previous instances
      if (this.categoryChart) { try { this.categoryChart.destroy(); } catch (e) {} }
      if (this.trendChart) { try { this.trendChart.destroy(); } catch (e) {} }
      if (this.budgetChart) { try { this.budgetChart.destroy(); } catch (e) {} }
  
      // Category chart
      const categoryCtx = document.getElementById('categoryChart');
      if (categoryCtx) {
        const cat = this.getCategorySpendingData();
        this.categoryChart = new Chart(categoryCtx, {
          type: 'pie',
          data: {
            labels: cat.labels,
            datasets: [{
              data: cat.values,
              backgroundColor: ['rgba(60,60,60,0.9)', 'rgba(100,100,100,0.85)', 'rgba(180,180,180,0.85)'],
              borderColor: ['#111','#222','#333'],
              borderWidth: 1
            }]
          },
          options: {
            responsive: true,
            plugins: {
              legend: { position: 'bottom' },
              tooltip: {
                callbacks: {
                  label: (ctx) => `${ctx.label}: ₹${ctx.parsed.toFixed(2)}`
                }
              }
            }
          }
        });
      }
  
      // Trend chart
      const trendCtx = document.getElementById('trendChart');
      if (trendCtx) {
        const trend = this.getMonthlyTrendData();
        this.trendChart = new Chart(trendCtx, {
          type: 'line',
          data: {
            labels: trend.labels,
            datasets: [{
              data: trend.values,
              label: 'Monthly Spending',
              borderColor: 'rgba(40,40,40,1)',
              backgroundColor: 'rgba(40,40,40,0.08)',
              fill: true,
              tension: 0.35,
              pointRadius: 4
            }]
          },
          options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { callback: v => `₹${v.toFixed(0)}` } } }
          }
        });
      }
  
      // Budget vs Spent bar chart
      const budgetCtx = document.getElementById('budgetChart');
      if (budgetCtx) {
        const b = this.getBudgetVsSpentData();
        this.budgetChart = new Chart(budgetCtx, {
          type: 'bar',
          data: {
            labels: b.labels,
            datasets: [
              { label: 'Allocated', data: b.allocated, backgroundColor: 'rgba(200,200,200,0.7)', borderColor: '#bdbdbd', borderWidth: 1 },
              { label: 'Spent', data: b.spent, backgroundColor: 'rgba(60,60,60,0.8)', borderColor: '#2a2a2a', borderWidth: 1 }
            ]
          },
          options: {
            responsive: true,
            plugins: { legend: { position: 'bottom' } },
            scales: { y: { beginAtZero: true, ticks: { callback: v => `₹${v.toFixed(0)}` } } }
          }
        });
      }
    }
  
    getCategorySpendingData() {
      const labels = [], values = [];
      for (const [key, b] of Object.entries(this.budgetManager.budgets)) {
        const s = b.getTotalSpent();
        if (s > 0) { labels.push(b.name); values.push(s); }
      }
      return { labels, values };
    }
  
    getMonthlyTrendData() {
      // group transactions by YYYY-MM
      const monthly = {};
      for (const [k, b] of Object.entries(this.budgetManager.budgets)) {
        b.transactions.forEach(tx => {
          const d = new Date(tx.date);
          if (isNaN(d)) return;
          const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
          const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
          monthly[key] = monthly[key] || { label, total: 0 };
          monthly[key].total += tx.amount;
        });
      }
  
      const sorted = Object.keys(monthly).sort();
      return { labels: sorted.map(k => monthly[k].label), values: sorted.map(k => monthly[k].total) };
    }
  
    getBudgetVsSpentData() {
      const labels = [], allocated = [], spent = [];
      for (const [k, b] of Object.entries(this.budgetManager.budgets)) {
        labels.push(b.name);
        allocated.push(b.allocatedAmount || 0);
        spent.push(b.getTotalSpent() || 0);
      }
      return { labels, allocated, spent };
    }
  
    // -------------------- Small Helpers --------------------
    _escapeHtml(str) {
      if (typeof str !== 'string') return str;
      return str.replace(/[&<>"']/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' }[m]));
    }
    _escapeHtmlAttr(str) {
      // keep attribute-friendly value
      if (typeof str !== 'string') return str;
      return str.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
  }
  
  // -------------------- Theme Controller --------------------
  class ThemeController {
    constructor() {
      this.currentTheme = this.getStoredTheme() || 'light';
      this.initializeTheme();
      this.initializeThemeToggle();
    }
  
    getStoredTheme() {
      return localStorage.getItem('theme');
    }
  
    setStoredTheme(theme) {
      localStorage.setItem('theme', theme);
    }
  
    initializeTheme() {
      document.documentElement.setAttribute('data-theme', this.currentTheme);
      this.updateThemeIcon();
    }
  
    initializeThemeToggle() {
      const themeToggle = document.getElementById('theme-toggle');
      if (!themeToggle) return;
      themeToggle.addEventListener('click', () => this.toggleTheme());
    }
  
    toggleTheme() {
      this.currentTheme = this.currentTheme === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', this.currentTheme);
      this.setStoredTheme(this.currentTheme);
      this.updateThemeIcon();
    }
  
    updateThemeIcon() {
      const themeIcon = document.getElementById('theme-icon');
      if (!themeIcon) return;
      themeIcon.src = this.currentTheme === 'light' ? 'moon.svg' : 'sun.svg';
      themeIcon.alt = this.currentTheme === 'light' ? 'Moon icon' : 'Sun icon';
    }
  }
  
  // -------------------- Initialize App --------------------
  document.addEventListener('DOMContentLoaded', () => {
    const themeController = new ThemeController();
    const budgetManager = new BudgetManager();
    const uiController = new UIController(budgetManager);
  
    // expose for debugging
    window._budgetManager = budgetManager;
    window._uiController = uiController;
  });
