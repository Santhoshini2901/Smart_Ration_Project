"""
Secure first-administrator bootstrap CLI.
Never hardcodes a production password; prompts interactively or reads BOOTSTRAP_ADMIN_* env vars.

Usage:
    python -m app.bootstrap_admin
"""
import getpass
import os
import sys

from app.core.security import hash_password, utc_now
from app.database import Base, SessionLocal, engine
from app.db_migrations import ensure_additive_schema
from app.models import AdminUser


def main() -> int:
    Base.metadata.create_all(bind=engine)
    ensure_additive_schema(engine)

    username = os.environ.get("BOOTSTRAP_ADMIN_USERNAME", "").strip().lower()
    email = os.environ.get("BOOTSTRAP_ADMIN_EMAIL", "").strip().lower()
    full_name = os.environ.get("BOOTSTRAP_ADMIN_NAME", "").strip()
    password = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD", "")

    if not username:
        username = input("Admin username: ").strip().lower()
    if not email:
        email = input("Admin email: ").strip().lower()
    if not full_name:
        full_name = input("Admin full name: ").strip()
    if not password:
        password = getpass.getpass("Admin password (min 8 chars): ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("[-] Passwords do not match.")
            return 1

    if len(password) < 8:
        print("[-] Password must be at least 8 characters.")
        return 1

    db = SessionLocal()
    try:
        if db.query(AdminUser).filter(AdminUser.username == username).first():
            print(f"[!] Username '{username}' already exists. No changes made.")
            return 0
        if db.query(AdminUser).filter(AdminUser.email == email).first():
            print(f"[!] Email '{email}' already exists. No changes made.")
            return 0

        admin = AdminUser(
            username=username,
            email=email,
            full_name=full_name or "System Administrator",
            role="admin",
            shop_id=None,
            password_hash=hash_password(password),
            is_active=True,
            created_at=utc_now(),
        )
        db.add(admin)
        db.commit()
        print(f"[+] Created administrator account '{username}' successfully.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
