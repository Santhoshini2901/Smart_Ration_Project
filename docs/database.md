# Database Design & Data Models

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    SHOP ||--o{ SLOT : operates
    SHOP ||--o{ ADMIN_USER : employs
    BENEFICIARY ||--o{ BOOKING : creates
    BENEFICIARY ||--o{ NOTIFICATION : receives
    SLOT ||--o{ BOOKING : schedules
    BOOKING ||--|{ BOOKING_ITEM : contains
    RATION_ITEM ||--o{ BOOKING_ITEM : reserved_in
    RATION_ITEM ||--o{ STOCK_MOVEMENT : tracks
    BOOKING ||--o| DISTRIBUTION_TRANSACTION : fulfills

    SHOP {
        int id PK
        string name
        string code UK
        string address
        string phone
        boolean is_active
    }

    BENEFICIARY {
        int id PK
        string name
        string ration_card_number UK
        string phone_number
        string address
        string language_preference
        boolean is_active
        datetime created_at
    }

    RATION_ITEM {
        int id PK
        string name UK
        string unit
        float total_stock
        float reserved_stock
        float available_stock
        float low_stock_threshold
        boolean is_active
    }

    SLOT {
        int id PK
        string collection_date
        string start_time
        string end_time
        int capacity
        int confirmed_bookings_count
        boolean is_active
        int shop_id FK
    }

    BOOKING {
        int id PK
        string booking_reference UK
        int beneficiary_id FK
        int slot_id FK
        string status
        string verification_status
        string preparation_status
        string pickup_otp_hash
        datetime pickup_otp_expires_at
        int pickup_otp_attempts
        datetime pickup_completed_at
    }

    BOOKING_ITEM {
        int id PK
        int booking_id FK
        int ration_item_id FK
        float requested_quantity
        string unit
    }

    DISTRIBUTION_TRANSACTION {
        int id PK
        int booking_id UK
        int beneficiary_id
        int staff_id
        text items_summary
        datetime created_at
    }

    STOCK_MOVEMENT {
        int id PK
        int ration_item_id FK
        string change_type
        float quantity
        float previous_stock
        float new_stock
        string reason
        datetime created_at
    }

    NOTIFICATION {
        int id PK
        int beneficiary_id FK
        string title_en
        string title_ta
        text message_en
        text message_ta
        string notification_type
        string channel
        string status
    }

    AUDIT_LOG {
        int id PK
        string actor_type
        string actor_id
        string action
        string target_type
        string target_id
        text details
        string ip_address
        datetime created_at
    }
```

---

## 2. Table Schemas & Invariant Guarantees
1. `beneficiaries`:
   - `ration_card_number` is strictly unique and indexed.
   - PII fields are masked at serialization time for non-privileged viewers.
2. `ration_items`:
   - Enforces $available\_stock = \max(0, total\_stock - reserved\_stock)$.
   - Prevents reducing `total_stock` below currently `reserved_stock`.
3. `slots`:
   - Enforces $confirmed\_bookings\_count \le capacity$.
   - Concurrency control via row-level locks or dialect-aware transaction rollback.
4. `bookings`:
   - State transition graph: `CONFIRMED` $\to$ `PREPARED` $\to$ `VERIFIED` $\to$ `COMPLETED` (or `CANCELLED`).
   - `pickup_otp_hash` stores the SHA-256 digest of the single-use pickup code. The plain code is never stored in the database.
