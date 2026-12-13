
import getpass
import sqlite3
from datetime import datetime, timezone

from main import get_connection, hash_password

name = "Bhavani Penneru"
email = "bhavanipenneru9492@gmail.com"
password = getpass.getpass("Create your admin password: ")

if len(password) < 8:
    print("Password must contain at least 8 characters.")
else:
    with get_connection() as connection:
        existing = connection.execute(
            "SELECT id FROM users WHERE email = ?", (email,)
        ).fetchone()

        if existing:
            print("This email already has an account.")
        else:
            connection.execute("""
                INSERT INTO users (
                    full_name, email, phone, password_hash,
                    role, preferred_language, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                name, email, "0000000000",
                hash_password(password), "Admin", "English",
                datetime.now(timezone.utc).isoformat()
            ))
            print("Admin account created successfully!")
