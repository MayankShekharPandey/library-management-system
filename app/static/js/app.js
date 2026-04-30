// ═══════════════════════════════════════════════════════════════════════════
// Library Management System — Frontend Logic
// ═══════════════════════════════════════════════════════════════════════════

// ─── Initialization ─────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    loadStats();
    loadBooks();
    loadAllDropdowns();
    startClock();
    setupNavigation();
    setupMobileMenu();
});

// ─── Navigation ─────────────────────────────────────────────────────────────

const TAB_TITLES = {
    'dashboard': 'Dashboard',
    'books': 'Books Catalog',
    'customers': 'Customers',
    'issue-return': 'Issue / Return',
    'history': 'Transaction History',
    'branches': 'Branches & Staff'
};

function setupNavigation() {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const tab = link.dataset.tab;
            switchTab(tab);
        });
    });
}

function switchTab(tabName) {
    // Update nav
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    const activeLink = document.querySelector(`.nav-link[data-tab="${tabName}"]`);
    if (activeLink) activeLink.classList.add('active');

    // Update content
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    const activeTab = document.getElementById(`tab-${tabName}`);
    if (activeTab) activeTab.classList.add('active');

    // Update title
    document.getElementById('pageTitle').textContent = TAB_TITLES[tabName] || tabName;

    // Load tab-specific data
    if (tabName === 'dashboard') { loadStats(); loadIssueHistory(); }
    if (tabName === 'books') loadBooks();
    if (tabName === 'customers') loadCustomersTable();
    if (tabName === 'issue-return') loadAllDropdowns();
    if (tabName === 'history') loadIssueHistory();
    if (tabName === 'branches') { loadBranches(); loadEmployees(); }

    // Close mobile menu
    document.getElementById('sidebar').classList.remove('open');
}

function setupMobileMenu() {
    document.getElementById('menuToggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });
}

function startClock() {
    function update() {
        const now = new Date();
        document.getElementById('liveClock').textContent = now.toLocaleString('en-IN', {
            weekday: 'short', day: 'numeric', month: 'short',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
    }
    update();
    setInterval(update, 1000);
}

// ─── Stats ──────────────────────────────────────────────────────────────────

async function loadStats() {
    try {
        const res = await fetch('/api/stats');
        const stats = await res.json();
        document.getElementById('totalBooks').textContent = stats.total_books;
        document.getElementById('availableBooks').textContent = stats.available_books;
        document.getElementById('booksIssued').textContent = stats.books_issued;
        document.getElementById('totalCustomers').textContent = stats.total_customers;
        document.getElementById('totalBranches').textContent = stats.total_branches;
        document.getElementById('totalEmployees').textContent = stats.total_employees;
    } catch (err) {
        showToast('Failed to load statistics', 'error');
    }
}

// ─── Books ──────────────────────────────────────────────────────────────────

async function loadBooks() {
    try {
        const res = await fetch('/api/all_books');
        const books = await res.json();
        const grid = document.getElementById('booksGrid');

        if (books.length === 0) {
            grid.innerHTML = `<div class="empty-state"><div class="empty-icon">📚</div><p>No books found.</p></div>`;
            return;
        }

        grid.innerHTML = books.map(book => {
            const statusBadge = book.Status === 'Yes'
                ? '<span class="badge badge-available">Available</span>'
                : '<span class="badge badge-issued">Issued</span>';
            const price = book.Rental_Price ? `₹${parseFloat(book.Rental_Price).toFixed(2)}/day` : 'Free';
            return `
                <div class="book-card">
                    <div class="book-card-header">
                        <h3>${escHtml(book.Book_title)}</h3>
                        ${statusBadge}
                    </div>
                    <p class="book-meta"><strong>Author:</strong> ${escHtml(book.Author)}</p>
                    <p class="book-meta"><strong>Category:</strong> ${escHtml(book.Category || '—')}</p>
                    <p class="book-meta"><strong>ISBN:</strong> ${escHtml(book.ISBN)}</p>
                    <p class="book-meta"><strong>Publisher:</strong> ${escHtml(book.Publisher || '—')}</p>
                    <span class="book-price">💰 ${price}</span>
                    <div class="book-card-actions">
                        <button class="btn btn-danger btn-sm" onclick="deleteBook('${escAttr(book.ISBN)}')">🗑 Delete</button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        showToast('Failed to load books', 'error');
    }
}

async function searchBooks() {
    const term = document.getElementById('searchInput').value.trim();
    if (!term) { loadBooks(); return; }

    try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
        const books = await res.json();
        const grid = document.getElementById('booksGrid');

        if (books.length === 0) {
            grid.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div><p>No books match "${escHtml(term)}".</p></div>`;
            return;
        }

        grid.innerHTML = books.map(book => {
            const statusBadge = book.Status === 'Yes'
                ? '<span class="badge badge-available">Available</span>'
                : '<span class="badge badge-issued">Issued</span>';
            const price = book.Rental_Price ? `₹${parseFloat(book.Rental_Price).toFixed(2)}/day` : 'Free';
            return `
                <div class="book-card">
                    <div class="book-card-header">
                        <h3>${escHtml(book.Book_title)}</h3>
                        ${statusBadge}
                    </div>
                    <p class="book-meta"><strong>Author:</strong> ${escHtml(book.Author)}</p>
                    <p class="book-meta"><strong>Category:</strong> ${escHtml(book.Category || '—')}</p>
                    <p class="book-meta"><strong>ISBN:</strong> ${escHtml(book.ISBN)}</p>
                    <p class="book-meta"><strong>Publisher:</strong> ${escHtml(book.Publisher || '—')}</p>
                    <span class="book-price">💰 ${price}</span>
                </div>
            `;
        }).join('');
    } catch (err) {
        showToast('Search failed', 'error');
    }
}

function handleSearchKeyup(e) {
    if (e.key === 'Enter') searchBooks();
}

async function addBook() {
    const isbn = document.getElementById('newBookISBN').value.trim();
    const title = document.getElementById('newBookTitle').value.trim();
    const author = document.getElementById('newBookAuthor').value.trim();
    const category = document.getElementById('newBookCategory').value.trim();
    const publisher = document.getElementById('newBookPublisher').value.trim();
    const price = document.getElementById('newBookPrice').value;

    if (!isbn || !title || !author) {
        showToast('ISBN, Title, and Author are required', 'error');
        return;
    }

    try {
        const res = await fetch('/api/books/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                isbn, title, author, category, publisher,
                rental_price: price ? parseFloat(price) : null
            })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(result.message, 'success');
            closeModal('addBookModal');
            clearForm('addBookModal');
            loadBooks();
            loadStats();
            loadAllDropdowns();
        } else {
            showToast(result.error, 'error');
        }
    } catch (err) {
        showToast('Failed to add book', 'error');
    }
}

async function deleteBook(isbn) {
    if (!confirm('Are you sure you want to delete this book?')) return;

    try {
        const res = await fetch('/api/books/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isbn })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(result.message, 'success');
            loadBooks();
            loadStats();
            loadAllDropdowns();
        } else {
            showToast(result.error, 'error');
        }
    } catch (err) {
        showToast('Failed to delete book', 'error');
    }
}

// ─── Customers ──────────────────────────────────────────────────────────────

async function loadCustomersTable() {
    try {
        const res = await fetch('/api/customers');
        const customers = await res.json();
        const tbody = document.getElementById('customersBody');

        if (customers.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-state"><p>No customers registered.</p></td></tr>`;
            return;
        }

        tbody.innerHTML = customers.map(c => {
            const regDate = c.Reg_date ? new Date(c.Reg_date).toLocaleDateString('en-IN') : '—';
            return `
                <tr>
                    <td><strong>${escHtml(c.Customer_Id)}</strong></td>
                    <td>${escHtml(c.Customer_name)}</td>
                    <td>${escHtml(c.Customer_address || '—')}</td>
                    <td>${regDate}</td>
                    <td>
                        <button class="btn btn-primary btn-sm" onclick="viewCustomerBooks('${escAttr(c.Customer_Id)}')">View Books</button>
                        <button class="btn btn-danger btn-sm" onclick="deleteCustomer('${escAttr(c.Customer_Id)}')">🗑 Delete</button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        showToast('Failed to load customers', 'error');
    }
}

async function deleteCustomer(customerId) {
    if (!confirm('Are you sure you want to delete this customer?')) return;

    try {
        const res = await fetch('/api/customers/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customer_id: customerId })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(result.message, 'success');
            loadCustomersTable();
            loadStats();
            loadAllDropdowns();
        } else {
            showToast(result.error, 'error');
        }
    } catch (err) {
        showToast('Failed to delete customer', 'error');
    }
}

function viewCustomerBooks(customerId) {
    switchTab('issue-return');
    setTimeout(() => {
        document.getElementById('customerBooksSelect').value = customerId;
        showCustomerBooks();
    }, 100);
}

async function addCustomer() {
    const name = document.getElementById('newCustName').value.trim();
    const address = document.getElementById('newCustAddress').value.trim();

    if (!name) {
        showToast('Customer name is required', 'error');
        return;
    }

    try {
        const res = await fetch('/api/customers/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, address })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(result.message, 'success');
            closeModal('addCustomerModal');
            clearForm('addCustomerModal');
            loadCustomersTable();
            loadStats();
            loadAllDropdowns();
        } else {
            showToast(result.error, 'error');
        }
    } catch (err) {
        showToast('Failed to register customer', 'error');
    }
}

// ─── Dropdowns ──────────────────────────────────────────────────────────────

async function loadAllDropdowns() {
    try {
        // Load customers into all customer dropdowns
        const custRes = await fetch('/api/customers');
        const customers = await custRes.json();

        const custDropdowns = ['issueCustomer', 'returnCustomer', 'customerBooksSelect'];
        custDropdowns.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            const current = el.value;
            el.innerHTML = '<option value="">Select Customer...</option>';
            customers.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.Customer_Id;
                opt.textContent = `${c.Customer_name} (${c.Customer_Id})`;
                el.appendChild(opt);
            });
            if (current) el.value = current;
        });

        // Load available books into issue dropdown
        const booksRes = await fetch('/api/books');
        const availableBooks = await booksRes.json();

        const issueBookEl = document.getElementById('issueBook');
        if (issueBookEl) {
            const current = issueBookEl.value;
            issueBookEl.innerHTML = '<option value="">Select Book...</option>';
            availableBooks.forEach(b => {
                const opt = document.createElement('option');
                opt.value = b.ISBN;
                opt.textContent = `${b.Book_title} — ${b.Author}`;
                opt.setAttribute('data-title', b.Book_title);
                issueBookEl.appendChild(opt);
            });
            if (current) issueBookEl.value = current;
        }
    } catch (err) {
        showToast('Failed to load dropdowns', 'error');
    }
}

async function loadCustomerIssuedBooks() {
    const customerId = document.getElementById('returnCustomer').value;
    const returnBookEl = document.getElementById('returnBook');

    if (!customerId) {
        returnBookEl.innerHTML = '<option value="">Select a customer first...</option>';
        return;
    }

    try {
        const res = await fetch(`/api/customer/${customerId}/books`);
        const books = await res.json();

        returnBookEl.innerHTML = '<option value="">Select Book to Return...</option>';
        if (books.length === 0) {
            returnBookEl.innerHTML = '<option value="">No books issued to this customer</option>';
            return;
        }

        books.forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.ISBN;
            opt.textContent = `${b.Issued_book_name} (Issued: ${new Date(b.Issue_date).toLocaleDateString('en-IN')})`;
            opt.setAttribute('data-title', b.Issued_book_name);
            returnBookEl.appendChild(opt);
        });
    } catch (err) {
        showToast('Failed to load issued books', 'error');
    }
}

// ─── Issue / Return ─────────────────────────────────────────────────────────

async function issueBook() {
    const customerId = document.getElementById('issueCustomer').value;
    const bookSelect = document.getElementById('issueBook');
    const isbn = bookSelect.value;
    const bookTitle = bookSelect.options[bookSelect.selectedIndex]?.getAttribute('data-title');

    if (!customerId || !isbn) {
        showToast('Please select both a customer and a book', 'error');
        return;
    }

    try {
        const res = await fetch('/api/issue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customer_id: customerId, isbn, book_title: bookTitle })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(`Book issued successfully! Issue ID: ${result.issue_id}`, 'success');
            loadStats();
            loadAllDropdowns();
            loadBooks();
        } else {
            showToast(result.error, 'error');
        }
    } catch (err) {
        showToast('Failed to issue book', 'error');
    }
}

async function returnBook() {
    const customerId = document.getElementById('returnCustomer').value;
    const bookSelect = document.getElementById('returnBook');
    const isbn = bookSelect.value;
    const bookTitle = bookSelect.options[bookSelect.selectedIndex]?.getAttribute('data-title');

    if (!customerId || !isbn) {
        showToast('Please select both a customer and a book to return', 'error');
        return;
    }

    try {
        const res = await fetch('/api/return', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customer_id: customerId, isbn, book_title: bookTitle })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(`Book returned successfully! Return ID: ${result.return_id}`, 'success');
            loadStats();
            loadAllDropdowns();
            loadCustomerIssuedBooks();
            loadBooks();
            showCustomerBooks();
        } else {
            showToast(result.error, 'error');
        }
    } catch (err) {
        showToast('Failed to return book', 'error');
    }
}

async function showCustomerBooks() {
    const customerId = document.getElementById('customerBooksSelect').value;
    const list = document.getElementById('customerBooksList');

    if (!customerId) { list.innerHTML = ''; return; }

    try {
        const res = await fetch(`/api/customer/${customerId}/books`);
        const books = await res.json();

        if (books.length === 0) {
            list.innerHTML = `<div class="empty-state"><div class="empty-icon">✅</div><p>No books currently borrowed by this customer.</p></div>`;
            return;
        }

        list.innerHTML = books.map(b => `
            <div class="borrowed-item">
                <div class="borrow-info">
                    <h4>📖 ${escHtml(b.Issued_book_name)}</h4>
                    <span>Issue ID: ${escHtml(b.Issue_Id)} · Issued: ${new Date(b.Issue_date).toLocaleDateString('en-IN')} · ISBN: ${escHtml(b.ISBN)}</span>
                </div>
            </div>
        `).join('');
    } catch (err) {
        showToast('Failed to load customer books', 'error');
    }
}

// ─── History ────────────────────────────────────────────────────────────────

async function loadIssueHistory() {
    try {
        const res = await fetch('/api/history/issues');
        const records = await res.json();

        // Recent issues on dashboard (top 5)
        const recentBody = document.getElementById('recentIssuesBody');
        if (recentBody) {
            const top5 = records.slice(0, 5);
            if (top5.length === 0) {
                recentBody.innerHTML = `<tr><td colspan="5" class="empty-state"><p>No issue records yet.</p></td></tr>`;
            } else {
                recentBody.innerHTML = top5.map(r => {
                    const statusBadge = r.Book_Status === 'No'
                        ? '<span class="badge badge-issued">Active</span>'
                        : '<span class="badge badge-returned">Returned</span>';
                    return `
                        <tr>
                            <td><strong>${escHtml(r.Issue_Id)}</strong></td>
                            <td>${escHtml(r.Customer_name || r.Issued_cust)}</td>
                            <td>${escHtml(r.Issued_book_name)}</td>
                            <td>${new Date(r.Issue_date).toLocaleDateString('en-IN')}</td>
                            <td>${statusBadge}</td>
                        </tr>
                    `;
                }).join('');
            }
        }

        // Full issue history
        const histBody = document.getElementById('issueHistoryBody');
        if (histBody) {
            if (records.length === 0) {
                histBody.innerHTML = `<tr><td colspan="6" class="empty-state"><p>No issue records.</p></td></tr>`;
            } else {
                histBody.innerHTML = records.map(r => {
                    const statusBadge = r.Book_Status === 'No'
                        ? '<span class="badge badge-issued">Active</span>'
                        : '<span class="badge badge-returned">Returned</span>';
                    return `
                        <tr>
                            <td><strong>${escHtml(r.Issue_Id)}</strong></td>
                            <td>${escHtml(r.Customer_name || r.Issued_cust)}</td>
                            <td>${escHtml(r.Issued_book_name)}</td>
                            <td>${escHtml(r.Isbn_book)}</td>
                            <td>${new Date(r.Issue_date).toLocaleDateString('en-IN')}</td>
                            <td>${statusBadge}</td>
                        </tr>
                    `;
                }).join('');
            }
        }
    } catch (err) {
        showToast('Failed to load issue history', 'error');
    }
}

async function loadReturnHistory() {
    try {
        const res = await fetch('/api/history/returns');
        const records = await res.json();
        const tbody = document.getElementById('returnHistoryBody');

        if (records.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-state"><p>No return records.</p></td></tr>`;
            return;
        }

        tbody.innerHTML = records.map(r => `
            <tr>
                <td><strong>${escHtml(r.Return_id)}</strong></td>
                <td>${escHtml(r.Customer_name || r.Return_cust)}</td>
                <td>${escHtml(r.Return_book_name)}</td>
                <td>${escHtml(r.isbn_book2)}</td>
                <td>${new Date(r.Return_date).toLocaleDateString('en-IN')}</td>
            </tr>
        `).join('');
    } catch (err) {
        showToast('Failed to load return history', 'error');
    }
}

function showHistory(type) {
    const issueBtn = document.getElementById('issueHistoryBtn');
    const returnBtn = document.getElementById('returnHistoryBtn');
    const issueSection = document.getElementById('issueHistorySection');
    const returnSection = document.getElementById('returnHistorySection');

    if (type === 'issues') {
        issueBtn.classList.add('active', 'btn-primary');
        issueBtn.classList.remove('btn-outline');
        returnBtn.classList.remove('active', 'btn-primary');
        returnBtn.classList.add('btn-outline');
        issueSection.classList.remove('hidden');
        returnSection.classList.add('hidden');
        loadIssueHistory();
    } else {
        returnBtn.classList.add('active', 'btn-primary');
        returnBtn.classList.remove('btn-outline');
        issueBtn.classList.remove('active', 'btn-primary');
        issueBtn.classList.add('btn-outline');
        returnSection.classList.remove('hidden');
        issueSection.classList.add('hidden');
        loadReturnHistory();
    }
}

// ─── Branches & Employees ───────────────────────────────────────────────────

async function loadBranches() {
    try {
        const res = await fetch('/api/branches');
        const branches = await res.json();
        const grid = document.getElementById('branchesGrid');

        grid.innerHTML = branches.map(b => `
            <div class="branch-card">
                <h3>🏢 Branch ${escHtml(b.Branch_no)}</h3>
                <p class="branch-info"><strong>Address:</strong> ${escHtml(b.Branch_address || '—')}</p>
                <p class="branch-info"><strong>Manager:</strong> ${escHtml(b.Manager_name || b.Manager_id || '—')}</p>
                <p class="branch-info"><strong>Contact:</strong> ${escHtml(b.Contact_no || '—')}</p>
                <p class="branch-info"><strong>Employees:</strong> ${b.Employee_count}</p>
            </div>
        `).join('');
    } catch (err) {
        showToast('Failed to load branches', 'error');
    }
}

async function loadEmployees() {
    try {
        const res = await fetch('/api/employees');
        const employees = await res.json();
        const tbody = document.getElementById('employeesBody');

        tbody.innerHTML = employees.map(e => `
            <tr>
                <td><strong>${escHtml(e.Emp_id)}</strong></td>
                <td>${escHtml(e.Emp_name)}</td>
                <td>${escHtml(e.Position)}</td>
                <td>₹${parseFloat(e.Salary).toLocaleString('en-IN')}</td>
                <td>${escHtml(e.Branch_no)} — ${escHtml(e.Branch_address || '')}</td>
            </tr>
        `).join('');
    } catch (err) {
        showToast('Failed to load employees', 'error');
    }
}

// ─── Modals ─────────────────────────────────────────────────────────────────

function openModal(id) {
    document.getElementById(id).classList.add('show');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('show');
}

function clearForm(modalId) {
    const modal = document.getElementById(modalId);
    modal.querySelectorAll('input').forEach(input => { input.value = ''; });
    modal.querySelectorAll('select').forEach(select => { select.selectedIndex = 0; });
}

// ─── Toast Notifications ────────────────────────────────────────────────────

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// ─── Utilities ──────────────────────────────────────────────────────────────

function escHtml(str) {
    if (str === null || str === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
}

function escAttr(str) {
    return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
}