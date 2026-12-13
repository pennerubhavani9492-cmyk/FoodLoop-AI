from main import get_connection

conn = get_connection()
cursor = conn.cursor()

cursor.execute("PRAGMA table_info(users)")

for column in cursor.fetchall():
    print(column["name"])

conn.close()