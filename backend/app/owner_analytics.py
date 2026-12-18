import re
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query, Request

from .management import Owner

router = APIRouter(prefix="/api/v1/owner", tags=["owner analytics"])
INDIA = timezone(timedelta(hours=5, minutes=30), "Asia/Kolkata")


@router.get("/customers")
async def list_customers(request: Request, owner: Owner, q: str = Query(default="", max_length=100), page: int = Query(default=1, ge=1, le=1000)):
    filters = {"role": "customer"}
    if q.strip():
        filters["$or"] = [{field: {"$regex": re.escape(q.strip()), "$options": "i"}} for field in ("name", "email", "login")]
    collection = request.app.state.db.users
    rows = collection.find(filters, {"name": 1, "login": 1, "email": 1, "created_at": 1}).sort([("name", 1), ("_id", 1)])
    return {
        "items": [
            {"id": str(row["_id"]), "name": row["name"], "login": row["login"], "email": row.get("email"), "created_at": row.get("created_at")}
            async for row in rows.skip((page - 1) * 20).limit(20)
        ],
        "total": await collection.count_documents(filters), "page": page, "page_size": 20,
    }


def ranked(counter):
    return [{"label": label, "value": value} for label, value in counter.most_common(12)]


@router.get("/analytics")
async def analytics(request: Request, owner: Owner, start: date | None = None, end: date | None = None):
    last = end or datetime.now(INDIA).date()
    first = start or last - timedelta(days=29)
    days = (last - first).days + 1
    if not 1 <= days <= 366:
        raise HTTPException(status_code=422, detail="Choose an ordered date range of up to 366 days.")
    lower = datetime.combine(first, time.min, INDIA)
    upper = datetime.combine(last + timedelta(days=1), time.min, INDIA)
    window = {"$gte": lower, "$lt": upper}
    db = request.app.state.db
    orders = db.orders
    rows = orders.find(
        {"$or": [{"created_at": window}, {"paid_at": window}, {"refunds.at": window}]},
        {
            "items": 1, "customer_id": 1, "city": 1, "created_at": 1, "paid_at": 1,
            "refunds": 1, "fulfilment_status": 1, "payment_status": 1, "return_status": 1,
            "payment_method": 1, "subtotal_minor": 1, "total_minor": 1,
            "discount_minor": 1, "tax_minor": 1, "shipping_minor": 1,
        },
    )
    totals = Counter()
    statuses, methods, categories, products, sizes, colors, cities = (Counter() for _ in range(7))
    daily = defaultdict(Counter)
    paid_customers = set()

    def day(moment):
        return moment.astimezone(INDIA).date().isoformat()

    async for order in rows:
        placed = order["created_at"]
        paid = order.get("paid_at")
        if lower <= placed < upper:
            totals["orders"] += 1
            statuses[order["fulfilment_status"]] += 1
            totals["failed_orders"] += order["payment_status"] == "failed"
            totals["payment_attempted_orders"] += order["payment_status"] != "pending"
            totals["payment_successes"] += order["payment_status"] in {"paid", "partially_refunded", "refunded"}
            totals["paid_orders_with_refunds"] += order["payment_status"] in {"partially_refunded", "refunded"}
            totals["return_orders"] += order["return_status"] not in {"none", "rejected"}
            daily[day(placed)]["orders"] += 1
        if paid and lower <= paid < upper:
            totals["paid_orders"] += 1
            totals["gross_minor"] += order["subtotal_minor"]
            totals["collected_minor"] += order["total_minor"]
            for field in ("discount_minor", "shipping_minor", "tax_minor"):
                totals[field] += order[field]
            daily[day(paid)]["collected_minor"] += order["total_minor"]
            methods[order["payment_method"] or "other"] += order["total_minor"]
            if order.get("customer_id"):
                paid_customers.add(order["customer_id"])
            if order.get("city"):
                cities[order["city"]] += order["total_minor"]
            for line in order["items"]:
                products[line["name"]] += line["quantity"]
                sizes[line["size"]] += line["quantity"]
                colors[line["color"]] += line["quantity"]
                categories[line["category"]] += line["line_minor"]
        for refund in order.get("refunds", []):
            if lower <= refund["at"] < upper:
                totals["refunded_minor"] += refund["amount_minor"]
                totals["refunds"] += 1
                daily[day(refund["at"])]["refunded_minor"] += refund["amount_minor"]

    returning = await orders.distinct("customer_id", {"customer_id": {"$in": list(paid_customers)}, "paid_at": {"$lt": lower}}) if paid_customers else []
    stats = {
        key: totals[key] for key in (
            "orders", "paid_orders", "gross_minor", "collected_minor", "discount_minor", "shipping_minor",
            "tax_minor", "refunded_minor", "refunds", "failed_orders", "return_orders",
        )
    }
    stats.update(
        net_minor=totals["collected_minor"] - totals["refunded_minor"],
        average_minor=totals["collected_minor"] // totals["paid_orders"] if totals["paid_orders"] else 0,
        payment_success_rate=round(100 * totals["payment_successes"] / totals["payment_attempted_orders"], 1)
        if totals["payment_attempted_orders"] else None,
        cancellation_rate=round(100 * statuses["cancelled"] / totals["orders"], 1) if totals["orders"] else None,
        refund_rate=round(100 * totals["paid_orders_with_refunds"] / totals["payment_successes"], 1)
        if totals["payment_successes"] else None,
        cancelled_orders=statuses["cancelled"], returning_customers=len(returning),
        repeat_buyer_rate=round(100 * len(returning) / len(paid_customers), 1) if paid_customers else None,
        new_buyers=len(paid_customers) - len(returning),
        new_accounts=await db.users.count_documents({"role": "customer", "created_at": window}),
    )
    series = []
    for offset in range(days):
        label = (first + timedelta(days=offset)).isoformat()
        series.append({"date": label, **{key: daily[label][key] for key in ("orders", "collected_minor", "refunded_minor")}})
    return {
        "start": first.isoformat(), "end": last.isoformat(), "stats": stats, "series": series,
        "statuses": ranked(statuses), "payment_methods": ranked(methods), "categories": ranked(categories),
        "products": ranked(products), "sizes": ranked(sizes), "colors": ranked(colors), "cities": ranked(cities),
    }
