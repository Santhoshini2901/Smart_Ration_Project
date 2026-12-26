from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.permissions import Principal, require_roles
from app.database import get_db
from app.models import Shop
from app.schemas import ShopCreate, ShopResponse

router = APIRouter(prefix="/shops", tags=["Distribution Shops"])


@router.get("/", response_model=List[ShopResponse])
def list_shops(db: Session = Depends(get_db)):
    """Public listing of active distribution shops."""
    return db.query(Shop).filter(Shop.is_active == True).order_by(Shop.id.asc()).all()


@router.post("/", response_model=ShopResponse, status_code=201)
def create_shop(
    data: ShopCreate,
    principal: Principal = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    if db.query(Shop).filter(Shop.code == data.code.strip().upper()).first():
        raise HTTPException(status_code=400, detail="Shop code already exists.")
    shop = Shop(
        name=data.name.strip(),
        code=data.code.strip().upper(),
        address=data.address.strip(),
        phone=data.phone,
        opening_hours=data.opening_hours,
        is_active=True,
    )
    db.add(shop)
    db.commit()
    db.refresh(shop)
    return shop
