
from datetime import datetime, timedelta, timezone
from pathlib import Path
import hashlib
import hmac
import secrets
import sqlite3
import os

from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from pydantic import BaseModel, EmailStr, Field

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "foodloop.db"

SECRET_KEY = os.getenv("SECRET_KEY", "local-development-only-key")
ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = 60

app = FastAPI(title="FoodLoop AI API", version="1.3")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer()

ROLES = {
    "Food Donor",
    "Restaurant / Hotel",
    "NGO / Community Kitchen",
    "Volunteer",
}


def get_connection():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def create_database():
    with get_connection() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                phone TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL,
                preferred_language TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS donations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                donor_id INTEGER NOT NULL,
                food_name TEXT NOT NULL,
                quantity TEXT NOT NULL,
                preparation_time TEXT NOT NULL,
                storage_details TEXT NOT NULL,
                safe_until TEXT NOT NULL,
                pickup_location TEXT NOT NULL,
                safety_confirmed INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'Available',
                created_at TEXT NOT NULL,
                FOREIGN KEY (donor_id) REFERENCES users(id)
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS donation_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                donation_id INTEGER NOT NULL,
                ngo_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'Pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (donation_id) REFERENCES donations(id),
                FOREIGN KEY (ngo_id) REFERENCES users(id),
                UNIQUE(donation_id, ngo_id)
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS volunteer_pickups (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                donation_id INTEGER NOT NULL UNIQUE,
                volunteer_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'Accepted',
                accepted_at TEXT NOT NULL,
                completed_at TEXT,
                FOREIGN KEY (donation_id) REFERENCES donations(id),
                FOREIGN KEY (volunteer_id) REFERENCES users(id)
            )
        """)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    hashed = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, 200000
    )
    return salt.hex() + ":" + hashed.hex()


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, hash_hex = stored_hash.split(":")
        salt = bytes.fromhex(salt_hex)
        expected_hash = bytes.fromhex(hash_hex)
        actual_hash = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, 200000
        )
        return hmac.compare_digest(actual_hash, expected_hash)
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: int, role: str):
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE_MINUTES
    )
    payload = {
        "sub": str(user_id),
        "role": role,
        "exp": expires
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )
        user_id = int(payload.get("sub"))
    except (JWTError, ValueError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    with get_connection() as connection:
        user = connection.execute(
            "SELECT id, full_name, email, role FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()

    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    return dict(user)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    password: str = Field(min_length=8, max_length=128)
    role: str
    preferred_language: str = "English"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class DonationRequest(BaseModel):
    food_name: str = Field(min_length=2, max_length=100)
    quantity: str = Field(min_length=1, max_length=50)
    preparation_time: str = Field(min_length=1, max_length=100)
    storage_details: str = Field(min_length=2, max_length=500)
    safe_until: str = Field(min_length=1, max_length=100)
    pickup_location: str = Field(min_length=3, max_length=300)
    safety_confirmed: bool


class RequestDecision(BaseModel):
    status: str


@app.on_event("startup")
def startup():
    create_database()


@app.get("/")
def home():
    return {
        "message": "Welcome to FoodLoop AI API",
        "status": "running"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/register", status_code=201)
def register(data: RegisterRequest):
    if data.role not in ROLES:
        raise HTTPException(status_code=400, detail="Invalid user role")

    if not data.full_name.strip():
        raise HTTPException(status_code=400, detail="Name is required")

    if not data.phone.strip():
        raise HTTPException(status_code=400, detail="Phone is required")

    try:
        with get_connection() as connection:
            cursor = connection.execute("""
                INSERT INTO users (
                    full_name, email, phone, password_hash,
                    role, preferred_language, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                data.full_name.strip(),
                data.email.lower(),
                data.phone.strip(),
                hash_password(data.password),
                data.role,
                data.preferred_language,
                datetime.now(timezone.utc).isoformat()
            ))
            user_id = cursor.lastrowid

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists"
        )

    return {
        "message": "Account created successfully",
        "user_id": user_id,
        "role": data.role
    }


@app.post("/login")
def login(data: LoginRequest):
    with get_connection() as connection:
        user = connection.execute(
            "SELECT * FROM users WHERE email = ?",
            (data.email.lower(),)
        ).fetchone()

    if not user or not verify_password(
        data.password, user["password_hash"]
    ):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(user["id"], user["role"])

    return {
        "message": "Login successful",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user["role"],
            "preferred_language": user["preferred_language"]
        }
    }

@app.post("/donations", status_code=201)
def create_donation(
    data: DonationRequest,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] not in {"Food Donor", "Restaurant / Hotel"}:
        raise HTTPException(status_code=403, detail="Only donors can add donations")

    if not data.safety_confirmed:
        raise HTTPException(status_code=400, detail="Please confirm food safety")

    with get_connection() as connection:
        cursor = connection.execute("""
            INSERT INTO donations (
                donor_id, food_name, quantity, preparation_time,
                storage_details, safe_until, pickup_location,
                safety_confirmed, status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            current_user["id"], data.food_name.strip(),
            data.quantity.strip(), data.preparation_time.strip(),
            data.storage_details.strip(), data.safe_until.strip(),
            data.pickup_location.strip(), 1, "Available",
            datetime.now(timezone.utc).isoformat()
        ))

    return {"message": "Donation added", "donation_id": cursor.lastrowid}


@app.get("/donations")
def get_donations(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in {"NGO / Community Kitchen", "Volunteer"}:
        raise HTTPException(status_code=403, detail="Not allowed")

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT donations.*, users.full_name AS donor_name
            FROM donations
            JOIN users ON donations.donor_id = users.id
            WHERE donations.status = 'Available'
            ORDER BY donations.created_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


@app.get("/donations/mine")
def get_my_donations(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in {"Food Donor", "Restaurant / Hotel"}:
        raise HTTPException(status_code=403, detail="Only donors allowed")

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT * FROM donations
            WHERE donor_id = ?
            ORDER BY created_at DESC
        """, (current_user["id"],)).fetchall()

    return [dict(row) for row in rows]


@app.post("/donations/{donation_id}/request", status_code=201)
def request_donation(
    donation_id: int,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] != "NGO / Community Kitchen":
        raise HTTPException(status_code=403, detail="Only NGOs can request food")

    with get_connection() as connection:
        donation = connection.execute(
            "SELECT id FROM donations WHERE id = ? AND status = 'Available'",
            (donation_id,)
        ).fetchone()

        if not donation:
            raise HTTPException(status_code=404, detail="Donation unavailable")

        try:
            cursor = connection.execute("""
                INSERT INTO donation_requests (donation_id, ngo_id, status, created_at)
                VALUES (?, ?, 'Pending', ?)
            """, (
                donation_id, current_user["id"],
                datetime.now(timezone.utc).isoformat()
            ))
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Already requested")

    return {"message": "Request sent", "request_id": cursor.lastrowid}


@app.get("/donation-requests")
def get_donor_requests(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in {"Food Donor", "Restaurant / Hotel"}:
        raise HTTPException(status_code=403, detail="Only donors allowed")

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT donation_requests.id AS request_id,
                   donation_requests.status AS request_status,
                   donations.id AS donation_id,
                   donations.food_name, donations.quantity,
                   users.full_name AS ngo_name, users.email AS ngo_email
            FROM donation_requests
            JOIN donations ON donation_requests.donation_id = donations.id
            JOIN users ON donation_requests.ngo_id = users.id
            WHERE donations.donor_id = ?
            ORDER BY donation_requests.created_at DESC
        """, (current_user["id"],)).fetchall()

    return [dict(row) for row in rows]


@app.patch("/donation-requests/{request_id}")
def decide_donation_request(
    request_id: int,
    decision: RequestDecision,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] not in {"Food Donor", "Restaurant / Hotel"}:
        raise HTTPException(status_code=403, detail="Only donors allowed")

    if decision.status not in {"Accepted", "Rejected"}:
        raise HTTPException(status_code=400, detail="Invalid status")

    with get_connection() as connection:
        request = connection.execute("""
            SELECT donation_requests.*, donations.donor_id,
                   donations.status AS donation_status
            FROM donation_requests
            JOIN donations ON donation_requests.donation_id = donations.id
            WHERE donation_requests.id = ?
        """, (request_id,)).fetchone()

        if not request:
            raise HTTPException(status_code=404, detail="Request not found")

        if request["donor_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Not your request")

        if request["status"] != "Pending":
            raise HTTPException(status_code=400, detail="Already decided")

        if decision.status == "Accepted":
            if request["donation_status"] != "Available":
                raise HTTPException(status_code=400, detail="Donation unavailable")

            connection.execute(
                "UPDATE donations SET status = 'Reserved' WHERE id = ?",
                (request["donation_id"],)
            )
            connection.execute("""
                UPDATE donation_requests SET status = 'Rejected'
                WHERE donation_id = ? AND id != ? AND status = 'Pending'
            """, (request["donation_id"], request_id))

        connection.execute(
            "UPDATE donation_requests SET status = ? WHERE id = ?",
            (decision.status, request_id)
        )

    return {"message": "Request updated", "status": decision.status}


@app.get("/my-donation-requests")
def get_my_donation_requests(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "NGO / Community Kitchen":
        raise HTTPException(status_code=403, detail="Only NGOs allowed")

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT donation_requests.id AS request_id,
                   donation_requests.status AS request_status,
                   donation_requests.created_at,
                   donations.id AS donation_id,
                   donations.food_name, donations.quantity,
                   donations.pickup_location, donations.safe_until,
                   donors.full_name AS donor_name
            FROM donation_requests
            JOIN donations ON donation_requests.donation_id = donations.id
            JOIN users AS donors ON donations.donor_id = donors.id
            WHERE donation_requests.ngo_id = ?
            ORDER BY donation_requests.created_at DESC
        """, (current_user["id"],)).fetchall()

    return [dict(row) for row in rows]


# VOLUNTEER: ACCEPT PICKUP
@app.post("/volunteer-pickups/{donation_id}/accept")
def accept_pickup(
    donation_id: int,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] != "Volunteer":
        raise HTTPException(status_code=403, detail="Volunteers only")

    with get_connection() as connection:
        cursor = connection.execute("""
            UPDATE donations
            SET status = 'Assigned'
            WHERE id = ? AND status = 'Available'
        """, (donation_id,))

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=409,
                detail="Pickup is no longer available"
            )

        connection.execute("""
            INSERT INTO volunteer_pickups
                (donation_id, volunteer_id, status, accepted_at)
            VALUES (?, ?, 'Accepted', ?)
        """, (
            donation_id, current_user["id"],
            datetime.now(timezone.utc).isoformat()
        ))

    return {"message": "Pickup accepted", "status": "Accepted"}


# VOLUNTEER: MY DELIVERIES
@app.get("/volunteer/my-deliveries")
def get_my_deliveries(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "Volunteer":
        raise HTTPException(status_code=403, detail="Volunteers only")

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT volunteer_pickups.id AS pickup_id,
                   donations.id AS donation_id,
                   donations.food_name, donations.quantity,
                   donations.pickup_location, donations.safe_until,
                   volunteer_pickups.status AS pickup_status
            FROM volunteer_pickups
            JOIN donations ON volunteer_pickups.donation_id = donations.id
            WHERE volunteer_pickups.volunteer_id = ?
              AND volunteer_pickups.status = 'Accepted'
            ORDER BY volunteer_pickups.accepted_at DESC
        """, (current_user["id"],)).fetchall()

    return [dict(row) for row in rows]


# VOLUNTEER: COMPLETE PICKUP
@app.patch("/volunteer-pickups/{pickup_id}/complete")
def complete_pickup(
    pickup_id: int,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] != "Volunteer":
        raise HTTPException(status_code=403, detail="Volunteers only")

    with get_connection() as connection:
        pickup = connection.execute("""
            SELECT * FROM volunteer_pickups
            WHERE id = ? AND volunteer_id = ? AND status = 'Accepted'
        """, (pickup_id, current_user["id"])).fetchone()

        if not pickup:
            raise HTTPException(status_code=404, detail="Pickup not found")

        connection.execute("""
            UPDATE volunteer_pickups
            SET status = 'Completed', completed_at = ?
            WHERE id = ?
        """, (datetime.now(timezone.utc).isoformat(), pickup_id))

        connection.execute("""
            UPDATE donations SET status = 'Completed' WHERE id = ?
        """, (pickup["donation_id"],))

    return {"message": "Delivery completed", "status": "Completed"}


# VOLUNTEER: COMPLETED PICKUPS
@app.get("/volunteer/completed-pickups")
def get_completed_pickups(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "Volunteer":
        raise HTTPException(status_code=403, detail="Volunteers only")

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT volunteer_pickups.id AS pickup_id,
                   donations.food_name, donations.quantity,
                   donations.pickup_location,
                   volunteer_pickups.completed_at
            FROM volunteer_pickups
            JOIN donations ON volunteer_pickups.donation_id = donations.id
            WHERE volunteer_pickups.volunteer_id = ?
              AND volunteer_pickups.status = 'Completed'
            ORDER BY volunteer_pickups.completed_at DESC
        """, (current_user["id"],)).fetchall()

    return [dict(row) for row in rows]

# ==========================================
# ADMIN APIs
# ==========================================

def verify_admin(current_user):
    if current_user["role"] != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access only"
        )


# ADMIN: OVERVIEW STATISTICS
@app.get("/admin/stats")
def admin_stats(current_user: dict = Depends(get_current_user)):
    verify_admin(current_user)

    with get_connection() as connection:
        total_users = connection.execute(
            "SELECT COUNT(*) FROM users"
        ).fetchone()[0]

        total_donations = connection.execute(
            "SELECT COUNT(*) FROM donations"
        ).fetchone()[0]

        available = connection.execute(
            "SELECT COUNT(*) FROM donations WHERE status = 'Available'"
        ).fetchone()[0]

        completed = connection.execute(
            "SELECT COUNT(*) FROM donations WHERE status = 'Completed'"
        ).fetchone()[0]

        total_pickups = connection.execute(
            "SELECT COUNT(*) FROM volunteer_pickups"
        ).fetchone()[0]

        completed_pickups = connection.execute(
            "SELECT COUNT(*) FROM volunteer_pickups WHERE status = 'Completed'"
        ).fetchone()[0]

    return {
        "total_users": total_users,
        "total_donations": total_donations,
        "available_donations": available,
        "completed_donations": completed,
        "total_pickups": total_pickups,
        "completed_pickups": completed_pickups
    }


# ADMIN: MANAGE USERS
@app.get("/admin/users")
def admin_users(current_user: dict = Depends(get_current_user)):
    verify_admin(current_user)

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT id, full_name, email, phone, role, created_at
            FROM users
            ORDER BY created_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


# ADMIN: ALL DONATIONS
@app.get("/admin/donations")
def admin_donations(current_user: dict = Depends(get_current_user)):
    verify_admin(current_user)

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT donations.*,
                   users.full_name AS donor_name,
                   users.email AS donor_email
            FROM donations
            JOIN users ON donations.donor_id = users.id
            ORDER BY donations.created_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


# ADMIN: ALL VOLUNTEER DELIVERIES
@app.get("/admin/deliveries")
def admin_deliveries(current_user: dict = Depends(get_current_user)):
    verify_admin(current_user)

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT
                volunteer_pickups.id AS pickup_id,
                donations.id AS donation_id,
                donations.food_name,
                donations.quantity,
                donations.pickup_location,
                donations.safe_until,
                donations.status AS donation_status,
                volunteer_pickups.status AS pickup_status,
                volunteer_pickups.accepted_at,
                volunteer_pickups.completed_at,
                users.full_name AS volunteer_name,
                users.email AS volunteer_email
            FROM volunteer_pickups
            JOIN donations
                ON volunteer_pickups.donation_id = donations.id
            JOIN users
                ON volunteer_pickups.volunteer_id = users.id
            ORDER BY volunteer_pickups.accepted_at DESC
        """).fetchall()

    return [dict(row) for row in rows]
