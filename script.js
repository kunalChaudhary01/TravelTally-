// --- Global Constants (from index.html) ---
// Note: These constants (PlaneIcon, MAX_BUDGET, etc.) are assumed to be defined 
// in a script tag within index.html before this script runs.

const STORAGE_KEY = 'trip-planner-trips';
const root = document.getElementById('app-root');
const newTripDialog = document.getElementById('new-trip-dialog');
const newTripForm = document.getElementById('new-trip-form');

// --- Application State ---
let activeTrip = null;
let previousTrips = [];
let isHistoryOpen = false;

// --- Utility Functions ---

const formatDate = (date) => new Date(date).toLocaleDateString();
const formatCurrency = (amount) => `₹${parseFloat(amount).toFixed(2)}`;
const getTotalSpent = (trip) => trip ? trip.expenses.reduce((sum, expense) => sum + expense.amount, 0) : 0;

// --- Storage Functions ---

const getTrips = () => {
    try {
        const tripsJson = localStorage.getItem(STORAGE_KEY);
        const trips = tripsJson ? JSON.parse(tripsJson) : [];
        // Rehydrate dates
        return trips.map(trip => ({
            ...trip,
            startDate: trip.startDate ? new Date(trip.startDate) : undefined,
            endDate: trip.endDate ? new Date(trip.endDate) : undefined,
            expenses: trip.expenses.map(expense => ({
                ...expense,
                date: new Date(expense.date)
            }))
        }));
    } catch (e) { 
        console.error("Error loading trips:", e);
        return []; 
    }
};

const saveTrips = (trips) => {
    try { 
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trips)); 
    } catch (e) { 
        console.error("Error saving trips:", e); 
    }
};

const getActiveTrip = () => getTrips().find(trip => trip.isActive) || null;

const getPreviousTrips = () => getTrips()
        .filter(trip => !trip.isActive)
        .sort((a, b) => (b.endDate || b.startDate).getTime() - (a.endDate || a.startDate).getTime());


// --- UX/UI Functions ---

const showToast = ({ title, description, variant }) => {
    const container = document.getElementById('toast-container');
    const toastElement = document.createElement('div');
    toastElement.className = `toast ${variant ? 'toast-' + variant : ''}`;
    toastElement.innerHTML = `<div class="toast-title">${title}</div><p>${description}</p>`;
    container.appendChild(toastElement);
    setTimeout(() => toastElement.classList.add('show'), 10);
    setTimeout(() => {
        toastElement.classList.remove('show');
        setTimeout(() => toastElement.remove(), 300);
    }, 5000);
};

const openNewTripDialog = () => { 
    newTripDialog.classList.add('open'); 
    document.getElementById('trip-name').focus(); 
};

const closeNewTripDialog = () => { 
    newTripDialog.classList.remove('open'); 
    newTripForm.reset(); 
};

const toggleHistory = () => {
    isHistoryOpen = !isHistoryOpen;
    const content = document.getElementById('previous-trips-content');
    const buttonText = document.getElementById('history-toggle-text');
    const buttonIcon = document.getElementById('history-toggle-icon');

    if (content) {
        content.classList.toggle('open', isHistoryOpen);
    }
    if (buttonText) {
        buttonText.textContent = isHistoryOpen ? 'Hide Trip History' : 'Show Trip History';
    }
    if (buttonIcon) {
        buttonIcon.style.transform = isHistoryOpen ? 'rotate(180deg)' : 'rotate(0deg)';
        buttonIcon.style.transition = 'transform 0.3s';
    }
};

// --- Core Logic (CRUD) ---

const loadData = () => {
    activeTrip = getActiveTrip();
    previousTrips = getPreviousTrips();
    render();
    
    // Ensure history toggle state is preserved after re-render
    const content = document.getElementById('previous-trips-content');
    if (content) {
        content.classList.toggle('open', isHistoryOpen);
    }
};

const createNewTrip = (name, budget) => {
    if (budget > MAX_BUDGET) {
        showToast({
            title: "🚫 Invalid Budget",
            description: `Budget cannot exceed ${formatCurrency(MAX_BUDGET)}.`,
            variant: "destructive",
        });
        return;
    }
    
    const trips = getTrips();
    const updatedTrips = trips.map(trip => ({ 
        ...trip, 
        isActive: false, 
        endDate: trip.isActive ? new Date() : trip.endDate 
    }));

    const newTrip = { 
        id: Date.now().toString(), 
        name, 
        budget, 
        expenses: [], 
        startDate: new Date(), 
        isActive: true, 
    };
    
    saveTrips([...updatedTrips, newTrip]);
    loadData();
    closeNewTripDialog();
    showToast({ 
        title: "Trip Created! 🎉", 
        description: `Your trip "${name}" has been created with a budget of ${formatCurrency(budget)}`, 
    });
};

const addExpense = (e) => {
    e.preventDefault();
    if (!activeTrip) return;

    const name = document.getElementById('expense-name').value.trim();
    const amount = parseFloat(document.getElementById('expense-amount').value);
    const category = document.getElementById('expense-category').value;
    
    if (!name || isNaN(amount) || amount <= 0) return;

    const newExpense = { 
        id: Date.now().toString(), 
        name, 
        amount, 
        category, 
        date: new Date(), 
    };
    
    const updatedExpenses = [...activeTrip.expenses, newExpense];
    const totalSpent = updatedExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    const remaining = activeTrip.budget - totalSpent;
    const percentage = (totalSpent / activeTrip.budget) * 100;

    const trips = getTrips();
    const updatedTrips = trips.map(trip => 
        trip.id === activeTrip.id ? { ...trip, expenses: updatedExpenses } : trip 
    );

    saveTrips(updatedTrips);
    document.getElementById('add-expense-form').reset();
    loadData();

    // Alert logic
    if (remaining <= 0) {
        showToast({ title: "⚠️ Budget Exceeded!", description: `You've exceeded your budget by ${formatCurrency(Math.abs(remaining))}`, variant: "destructive", });
    } else if (percentage >= 90) {
        showToast({ title: "⚠️ Almost Out of Budget!", description: `Only ${formatCurrency(remaining)} remaining (${(100 - percentage).toFixed(0)}% left)`, variant: "destructive", });
    } else if (percentage >= 70) {
        showToast({ title: "⚠️ Budget Warning", description: `${formatCurrency(remaining)} remaining (${(100 - percentage).toFixed(0)}% left)`, });
    } else {
        showToast({ title: "Expense Added ✓", description: `${formatCurrency(remaining)} remaining from your budget`, });
    }
};

const deleteExpense = (expenseId) => {
    if (!activeTrip) return;
    const updatedExpenses = activeTrip.expenses.filter(exp => exp.id !== expenseId);
    const trips = getTrips();
    const updatedTrips = trips.map(trip => 
        trip.id === activeTrip.id ? { ...trip, expenses: updatedExpenses } : trip 
    );

    saveTrips(updatedTrips);
    loadData();
    showToast({ title: "Expense Deleted", description: "The expense has been removed from your trip.", });
};

const deletePreviousTrip = (tripId) => {
    const trips = getTrips();
    const updatedTrips = trips.filter(trip => trip.id !== tripId);
    saveTrips(updatedTrips);
    loadData();
    showToast({ title: "Trip Deleted", description: "The trip has been removed from your history.", });
};

const completeTrip = () => {
    if (!activeTrip) return;
    const trips = getTrips();
    const updatedTrips = trips.map(trip => 
        trip.id === activeTrip.id ? { ...trip, isActive: false, endDate: new Date() } : trip 
    );

    const completedTripName = activeTrip.name;
    saveTrips(updatedTrips);
    loadData();
    showToast({ title: "Trip Completed! 🎊", description: `Your trip "${completedTripName}" has been moved to history.`, });
};

// --- Rendering Functions ---

const renderBudgetProgress = (budget, spent) => {
    const remaining = budget - spent;
    const percentage = (spent / budget) * 100;
    let barClass = '';
    
    if (remaining <= 0 || percentage >= 90) { barClass = 'alert-bar'; } 
    else if (percentage >= 70) { barClass = 'warning-bar'; }

    const progressWidth = Math.min(100, percentage);

    return `
        <div class="budget-progress">
            <div class="budget-info">
                <span>Spent: <strong class="budget-spent">${formatCurrency(spent)}</strong></span>
                <span>Remaining: <strong class="budget-remaining">${formatCurrency(remaining)}</strong></span>
                <span>Budget: <strong>${formatCurrency(budget)}</strong></span>
            </div>
            <div class="progress-bar-container">
                <div class="progress-bar ${barClass}" style="width: ${progressWidth}%;"></div>
            </div>
        </div>
    `;
};

const renderAddExpenseForm = () => {
    return `
        <div class="card">
            <div class="card-header"><h3 class="card-title">➕ Add New Expense</h3></div>
            <form id="add-expense-form">
                <div class="form-group">
                    <label for="expense-name">Expense Name</label>
                    <input type="text" id="expense-name" required placeholder="Dinner, Taxi fare, Museum ticket">
                </div>
                <div class="form-group">
                    <label for="expense-amount">Amount (₹)</label>
                    <input type="number" id="expense-amount" step="0.01" min="0.01" required placeholder="1500.00">
                </div>
                <div class="form-group">
                    <label for="expense-category">Category</label>
                    <select id="expense-category" required>
                        <option value="Food">Food</option>
                        <option value="Transport">Transport</option>
                        <option value="Accommodation">Accommodation</option>
                        <option value="Activities">Activities</option>
                        <option value="Other">Other</option>
                    </select>
                </div>
                <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 0.5rem;">Add Expense</button>
            </form>
        </div>
    `;
};

const renderExpenseList = (expenses) => {
    const sortedExpenses = [...expenses].sort((a, b) => b.date.getTime() - a.date.getTime());

    if (sortedExpenses.length === 0) {
        return `
            <div class="card">
                <div class="card-header"><h3 class="card-title">💸 Expenses</h3></div>
                <p style="text-align: center; color: var(--muted-foreground); padding: 1rem 0;">No expenses added yet. Start tracking!</p>
            </div>
        `;
    }

    const listItems = sortedExpenses.map(expense => `
        <li class="list-item hover-lift">
            <div class="details">
                <div class="name">${expense.name}</div>
                <div class="meta">${expense.category} - ${formatDate(expense.date)}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 1rem;">
                <span style="font-weight: bold; color: var(--foreground);">${formatCurrency(expense.amount)}</span>
                <button class="btn btn-delete-icon" onclick="deleteExpense('${expense.id}')" title="Delete Expense">${TrashIcon}</button>
            </div>
        </li>
    `).join('');

    return `
        <div class="card">
            <div class="card-header"><h3 class="card-title">💸 Expenses (${sortedExpenses.length})</h3></div>
            <ul class="expense-list" style="list-style: none; padding: 0; margin: 0;">${listItems}</ul>
        </div>
    `;
};

const renderPreviousTrips = (trips) => {
    if (trips.length === 0) {
        return '';
    }

    const listItems = trips.map(trip => {
        const spent = getTotalSpent(trip);
        const isOverBudget = spent > trip.budget;
        const statusColor = isOverBudget ? 'var(--destructive)' : 'var(--success)';
        const statusText = isOverBudget ? 'Over Budget' : 'On Budget';
        const dates = `${formatDate(trip.startDate)} - ${trip.endDate ? formatDate(trip.endDate) : 'Present'}`;

        return `
            <li class="list-item hover-lift" style="padding-left: 0.5rem; padding-right: 0.5rem;">
                <div class="details">
                    <div class="name">${trip.name} <span style="font-size: 0.8em; color: ${statusColor}; font-weight: 500;">(${statusText})</span></div>
                    <div class="meta">
                        ${dates} | Spent: ${formatCurrency(spent)} / ${formatCurrency(trip.budget)}
                    </div>
                </div>
                <button class="btn btn-delete-icon" onclick="deletePreviousTrip('${trip.id}')" title="Delete Trip">${TrashIcon}</button>
            </li>
        `;
    }).join('');

    return `
        <div class="card no-border">
            <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                <h3 class="card-title">📚 Trip History (${trips.length})</h3>
                <button id="history-toggle-btn" class="btn btn-outline" onclick="toggleHistory()">
                    <span id="history-toggle-text">${isHistoryOpen ? 'Hide Trip History' : 'Show Trip History'}</span>
                    <span id="history-toggle-icon" style="display: inline-flex; transform: rotate(${isHistoryOpen ? '180deg' : '0deg'}); transition: transform 0.3s;">${ChevronDownIcon}</span>
                </button>
            </div>
            <div id="previous-trips-content" class="collapsible-content">
                <ul class="previous-trips-list" style="list-style: none; padding: 0; margin: 0;">${listItems}</ul>
            </div>
        </div>
    `;
};

// --- Main Render Function ---

const render = () => {
    const headerHtml = `
        <header>
            <div class="container">
                <div class="header-content">
                    <div class="logo">
                        <div class="logo-icon">${PlaneIcon}</div>
                        <h1>Trip Planner</h1>
                    </div>
                    ${activeTrip ? `
                        <button class="btn btn-outline btn-complete" onclick="completeTrip()">
                            ${CheckCircleIcon} Complete Trip
                        </button>
                    ` : ''}
                </div>
            </div>
        </header>
    `;

    let mainContentHtml;

    if (!activeTrip) {
        mainContentHtml = `
            <main class="container">
                <div class="new-trip-prompt">
                    <div class="card" style="padding-bottom: 2rem;">
                        <div class="prompt-icon">${PlaneIcon}</div>
                        <h2 style="font-size: 2rem; font-weight: bold; margin-top: 0.5rem; margin-bottom: 0.5rem;">Ready for Your Next Adventure?</h2>
                        <p style="color: var(--muted-foreground); margin-bottom: 2rem; font-size: 1.1rem;">
                            Start planning your trip and track your expenses in real-time with smart budget alerts.
                        </p>
                        <button class="btn btn-primary" onclick="openNewTripDialog()">Start New Trip</button>
                    </div>
                    ${renderPreviousTrips(previousTrips)}
                </div>
            </main>
        `;
    } else {
        const totalSpent = getTotalSpent(activeTrip);
        
        mainContentHtml = `
            <main class="container" style="padding-top: 2rem; padding-bottom: 2rem;">
                <div class="space-y-6">
                    <div class="card">
                        <div class="card-header">
                            <h2 class="card-title" style="font-size: 1.75rem;">🌍 ${activeTrip.name}</h2>
                        </div>
                        <div>
                            ${renderBudgetProgress(activeTrip.budget, totalSpent)}
                        </div>
                    </div>

                    <div class="main-active-layout grid-layout">
                        <div class="space-y-6">
                            ${renderAddExpenseForm()}
                            ${renderExpenseList(activeTrip.expenses)}
                        </div>
                        <div>
                            ${renderPreviousTrips(previousTrips)}
                        </div>
                    </div>
                </div>
            </main>
        `;
    }

    root.innerHTML = headerHtml + mainContentHtml;

    // Re-attach event listeners
    document.getElementById('add-expense-form')?.addEventListener('submit', addExpense);
};

// --- Initialization ---

newTripForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('trip-name').value.trim();
    const budgetInput = document.getElementById('trip-budget');
    const budget = parseFloat(budgetInput.value);
    
    // Client-side validation for max budget (already set in HTML, but good to double-check)
    if (name && !isNaN(budget) && budget > 0) {
        if (budget <= MAX_BUDGET) {
            createNewTrip(name, budget);
        } else {
             showToast({
                title: "🚫 Budget Too High",
                description: `Please enter a budget less than ${formatCurrency(MAX_BUDGET)}.`,
                variant: "destructive",
            });
        }
    }
});

document.addEventListener('DOMContentLoaded', loadData);