import getpass
from main import get_connection, hash_password

email = "bhavanipenneru9492@gmail.com"

password = getpass.getpass("Enter a new admin password: ")

if len(password) < 8:
    print("Password must contain at least 8 characters.")
    raise SystemExit

conn = get_connection()
cursor = conn.cursor()

cursor.execute(
    "SELECT id FROM users WHERE LOWER(email) = LOWER(?)",
    (email,)
)

user = cursor.fetchone()

if user:
    cursor.execute(
        """
        UPDATE users
        SET password_hash = ?, role = 'Admin'
        WHERE LOWER(email) = LOWER(?)
        """,
        (hash_password(password), email)
    )
    conn.commit()
    print("Admin password reset successfully!")
else:
    print("Admin account not found.")

conn.close()