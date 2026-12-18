from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from pymongo.errors import DuplicateKeyError

from .management import Owner, update_document

router = APIRouter(prefix="/api/v1", tags=["delivery"])

REGIONS = {
    "AN": "Andaman and Nicobar Islands", "AP": "Andhra Pradesh", "AR": "Arunachal Pradesh",
    "AS": "Assam", "BR": "Bihar", "CH": "Chandigarh", "CG": "Chhattisgarh",
    "DN": "Dadra and Nagar Haveli and Daman and Diu", "DL": "Delhi", "GA": "Goa",
    "GJ": "Gujarat", "HR": "Haryana", "HP": "Himachal Pradesh", "JK": "Jammu and Kashmir",
    "JH": "Jharkhand", "KA": "Karnataka", "KL": "Kerala", "LA": "Ladakh",
    "LD": "Lakshadweep", "MP": "Madhya Pradesh", "MH": "Maharashtra", "MN": "Manipur",
    "ML": "Meghalaya", "MZ": "Mizoram", "NL": "Nagaland", "OD": "Odisha",
    "PY": "Puducherry", "PB": "Punjab", "RJ": "Rajasthan", "SK": "Sikkim",
    "TN": "Tamil Nadu", "TS": "Telangana", "TR": "Tripura", "UP": "Uttar Pradesh",
    "UK": "Uttarakhand", "WB": "West Bengal",
}
REGION_OPTIONS = [{"code": code, "name": name} for code, name in sorted(REGIONS.items(), key=lambda entry: entry[1])]
REGION_NAMES = {name.casefold(): code for code, name in REGIONS.items()}
REGION_ALIASES = {
    "new delhi": "DL", "nct of delhi": "DL", "orissa": "OD", "pondicherry": "PY", "uttaranchal": "UK",
    "daman and diu": "DN", "dadra and nagar haveli": "DN", "nd": "DN", "tg": "TS",
}
SETTINGS_ID = "delivery_fees"
MAX_FEE_MINOR = 100_000_000


def region_code(value: str):
    normalized = " ".join(value.strip().casefold().replace("&", "and").split())
    code = normalized.upper()
    if code in REGIONS:
        return code
    return REGION_NAMES.get(normalized) or REGION_ALIASES.get(normalized)


class DeliveryFees(BaseModel):
    model_config = ConfigDict(extra="forbid")

    revision: int = Field(ge=0)
    default_minor: int | None = Field(default=None, strict=True, ge=0, le=MAX_FEE_MINOR)
    state_fees: dict[str, int] = Field(default_factory=dict, max_length=len(REGIONS))

    @field_validator("state_fees", mode="before")
    @classmethod
    def validate_fees(cls, value):
        if not isinstance(value, dict) or any(
            code not in REGIONS or type(fee) is not int or not 0 <= fee <= MAX_FEE_MINOR
            for code, fee in value.items()
        ):
            raise ValueError("Use listed states and non-negative fees with up to two decimal places.")
        return value


async def read_fees(db):
    return await db.store_settings.find_one({"_id": SETTINGS_ID}) or {
        "revision": 0, "default_minor": None, "state_fees": {},
    }


async def delivery_estimate(db, state):
    if not state:
        return None
    settings = await read_fees(db)
    return settings["state_fees"].get(region_code(state), settings["default_minor"])


def owner_record(row):
    return DeliveryFees.model_validate({key: value for key, value in row.items() if key != "_id"})


@router.get("/delivery/regions")
async def delivery_regions():
    return REGION_OPTIONS


@router.get("/owner/delivery-fees", response_model=DeliveryFees)
async def owner_delivery_fees(request: Request, owner: Owner):
    return owner_record(await read_fees(request.app.state.db))


@router.put("/owner/delivery-fees", response_model=DeliveryFees)
async def save_delivery_fees(data: DeliveryFees, request: Request, owner: Owner):
    settings = request.app.state.db.store_settings
    original = await settings.find_one({"_id": SETTINGS_ID})
    fields = data.model_dump(exclude={"revision"})
    if original is not None:
        return owner_record(await update_document(settings, original, data.revision, fields))
    if data.revision != 0:
        raise HTTPException(status_code=409, detail="Delivery fees changed. Reload them before saving.")
    row = {"_id": SETTINGS_ID, "revision": 1, **fields}
    try:
        await settings.insert_one(row)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="Delivery fees changed. Reload them before saving.") from None
    return owner_record(row)
