// --- Core Application Logic ---
const App = {
    page: document.body.dataset.page,
    currentUser: null,
    data: { transactions: [], goals: [], budgets: {}, accounts: [], notifications: [] },
    
    init() {
        this.checkTheme();
        if (this.page === 'login' || this.page === 'signup') {
            this.initAuth();
        } else {
            this.enforceAuth();
            this.loadData();
            this.setupCommon();
            this.routePage();
            this.checkAlerts();
            this.updateNavBadge();
        }
    },

    // --- Authentication & Theme ---
    initAuth() {
        // --- NEW: If user is already logged in, redirect them directly to the dashboard ---
        if (localStorage.getItem('fintrack_active_user')) {
            window.location.href = 'dashboard.html';
            return;
        }

        const loginForm = document.getElementById('loginForm');
        const signupForm = document.getElementById('signupForm');

        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const email = document.getElementById('loginEmail').value;
                const pass = document.getElementById('loginPassword').value;
                const users = JSON.parse(localStorage.getItem('fintrack_users')) || [];
                const user = users.find(u => u.email === email && u.password === pass);
                
                if (user) {
                    localStorage.setItem('fintrack_active_user', email);
                    window.location.href = 'dashboard.html'; // Redirects to Dashboard
                } else {
                    alert('Invalid credentials!');
                }
            });
        }

        if (signupForm) {
            signupForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const name = document.getElementById('signupName').value;
                const email = document.getElementById('signupEmail').value;
                const pass = document.getElementById('signupPassword').value;
                let users = JSON.parse(localStorage.getItem('fintrack_users')) || [];
                
                if (users.find(u => u.email === email)) {
                    return alert('Email already exists!');
                }
                
                // 1. Save new user
                users.push({ name, email, password: pass });
                localStorage.setItem('fintrack_users', JSON.stringify(users));
                
                // 2. Initialize default data for the new user
                const initialData = {
                    transactions: [], goals: [], budgets: {},
                    accounts: [{ id: this.generateId(), name: 'Cash', balance: 0 }],
                    notifications: []
                };
                localStorage.setItem(`data_${email}`, JSON.stringify(initialData));
                
                // --- NEW: Automatically log the user in and redirect to Dashboard ---
                localStorage.setItem('fintrack_active_user', email); 
                window.location.href = 'dashboard.html'; 
            });
        }
    },

    // --- Data Management ---
    loadData() {
        const stored = localStorage.getItem(`data_${this.currentUser}`);
        if (stored) this.data = JSON.parse(stored);
        if(!this.data.accounts) this.data.accounts = [];
        if(!this.data.budgets) this.data.budgets = {};
        if(!this.data.notifications) this.data.notifications = [];
    },

    saveData() {
        localStorage.setItem(`data_${this.currentUser}`, JSON.stringify(this.data));
    },

    // --- Helpers ---
    formatCurrency(amount) {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
    },
    generateId() { return Math.random().toString(36).substr(2, 9); },

    // --- Routing ---
    setupCommon() {
        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());
        const users = JSON.parse(localStorage.getItem('fintrack_users'));
        const user = users.find(u => u.email === this.currentUser);
        const greeting = document.getElementById('greeting');
        if (greeting && user) greeting.innerText = `Hello, ${user.name}`;
    },

    routePage() {
        switch (this.page) {
            case 'dashboard': this.renderDashboard(); break;
            case 'transactions': this.initTransactions(); break;
            case 'goals': this.initGoals(); break;
            case 'budget': this.initBudget(); break;
            case 'reports': this.renderReports(); break;
            case 'accounts': this.initAccounts(); break;
            case 'notifications': this.initNotifications(); break;
            case 'settings': this.initSettings(); break;
        }
    },

    // --- Page Implementations ---
    renderDashboard() {
        let income = 0, expense = 0;
        this.data.transactions.forEach(t => {
            if (t.type === 'income') income += Number(t.amount);
            else expense += Number(t.amount);
        });
        
        document.getElementById('dashBalance').innerText = this.formatCurrency(income - expense);
        document.getElementById('dashIncome').innerText = this.formatCurrency(income);
        document.getElementById('dashExpense').innerText = this.formatCurrency(expense);

        // Recent TX
        const list = document.getElementById('recentTransactions');
        list.innerHTML = '';
        this.data.transactions.slice().reverse().slice(0, 5).forEach(t => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span>${t.category} (${t.date})</span>
                <span style="color: ${t.type === 'income' ? 'var(--success)' : 'var(--danger)'}">
                    ${t.type === 'income' ? '+' : '-'}${this.formatCurrency(t.amount)}
                </span>`;
            list.appendChild(li);
        });

        // Insights
        const insights = document.getElementById('quickInsights');
        if (this.data.transactions.length === 0) {
            insights.innerHTML = '<p class="text-muted">No data for insights yet.</p>';
        } else {
            const expByCategory = {};
            this.data.transactions.filter(t=>t.type==='expense').forEach(t => {
                expByCategory[t.category] = (expByCategory[t.category] || 0) + Number(t.amount);
            });
            let maxCat = Object.keys(expByCategory).reduce((a, b) => expByCategory[a] > expByCategory[b] ? a : b, null);
            if(maxCat) {
                insights.innerHTML = `<p>You spent the most on <strong>${maxCat}</strong> (${this.formatCurrency(expByCategory[maxCat])}).</p>`;
            }
        }
    },

    initTransactions() {
        const form = document.getElementById('txForm');
        const accSelect = document.getElementById('txAccount');
        
        // Populate accounts
        this.data.accounts.forEach(acc => {
            accSelect.innerHTML += `<option value="${acc.name}">${acc.name}</option>`;
        });

        this.renderTxList();

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const tx = {
                id: this.generateId(),
                type: document.getElementById('txType').value,
                amount: document.getElementById('txAmount').value,
                category: document.getElementById('txCategory').value,
                account: document.getElementById('txAccount').value,
                date: document.getElementById('txDate').value
            };
            this.data.transactions.push(tx);
            
            // Update account balance
            const acc = this.data.accounts.find(a => a.name === tx.account);
            if(acc) {
                acc.balance += (tx.type === 'income' ? Number(tx.amount) : -Number(tx.amount));
            }
            
            this.saveData();
            form.reset();
            this.renderTxList();
            this.checkAlerts(); // check budgets
        });
    },

    renderTxList() {
        const tbody = document.getElementById('txList');
        tbody.innerHTML = '';
        this.data.transactions.slice().reverse().forEach(t => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${t.date}</td>
                <td>${t.account}</td>
                <td>${t.category}</td>
                <td style="color: ${t.type === 'income' ? 'var(--success)' : 'var(--danger)'}">
                    ${this.formatCurrency(t.amount)}
                </td>
                <td><button onclick="App.deleteTx('${t.id}')" class="btn btn-danger" style="padding: 5px 10px; font-size: 0.8rem">X</button></td>
            `;
            tbody.appendChild(tr);
        });
    },

    deleteTx(id) {
        this.data.transactions = this.data.transactions.filter(t => t.id !== id);
        this.saveData();
        this.renderTxList();
    },

    initGoals() {
        const form = document.getElementById('goalForm');
        this.renderGoals();
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.data.goals.push({
                id: this.generateId(),
                name: document.getElementById('goalName').value,
                target: Number(document.getElementById('goalTarget').value),
                saved: Number(document.getElementById('goalSaved').value)
            });
            this.saveData();
            form.reset();
            this.renderGoals();
        });
    },

    renderGoals() {
        const list = document.getElementById('goalsList');
        list.innerHTML = '';
        this.data.goals.forEach(g => {
            const percent = Math.min((g.saved / g.target) * 100, 100).toFixed(1);
            list.innerHTML += `
                <div class="card">
                    <h4>${g.name}</h4>
                    <p class="text-muted">${this.formatCurrency(g.saved)} / ${this.formatCurrency(g.target)}</p>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill bg-success" style="width: ${percent}%"></div>
                        </div>
                    </div>
                    <p>${percent}% Completed</p>
                    <button onclick="App.deleteGoal('${g.id}')" class="btn btn-outline" style="margin-top:10px; padding:5px 10px;">Remove</button>
                </div>
            `;
        });
    },

    deleteGoal(id) {
        this.data.goals = this.data.goals.filter(g => g.id !== id);
        this.saveData();
        this.renderGoals();
    },

    initBudget() {
        const form = document.getElementById('budgetForm');
        this.renderBudgets();
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const cat = document.getElementById('budgetCat').value;
            const limit = Number(document.getElementById('budgetLimit').value);
            this.data.budgets[cat] = limit;
            this.saveData();
            form.reset();
            this.renderBudgets();
        });
    },

    renderBudgets() {
        const list = document.getElementById('budgetList');
        list.innerHTML = '';
        
        // Calc spent per category
        const spent = {};
        this.data.transactions.filter(t=>t.type==='expense').forEach(t => {
            spent[t.category] = (spent[t.category] || 0) + Number(t.amount);
        });

        for (let cat in this.data.budgets) {
            const limit = this.data.budgets[cat];
            const used = spent[cat] || 0;
            const percent = Math.min((used / limit) * 100, 100).toFixed(1);
            let color = 'bg-green';
            if(percent > 80) color = 'bg-yellow';
            if(percent >= 100) color = 'bg-red';

            list.innerHTML += `
                <div class="mt-20">
                    <div style="display:flex; justify-content:space-between">
                        <strong>${cat}</strong>
                        <span>${this.formatCurrency(used)} / ${this.formatCurrency(limit)}</span>
                    </div>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill ${color}" style="width: ${percent}%"></div>
                        </div>
                    </div>
                    <button onclick="App.deleteBudget('${cat}')" class="btn btn-outline" style="padding:2px 8px; font-size:0.8rem; margin-top:5px; border-color:var(--danger); color:var(--danger)">Remove</button>
                </div>
            `;
        }
    },

    deleteBudget(cat) {
        delete this.data.budgets[cat];
        this.saveData();
        this.renderBudgets();
    },

    initAccounts() {
        const form = document.getElementById('accountForm');
        this.renderAccounts();
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.data.accounts.push({
                id: this.generateId(),
                name: document.getElementById('accName').value,
                balance: Number(document.getElementById('accBalance').value)
            });
            this.saveData();
            form.reset();
            this.renderAccounts();
        });
    },

    renderAccounts() {
        const list = document.getElementById('accountsList');
        list.innerHTML = '';
        this.data.accounts.forEach(a => {
            list.innerHTML += `
                <div class="card">
                    <h3>${a.name}</h3>
                    <h2 style="margin-top:10px; color:var(--primary)">${this.formatCurrency(a.balance)}</h2>
                </div>
            `;
        });
    },

    renderReports() {
        let inc=0, exp=0;
        const expByCat = {};
        this.data.transactions.forEach(t => {
            if(t.type === 'income') inc += Number(t.amount);
            else {
                exp += Number(t.amount);
                expByCat[t.category] = (expByCat[t.category] || 0) + Number(t.amount);
            }
        });

        // Overview Chart
        const overChart = document.getElementById('overviewChart');
        const maxOver = Math.max(inc, exp, 1);
        overChart.innerHTML = `
            <div class="chart-bar-wrap">
                <div class="chart-bar income" style="height: ${(inc/maxOver)*100}%"><span class="chart-val">${this.formatCurrency(inc)}</span></div>
                <div class="chart-label">Income</div>
            </div>
            <div class="chart-bar-wrap">
                <div class="chart-bar expense" style="height: ${(exp/maxOver)*100}%"><span class="chart-val">${this.formatCurrency(exp)}</span></div>
                <div class="chart-label">Expense</div>
            </div>
        `;

        // Category Chart
        const catChart = document.getElementById('categoryChart');
        const cats = Object.keys(expByCat);
        if(cats.length === 0) return catChart.innerHTML = '<p class="text-muted">No expenses to show.</p>';
        
        const maxCat = Math.max(...Object.values(expByCat));
        catChart.innerHTML = '';
        cats.forEach(c => {
            catChart.innerHTML += `
                <div class="chart-bar-wrap">
                    <div class="chart-bar expense" style="height: ${(expByCat[c]/maxCat)*100}%"><span class="chart-val">₹${expByCat[c]}</span></div>
                    <div class="chart-label">${c}</div>
                </div>
            `;
        });
    },

    // --- Notifications System ---
    checkAlerts() {
        // Calculate spent
        const spent = {};
        this.data.transactions.filter(t=>t.type==='expense').forEach(t => {
            spent[t.category] = (spent[t.category] || 0) + Number(t.amount);
        });

        for (let cat in this.data.budgets) {
            const limit = this.data.budgets[cat];
            const used = spent[cat] || 0;
            const percent = (used / limit) * 100;
            
            let msg = null;
            if (percent >= 100) msg = `Alert: You have exceeded your budget for ${cat}!`;
            else if (percent >= 80) msg = `Warning: You have used ${percent.toFixed(0)}% of your ${cat} budget.`;

            if (msg) {
                // Prevent duplicate notifications for same event
                const exists = this.data.notifications.find(n => n.message === msg && new Date().toDateString() === new Date(n.date).toDateString());
                if(!exists) {
                    this.data.notifications.push({ id: this.generateId(), message: msg, date: new Date().toISOString(), read: false });
                    this.saveData();
                }
            }
        }
    },

    updateNavBadge() {
        const unread = this.data.notifications.filter(n => !n.read).length;
        const badge = document.getElementById('nav-badge');
        if(badge) {
            if(unread > 0) {
                badge.innerText = unread;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }
    },

    initNotifications() {
        const list = document.getElementById('notifList');
        const markBtn = document.getElementById('markReadBtn');
        
        const render = () => {
            list.innerHTML = '';
            const notifs = this.data.notifications.slice().reverse();
            if(notifs.length === 0) list.innerHTML = '<li class="text-muted">No notifications.</li>';
            notifs.forEach(n => {
                list.innerHTML += `<li class="${n.read ? '' : 'unread'}">
                    <span>${n.message}</span>
                    <small class="text-muted">${new Date(n.date).toLocaleDateString()}</small>
                </li>`;
            });
            this.updateNavBadge();
        };

        render();

        markBtn.addEventListener('click', () => {
            this.data.notifications.forEach(n => n.read = true);
            this.saveData();
            render();
        });
    },

    initSettings() {
        // Name update
        const users = JSON.parse(localStorage.getItem('fintrack_users'));
        const userIndex = users.findIndex(u => u.email === this.currentUser);
        const nameInput = document.getElementById('updateName');
        nameInput.value = users[userIndex].name;

        document.getElementById('profileForm').addEventListener('submit', (e) => {
            e.preventDefault();
            users[userIndex].name = nameInput.value;
            localStorage.setItem('fintrack_users', JSON.stringify(users));
            alert('Profile updated!');
        });

        // Dark mode
        const themeToggle = document.getElementById('darkModeToggle');
        themeToggle.checked = document.body.classList.contains('dark-mode');
        themeToggle.addEventListener('change', (e) => {
            if(e.target.checked) {
                document.body.classList.add('dark-mode');
                localStorage.setItem('fintrack_darkmode', 'true');
            } else {
                document.body.classList.remove('dark-mode');
                localStorage.setItem('fintrack_darkmode', 'false');
            }
        });

        // Reset
        document.getElementById('resetDataBtn').addEventListener('click', () => {
            if(confirm('Are you absolutely sure? This cannot be undone.')) {
                const emptyData = { transactions: [], goals: [], budgets: {}, accounts: [{ id: this.generateId(), name: 'Cash', balance: 0 }], notifications: [] };
                localStorage.setItem(`data_${this.currentUser}`, JSON.stringify(emptyData));
                alert('Data reset successfully.');
                window.location.reload();
            }
        });
    },

    // --- Theme Management ---
    checkTheme() {
        if (localStorage.getItem('fintrack_darkmode') === 'true') {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
    },

    // --- Authentication Check ---
    enforceAuth() {
        this.currentUser = localStorage.getItem('fintrack_active_user');
        if (!this.currentUser) {
            window.location.href = 'index.html';
            return false;
        }
        return true;
    },

    // --- Logout ---
    logout() {
        localStorage.removeItem('fintrack_active_user');
        window.location.href = 'index.html';
    }
};

// Initialize App on load
document.addEventListener('DOMContentLoaded', () => App.init());