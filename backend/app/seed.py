"""
Opt-in, idempotent, clearly labeled SYNTHETIC demo data seeder.
Safe to run repeatedly — never deletes or overwrites existing records.

Usage (PowerShell):
    $env:PYTHONPATH="."; $env:PYTHONIOENCODING="utf-8"; python -m app.seed
"""
import sys

if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from datetime import date, timedelta

from app.core.security import hash_password, utc_now
from app.database import Base, SessionLocal, engine
from app.db_migrations import ensure_additive_schema
from app.models import AdminUser, Beneficiary, RationItem, Shop, Slot, StockMovement


def seed_demo_data() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_additive_schema(engine)
    db = SessionLocal()

    try:
        # 1. Shops (Demo synthetic distribution centres)
        shop_1 = db.query(Shop).filter(Shop.code == "FPS-CHE-042").first()
        if not shop_1:
            shop_1 = Shop(
                name="Fair Price Shop #042 - Anna Nagar (Demo)",
                code="FPS-CHE-042",
                address="12, 3rd Avenue, Anna Nagar West, Chennai 600040",
                phone=None,
                opening_hours="09:00 AM - 05:00 PM (Mon-Sat)",
                is_active=True,
            )
            db.add(shop_1)
            db.commit()
            db.refresh(shop_1)
            print("[+] Seeded Demo Shop: FPS-CHE-042")

        shop_2 = db.query(Shop).filter(Shop.code == "FPS-CHE-099").first()
        if not shop_2:
            shop_2 = Shop(
                name="Fair Price Shop #099 - Adyar (Demo)",
                code="FPS-CHE-099",
                address="45, LB Road, Adyar, Chennai 600020",
                phone=None,
                opening_hours="09:00 AM - 05:00 PM (Mon-Sat)",
                is_active=True,
            )
            db.add(shop_2)
            db.commit()
            db.refresh(shop_2)
            print("[+] Seeded Demo Shop: FPS-CHE-099")

        # 2. Demo Admin & Staff accounts (LOCAL DEMO ONLY — use bootstrap_admin for production!)
        demo_users = [
            ("admin", "admin@demo.local", "System Admin (Demo)", "admin", None, "Admin@123"),
            ("staff1", "staff1@demo.local", "Shop #042 Staff (Demo)", "staff", shop_1.id, "Staff@123"),
            ("manager1", "manager1@demo.local", "Shop #042 Manager (Demo)", "manager", shop_1.id, "Manager@123"),
            ("auditor1", "auditor1@demo.local", "Read-Only Auditor (Demo)", "auditor", None, "Auditor@123"),
        ]
        for uname, email, fname, role, sid, pwd in demo_users:
            if not db.query(AdminUser).filter(AdminUser.username == uname).first():
                db.add(
                    AdminUser(
                        username=uname,
                        email=email,
                        full_name=fname,
                        role=role,
                        shop_id=sid,
                        password_hash=hash_password(pwd),
                        is_active=True,
                        created_at=utc_now(),
                    )
                )
                print(f"[+] Seeded Demo User: '{uname}' (role={role})")

        # 3. Ration Items (SYNTHETIC DEMO STOCK — NOT official government data)
        items_data = [
            ("Rice (அரிசி)", "kg", 500.0, 50.0, 25.0, "Synthetic demo stock: Ponni Raw & Boiled Rice"),
            ("Sugar (சர்க்கரை)", "kg", 100.0, 20.0, 5.0, "Synthetic demo stock: Refined crystal sugar"),
            ("Wheat (கோதுமை)", "kg", 200.0, 30.0, 10.0, "Synthetic demo stock: Whole wheat grain"),
            ("Toor Dal (துவரம் பருப்பு)", "kg", 150.0, 25.0, 5.0, "Synthetic demo stock: Unpolished toor dal"),
        ]
        for name, unit, stock, threshold, max_qty, desc in items_data:
            existing_item = db.query(RationItem).filter(RationItem.name == name).first()
            if not existing_item:
                item = RationItem(
                    name=name,
                    unit=unit,
                    total_stock=stock,
                    reserved_stock=0.0,
                    available_stock=stock,
                    low_stock_threshold=threshold,
                    max_per_booking=max_qty,
                    description=desc,
                    is_active=True,
                    created_at=utc_now(),
                    updated_at=utc_now(),
                )
                db.add(item)
                db.flush()
                db.add(
                    StockMovement(
                        ration_item_id=item.id,
                        change_type="RESTOCK",
                        quantity=stock,
                        unit=unit,
                        previous_stock=0.0,
                        new_stock=stock,
                        reason="Initial synthetic demo seed stock",
                        created_at=utc_now(),
                    )
                )
                print(f"[+] Seeded Demo Ration Item: {name} ({stock} {unit})")

        # 4. Collection Slots for Today and Next 3 Days (Shop #042)
        today = date.today()
        time_slots = [
            ("10:00 AM", "11:00 AM", 15),
            ("11:00 AM", "12:00 PM", 15),
            ("12:00 PM", "01:00 PM", 15),
            ("03:00 PM", "04:00 PM", 15),
            ("04:00 PM", "05:00 PM", 15),
        ]
        for day_offset in range(4):
            slot_date = (today + timedelta(days=day_offset)).isoformat()
            for start, end, cap in time_slots:
                existing_slot = (
                    db.query(Slot)
                    .filter(
                        Slot.collection_date == slot_date,
                        Slot.start_time == start,
                        Slot.shop_id == shop_1.id,
                    )
                    .first()
                )
                if not existing_slot:
                    db.add(
                        Slot(
                            collection_date=slot_date,
                            start_time=start,
                            end_time=end,
                            capacity=cap,
                            confirmed_bookings_count=0,
                            shop_id=shop_1.id,
                            is_active=True,
                            created_at=utc_now(),
                        )
                    )

        # 5. Synthetic Demo Beneficiaries (NOT real citizen records)
        beneficiaries_data = [
            ("Murugan K (Demo)", "TN04-2024-8931", "9876543210", "14, Bharathi St, Anna Nagar, Chennai", "ta", shop_1.id),
            ("Kavitha R (Demo)", "TN04-2024-4412", "9876543211", "28, Gandhi Rd, Anna Nagar West, Chennai", "en", shop_1.id),
        ]
        for name, card, phone, addr, lang, hsid in beneficiaries_data:
            existing_b = db.query(Beneficiary).filter(Beneficiary.ration_card_number == card).first()
            if not existing_b:
                db.add(
                    Beneficiary(
                        name=name,
                        ration_card_number=card,
                        phone_number=phone,
                        address=addr,
                        language_preference=lang,
                        home_shop_id=hsid,
                        is_active=True,
                        created_at=utc_now(),
                        updated_at=utc_now(),
                    )
                )
                print(f"[+] Seeded Synthetic Demo Beneficiary: {name}")
            elif existing_b.home_shop_id is None:
                existing_b.home_shop_id = hsid

        db.commit()
        print("[OK] Synthetic demo data seeded safely.")
    except Exception as exc:
        db.rollback()
        print(f"[-] Error seeding demo data: {exc}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_data()
