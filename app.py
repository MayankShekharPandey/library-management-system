import re
from flask import Flask, render_template, request, jsonify
from app.db import execute_query

app = Flask(__name__, template_folder='app/templates', static_folder='app/static')

# ─── Pages ───────────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')

# ─── API: Books ──────────────────────────────────────────────────────────────

@app.route('/api/books')
def get_books():
    """Get all available books."""
    query = """
        SELECT ISBN, Book_title, Category, Rental_Price, Author, Publisher, Status 
        FROM books 
        WHERE Status = 'Yes'
        ORDER BY Book_title
    """
    books = execute_query(query, fetch=True)
    return jsonify(books)

@app.route('/api/all_books')
def get_all_books():
    """Get all books regardless of status."""
    query = """
        SELECT ISBN, Book_title, Category, Rental_Price, Author, Publisher, Status 
        FROM books 
        ORDER BY Book_title
    """
    books = execute_query(query, fetch=True)
    return jsonify(books)

@app.route('/api/books/add', methods=['POST'])
def add_book():
    """Add a new book to the library."""
    data = request.json
    isbn = data.get('isbn', '').strip()
    title = data.get('title', '').strip()
    category = data.get('category', '').strip()
    author = data.get('author', '').strip()
    publisher = data.get('publisher', '').strip()
    rental_price = data.get('rental_price')
    
    if not isbn or not title or not author:
        return jsonify({'error': 'ISBN, Title, and Author are required'}), 400
    
    # Check if ISBN already exists
    check = execute_query("SELECT ISBN FROM books WHERE ISBN = %s", (isbn,), fetch=True)
    if check:
        return jsonify({'error': 'A book with this ISBN already exists'}), 400
    
    query = """
        INSERT INTO books (ISBN, Book_title, Category, Rental_Price, Status, Author, Publisher)
        VALUES (%s, %s, %s, %s, 'Yes', %s, %s)
    """
    execute_query(query, (isbn, title, category, rental_price, author, publisher))
    return jsonify({'success': True, 'message': 'Book added successfully'})

@app.route('/api/books/delete', methods=['POST'])
def delete_book():
    """Delete a book from the library."""
    isbn = request.json.get('isbn')
    
    # Check if book is currently issued
    check = execute_query("SELECT Status FROM books WHERE ISBN = %s", (isbn,), fetch=True)
    if not check:
        return jsonify({'error': 'Book not found'}), 404
    if check[0]['Status'] == 'No':
        return jsonify({'error': 'Cannot delete a book that is currently issued'}), 400
    
    execute_query("DELETE FROM books WHERE ISBN = %s", (isbn,))
    return jsonify({'success': True, 'message': 'Book deleted successfully'})

@app.route('/api/search')
def search_books():
    """Search books by title, author, or category."""
    term = request.args.get('q', '')
    query = """
        SELECT ISBN, Book_title, Category, Rental_Price, Author, Publisher, Status
        FROM books
        WHERE Book_title LIKE %s OR Author LIKE %s OR Category LIKE %s
        ORDER BY Book_title
    """
    search_term = f"%{term}%"
    books = execute_query(query, (search_term, search_term, search_term), fetch=True)
    return jsonify(books)

# ─── API: Customers ─────────────────────────────────────────────────────────

@app.route('/api/customers')
def get_customers():
    """Get all customers."""
    query = "SELECT Customer_Id, Customer_name, Customer_address, Reg_date FROM customer ORDER BY Customer_name"
    customers = execute_query(query, fetch=True)
    return jsonify(customers)

@app.route('/api/customers/add', methods=['POST'])
def add_customer():
    """Register a new customer."""
    data = request.json
    name = data.get('name', '').strip()
    address = data.get('address', '').strip()
    
    if not name:
        return jsonify({'error': 'Customer name is required'}), 400
    
    # Generate customer ID
    id_query = "SELECT MAX(Customer_Id) as max_id FROM customer"
    result = execute_query(id_query, fetch=True)
    last_id = result[0]['max_id']
    if last_id:
        match = re.search(r'\d+', last_id)
        num = int(match.group()) + 1 if match else 101
        customer_id = f"C{num:03d}"
    else:
        customer_id = "C101"
    
    query = """
        INSERT INTO customer (Customer_Id, Customer_name, Customer_address, Reg_date)
        VALUES (%s, %s, %s, CURDATE())
    """
    execute_query(query, (customer_id, name, address))
    return jsonify({'success': True, 'customer_id': customer_id, 'message': f'Customer {name} registered as {customer_id}'})

@app.route('/api/customers/delete', methods=['POST'])
def delete_customer():
    """Delete a customer from the system."""
    customer_id = request.json.get('customer_id')
    
    # Check if customer exists
    check = execute_query("SELECT Customer_Id FROM customer WHERE Customer_Id = %s", (customer_id,), fetch=True)
    if not check:
        return jsonify({'error': 'Customer not found'}), 404
    
    # Check if customer has any currently issued books
    issued = execute_query(
        """SELECT COUNT(*) as cnt FROM IssueStatus i
           JOIN books b ON i.Isbn_book = b.ISBN
           WHERE i.Issued_cust = %s AND b.Status = 'No'""",
        (customer_id,), fetch=True
    )
    if issued and issued[0]['cnt'] > 0:
        return jsonify({'error': 'Cannot delete a customer who has unreturned books'}), 400
    
    execute_query("DELETE FROM customer WHERE Customer_Id = %s", (customer_id,))
    return jsonify({'success': True, 'message': 'Customer deleted successfully'})

# ─── API: Issue / Return ────────────────────────────────────────────────────

@app.route('/api/issue', methods=['POST'])
def issue_book():
    """Issue a book to a customer."""
    data = request.json
    customer_id = data.get('customer_id')
    isbn = data.get('isbn')
    book_title = data.get('book_title')
    
    if not customer_id or not isbn:
        return jsonify({'error': 'Customer and Book are required'}), 400
    
    # Check if book is available
    check_query = "SELECT Status FROM books WHERE ISBN = %s"
    book = execute_query(check_query, (isbn,), fetch=True)
    
    if not book:
        return jsonify({'error': 'Book not found'}), 404
    if book[0]['Status'] == 'No':
        return jsonify({'error': 'Book is not available — it is currently issued'}), 400
    
    # Generate issue ID
    issue_id_query = "SELECT MAX(Issue_Id) as max_id FROM IssueStatus"
    result = execute_query(issue_id_query, fetch=True)
    last_id = result[0]['max_id']
    if last_id:
        match = re.search(r'\d+', last_id)
        num = int(match.group()) + 1 if match else 101
        issue_id = f"IS{num:03d}"
    else:
        issue_id = "IS101"
    
    # Issue the book
    insert_query = """
        INSERT INTO IssueStatus (Issue_Id, Issued_cust, Issued_book_name, Issue_date, Isbn_book)
        VALUES (%s, %s, %s, CURDATE(), %s)
    """
    execute_query(insert_query, (issue_id, customer_id, book_title, isbn))
    
    # Update book status
    execute_query("UPDATE books SET Status = 'No' WHERE ISBN = %s", (isbn,))
    
    return jsonify({'success': True, 'issue_id': issue_id})

@app.route('/api/return', methods=['POST'])
def return_book():
    """Return a book from a customer."""
    data = request.json
    customer_id = data.get('customer_id')
    isbn = data.get('isbn')
    book_title = data.get('book_title')
    
    if not customer_id or not isbn:
        return jsonify({'error': 'Customer and Book are required'}), 400
    
    # Check if book is actually issued
    check_query = """
        SELECT i.Issue_Id 
        FROM IssueStatus i 
        JOIN books b ON i.Isbn_book = b.ISBN 
        WHERE i.Issued_cust = %s AND i.Isbn_book = %s AND b.Status = 'No'
        ORDER BY i.Issue_Id DESC LIMIT 1
    """
    issue_record = execute_query(check_query, (customer_id, isbn), fetch=True)
    
    if not issue_record:
        return jsonify({'error': 'This book is not currently issued to this customer'}), 400
    
    # Generate return ID
    return_id_query = "SELECT MAX(Return_id) as max_id FROM ReturnStatus"
    result = execute_query(return_id_query, fetch=True)
    last_id = result[0]['max_id']
    if last_id:
        match = re.search(r'\d+', last_id)
        num = int(match.group()) + 1 if match else 101
        return_id = f"RS{num:03d}"
    else:
        return_id = "RS101"
    
    # Record return
    insert_query = """
        INSERT INTO ReturnStatus (Return_id, Return_cust, Return_book_name, Return_date, isbn_book2)
        VALUES (%s, %s, %s, CURDATE(), %s)
    """
    execute_query(insert_query, (return_id, customer_id, book_title, isbn))
    
    # Update book status back to available
    execute_query("UPDATE books SET Status = 'Yes' WHERE ISBN = %s", (isbn,))
    
    return jsonify({'success': True, 'return_id': return_id})

# ─── API: Customer Books ────────────────────────────────────────────────────

@app.route('/api/customer/<customer_id>/books')
def get_customer_books(customer_id):
    """Get books currently borrowed by a customer."""
    query = """
        SELECT i.Issue_Id, i.Issued_book_name, i.Issue_date, b.ISBN
        FROM IssueStatus i
        JOIN books b ON i.Isbn_book = b.ISBN
        WHERE i.Issued_cust = %s 
          AND b.Status = 'No'
          AND i.Issue_Id = (
              SELECT MAX(Issue_Id) 
              FROM IssueStatus 
              WHERE Isbn_book = b.ISBN
          )
    """
    books = execute_query(query, (customer_id,), fetch=True)
    return jsonify(books)

# ─── API: Issue / Return History ─────────────────────────────────────────────

@app.route('/api/history/issues')
def get_issue_history():
    """Get all issue records."""
    query = """
        SELECT i.Issue_Id, i.Issued_cust, c.Customer_name, 
               i.Issued_book_name, i.Issue_date, i.Isbn_book,
               b.Status as Book_Status
        FROM IssueStatus i
        LEFT JOIN customer c ON i.Issued_cust = c.Customer_Id
        LEFT JOIN books b ON i.Isbn_book = b.ISBN
        ORDER BY i.Issue_date DESC, i.Issue_Id DESC
    """
    records = execute_query(query, fetch=True)
    return jsonify(records)

@app.route('/api/history/returns')
def get_return_history():
    """Get all return records."""
    query = """
        SELECT r.Return_id, r.Return_cust, c.Customer_name, 
               r.Return_book_name, r.Return_date, r.isbn_book2
        FROM ReturnStatus r
        LEFT JOIN customer c ON r.Return_cust = c.Customer_Id
        ORDER BY r.Return_date DESC, r.Return_id DESC
    """
    records = execute_query(query, fetch=True)
    return jsonify(records)

# ─── API: Branches & Employees ──────────────────────────────────────────────

@app.route('/api/branches')
def get_branches():
    """Get all library branches."""
    query = """
        SELECT b.Branch_no, b.Manager_id, e.Emp_name as Manager_name,
               b.Branch_address, b.Contact_no,
               (SELECT COUNT(*) FROM employee WHERE Branch_no = b.Branch_no) as Employee_count
        FROM branch b
        LEFT JOIN employee e ON b.Manager_id = e.Emp_id
        ORDER BY b.Branch_no
    """
    branches = execute_query(query, fetch=True)
    return jsonify(branches)

@app.route('/api/employees')
def get_employees():
    """Get all employees."""
    query = """
        SELECT e.Emp_id, e.Emp_name, e.Position, e.Salary, 
               e.Branch_no, b.Branch_address
        FROM employee e
        LEFT JOIN branch b ON e.Branch_no = b.Branch_no
        ORDER BY e.Branch_no, e.Emp_name
    """
    employees = execute_query(query, fetch=True)
    return jsonify(employees)

# ─── API: Statistics ─────────────────────────────────────────────────────────

@app.route('/api/stats')
def get_stats():
    """Get dashboard statistics."""
    stats = {}
    
    stats['total_books'] = execute_query(
        "SELECT COUNT(*) as total FROM books", fetch=True)[0]['total']
    
    stats['available_books'] = execute_query(
        "SELECT COUNT(*) as total FROM books WHERE Status = 'Yes'", fetch=True)[0]['total']
    
    stats['total_customers'] = execute_query(
        "SELECT COUNT(*) as total FROM customer", fetch=True)[0]['total']
    
    stats['books_issued'] = execute_query(
        "SELECT COUNT(*) as total FROM books WHERE Status = 'No'", fetch=True)[0]['total']
    
    stats['total_branches'] = execute_query(
        "SELECT COUNT(*) as total FROM branch", fetch=True)[0]['total']
    
    stats['total_employees'] = execute_query(
        "SELECT COUNT(*) as total FROM employee", fetch=True)[0]['total']
    
    return jsonify(stats)

# ─── Error Handlers ──────────────────────────────────────────────────────────

@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Resource not found'}), 404

@app.errorhandler(500)
def server_error(e):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)