"""
Crops Router — CRUD for crop master data.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Crop, MarketPrice, Farm
from app.auth import require_admin
from app.schemas import CropCreate, CropUpdate, CropResponse

router = APIRouter()


@router.get("/", response_model=list[CropResponse])
def list_crops(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(Crop).order_by(Crop.name).offset(skip).limit(limit).all()


@router.post("/", response_model=CropResponse, status_code=201)
def create_crop(
    payload: CropCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    name = payload.name.strip()
    if db.query(Crop).filter(Crop.name.ilike(name)).first():
        raise HTTPException(status_code=400, detail="Crop already exists")

    data = payload.model_dump()
    data["name"] = name
    crop = Crop(**data)
    db.add(crop)
    db.commit()
    db.refresh(crop)
    return crop


@router.put("/{crop_id}", response_model=CropResponse)
def update_crop(
    crop_id: int,
    payload: CropUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found")

    update_data = payload.model_dump(exclude_unset=True)
    if "name" in update_data and update_data["name"]:
        new_name = update_data["name"].strip()
        existing = db.query(Crop).filter(Crop.name.ilike(new_name), Crop.id != crop_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Another crop with this name already exists")
        update_data["name"] = new_name

    for field, value in update_data.items():
        setattr(crop, field, value)

    db.commit()
    db.refresh(crop)
    return crop


@router.delete("/{crop_id}", status_code=204)
def delete_crop(
    crop_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found")

    price_count = db.query(MarketPrice).filter(MarketPrice.crop_id == crop_id).count()
    if price_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete '{crop.name}' because {price_count:,} price records depend on it.",
        )

    farm_count = db.query(Farm).filter(Farm.crop_id == crop_id).count()
    if farm_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete '{crop.name}' because {farm_count} saved farm plan(s) reference it.",
        )

    db.delete(crop)
    db.commit()
