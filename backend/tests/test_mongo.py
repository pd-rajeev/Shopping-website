import os
from datetime import UTC, datetime, timedelta
from io import BytesIO
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pymongo import MongoClient

from app.auth import SESSION_COOKIE, password_hasher
from app.config import Settings
from app.fixtures import CATEGORIES, PRODUCTS
from app.main import create_app

MONGO_URI = os.environ.get("SOUNDARYA_TEST_MONGO_URI")
pytestmark = pytest.mark.skipif(not MONGO_URI, reason="Set SOUNDARYA_TEST_MONGO_URI for MongoDB tests")
ORIGIN = {"Origin": "http://localhost:3000"}
PASSWORD = "Test-only passphrase 4825"


@pytest.fixture
def mongo_app(tmp_path):
    name = f"soundarya_test_{uuid4().hex}"
    with MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000) as client:
        db = client[name]
        try:
            yield create_app(Settings(mongo_uri=MONGO_URI, mongo_database=name, demo_catalog=False, media_dir=tmp_path)), db
        finally:
            client.drop_database(name)


def test_owner_session_checks_role_origin_and_revocation(mongo_app):
    app, db = mongo_app
    credentials = {"login": "owner@example.test", "password": PASSWORD}
    hash_value = password_hasher.hash(PASSWORD)
    with TestClient(app) as client:
        db.users.insert_many([
            {"login": credentials["login"], "name": "Test Owner", "role": "owner", "password_hash": hash_value},
            {"login": "+919876543210", "name": "Test Shopper", "role": "customer", "password_hash": hash_value},
        ])
        assert client.get("/api/v1/owner/overview").status_code == 401
        assert client.post("/api/v1/auth/login", json=credentials, headers={"Origin": "https://example.test"}).status_code == 403
        customer = client.post("/api/v1/auth/login", json={"login": "9876543210", "password": PASSWORD}, headers=ORIGIN)
        assert customer.json()["role"] == "customer"
        assert client.get("/api/v1/owner/overview").status_code == 403
        owner = client.post("/api/v1/auth/login", json=credentials, headers=ORIGIN)
        assert owner.json()["role"] == "owner"
        assert "HttpOnly" in owner.headers["set-cookie"]
        assert "SameSite=lax" in owner.headers["set-cookie"]
        assert client.get("/api/v1/owner/overview").json()["customers"] == 1
        token = client.cookies.get(SESSION_COOKIE)
        assert client.post("/api/v1/auth/logout", headers=ORIGIN).status_code == 204
        client.cookies.set(SESSION_COOKIE, token)
        assert client.get("/api/v1/auth/me").status_code == 401


def test_live_catalog_hides_inactive_and_scheduled_products(mongo_app):
    app, db = mongo_app
    with TestClient(app) as client:
        live, inactive, scheduled = [product.model_dump() for product in PRODUCTS[:3]]
        live["active"] = True
        inactive["active"] = False
        scheduled.update(active=True, published_at=datetime.now(UTC) + timedelta(days=1))
        db.products.insert_many([live, inactive, scheduled])
        db.categories.insert_many([category.model_dump() for category in CATEGORIES])
        result = client.get("/api/v1/products").json()
        assert result["demo"] is False
        assert result["total"] == 1
        assert result["items"][0]["slug"] == live["slug"]
        assert client.get(f"/api/v1/products/{inactive['slug']}").status_code == 404
        assert client.get(f"/api/v1/products/{scheduled['slug']}").status_code == 404


def test_owner_catalog_restock_and_shared_order_lifecycle(mongo_app):
    app, db = mongo_app
    with TestClient(app) as client:
        encoded = password_hasher.hash(PASSWORD)
        accounts = db.users.insert_many([
            {"login": "owner@example.test", "name": "Owner", "role": "owner", "password_hash": encoded},
            {"login": "customer-a", "name": "Customer A", "role": "customer", "password_hash": encoded},
            {"login": "customer-b", "name": "Customer B", "role": "customer", "password_hash": encoded},
        ])

        def sign_in(login, role):
            response = client.post("/api/v1/auth/login", json={"login": login, "password": PASSWORD}, headers=ORIGIN)
            assert response.status_code == 200
            assert response.json()["role"] == role

        sign_in("owner@example.test", "owner")
        response = client.post("/api/v1/owner/categories", json={"slug": "dresses", "label": "Dresses"}, headers=ORIGIN)
        assert response.status_code == 201
        photos = []
        for color in ("tan", "plum"):
            buffer = BytesIO()
            Image.new("RGB", (32, 48), color).save(buffer, format="PNG")
            response = client.post("/api/v1/owner/images", content=buffer.getvalue(), headers=ORIGIN)
            assert response.status_code == 201
            photos.append(response.json() | {"alt": f"{color} dress"})
        assert client.get(photos[0]["src"]).headers["content-type"] == "image/webp"
        data = {
            "slug": "test-dress", "name": "Test dress", "category_slug": "dresses",
            "description": "A test listing", "price_minor": 150_000, "images": photos,
            "published_at": datetime.now(UTC).isoformat(),
            "variants": [{"sku": "TEST-M", "size": "M", "color": "Tan", "stock": 2}],
        }
        product = client.post("/api/v1/owner/products", json=data, headers=ORIGIN)
        assert product.status_code == 201
        edit = data | {"images": photos[::-1], "revision": 0}
        edited = client.put("/api/v1/owner/products/test-dress", json=edit, headers=ORIGIN)
        assert edited.status_code == 200
        assert client.get("/api/v1/products/test-dress").json()["images"][0] == photos[1]
        assert client.put("/api/v1/owner/products/test-dress", json=edit, headers=ORIGIN).status_code == 409
        stock = client.post("/api/v1/owner/products/test-dress/stock", json={
            "revision": 1, "sku": "TEST-M", "delta": -2, "reason": "Inventory count",
        }, headers=ORIGIN)
        assert stock.status_code == 200
        assert client.get("/api/v1/products/test-dress").json()["variants"][0]["stock"] == 0

        sign_in("customer-a", "customer")
        assert client.get("/api/v1/owner/products").status_code == 403
        assert client.patch("/api/v1/account/profile", json={"name": "Updated Customer", "email": None}, headers=ORIGIN).status_code == 200
        address = {"recipient": "Updated Customer", "phone": "9000000001", "line1": "41 Sample Street",
                   "line2": "", "city": "Hyderabad", "state": "Telangana", "postal_code": "500001"}
        response = client.post("/api/v1/account/addresses", json=address | {"revision": 0, "label": "Home"}, headers=ORIGIN)
        assert response.status_code == 201
        address_id = response.json()["default_id"]
        alert = client.post("/api/v1/products/test-dress/restock", json={"sku": "TEST-M"}, headers=ORIGIN)
        assert alert.status_code == 201
        assert alert.json()["in_app"] is True
        assert client.get("/api/v1/account/restock").json()[0]["ready"] is False

        sign_in("owner@example.test", "owner")
        stocked = client.post("/api/v1/owner/products/test-dress/stock", json={
            "revision": 2, "sku": "TEST-M", "delta": 4, "reason": "Restocked",
        }, headers=ORIGIN)
        assert stocked.status_code == 200
        assert client.get("/api/v1/owner/restock").json()["items"][0]["ready"] is True
        body = {
            "request_id": str(uuid4()), "buyer_name": "Updated Customer",
            "customer_id": str(accounts.inserted_ids[1]), "delivery_address": address,
            "items": [{"slug": "test-dress", "sku": "TEST-M", "quantity": 1}],
        }
        saved = client.post("/api/v1/owner/orders", json=body, headers=ORIGIN)
        assert saved.status_code == 201
        number = saved.json()["number"]
        assert client.post("/api/v1/owner/orders", json=body, headers=ORIGIN).json()["number"] == number
        endpoint = f"/api/v1/owner/orders/{number}"
        assert client.patch(f"{endpoint}/status", json={"status": "delivered", "revision": 0}, headers=ORIGIN).status_code == 409
        paid = client.patch(f"{endpoint}/payment", json={"action": "paid", "method": "upi", "revision": 0}, headers=ORIGIN)
        assert paid.status_code == 200
        assert client.get("/api/v1/owner/analytics").json()["stats"]["net_minor"] == 150_000

        sign_in("customer-a", "customer")
        assert client.get("/api/v1/account/orders?view=current").json()["items"][0]["number"] == number
        assert client.get("/api/v1/account/restock").json()[0]["ready"] is True
        assert client.put(f"/api/v1/account/addresses/{address_id}", json=address | {
            "line1": "82 New Street", "revision": 1, "label": "Home",
        }, headers=ORIGIN).status_code == 200
        assert client.get(f"/api/v1/account/orders/{number}").json()["delivery_address"]["line1"] == "41 Sample Street"
        sign_in("customer-b", "customer")
        assert client.get(f"/api/v1/account/orders/{number}").status_code == 404
        assert client.get("/api/v1/account/orders?view=current").json()["total"] == 0
        assert client.delete(f"/api/v1/account/addresses/{address_id}?revision=0", headers=ORIGIN).status_code == 404

        sign_in("owner@example.test", "owner")
        revision = paid.json()["revision"]
        for status in ("confirmed", "packing", "ready_to_ship", "shipped", "out_for_delivery", "delivered"):
            update = client.patch(f"{endpoint}/status", json={"status": status, "revision": revision}, headers=ORIGIN)
            assert update.status_code == 200
            revision = update.json()["revision"]
        sign_in("customer-a", "customer")
        assert client.get("/api/v1/account/orders?view=current").json()["total"] == 0
        assert client.get("/api/v1/account/orders?view=past").json()["items"][0]["number"] == number


def test_owner_categories_and_options_support_non_apparel_products(mongo_app):
    app, db = mongo_app
    db.users.insert_one({
        "login": "owner@example.test", "name": "Owner", "role": "owner",
        "password_hash": password_hasher.hash(PASSWORD),
    })
    with TestClient(app) as client:
        session = client.post("/api/v1/auth/login", json={"login": "owner@example.test", "password": PASSWORD}, headers=ORIGIN)
        assert session.status_code == 200
        assert client.post("/api/v1/owner/categories", json={"slug": "curtains", "label": "Curtains"}, headers=ORIGIN).status_code == 201
        assert client.post("/api/v1/owner/categories", json={
            "slug": "blackout-curtains", "label": "Blackout Curtains", "parent_slug": "curtains",
        }, headers=ORIGIN).status_code == 201
        curtain = client.post("/api/v1/owner/products", json={
            "slug": "linen-curtain", "name": "Linen Curtain", "category_slug": "blackout-curtains",
            "description": "A lined curtain panel", "price_minor": 129_900,
            "images": [{"src": "/demo/test.webp", "alt": "Linen curtain"}],
            "option_label": "Dimensions", "color_label": "Finish", "published_at": datetime.now(UTC).isoformat(),
            "variants": [{"sku": "CURTAIN-5X7", "size": "5 × 7 ft", "color": "Matte", "stock": 4}],
        }, headers=ORIGIN)
        assert curtain.status_code == 201
        assert {category["slug"] for category in client.get("/api/v1/categories").json()} == {"curtains", "blackout-curtains"}
        catalog = client.get("/api/v1/products", params={"category": "curtains", "size": "5 × 7 ft", "facets": True}).json()
        assert catalog["total"] == 1
        assert catalog["options"] == ["5 × 7 ft"]
        assert catalog["items"][0]["option_label"] == "Dimensions"
        assert catalog["items"][0]["color_label"] == "Finish"


def test_guest_checkout_revalidates_the_bag_and_stores_one_unpaid_request(mongo_app):
    app, db = mongo_app
    product = PRODUCTS[0].model_dump() | {"active": True}
    db.products.insert_one(product)
    db.users.insert_one({
        "login": "owner@example.test", "name": "Owner", "role": "owner",
        "password_hash": password_hasher.hash(PASSWORD),
    })
    item = {"slug": product["slug"], "sku": product["variants"][0]["sku"], "quantity": 1}
    address = {
        "building": "Flat 3B", "line1": "Lake Road", "area": "Madhapur",
        "city": "Hyderabad", "state": "Telangana", "postal_code": "500081",
    }
    contact = {"name": "Guest Shopper", "email": "guest@example.test", "phone": "9000000001"}
    with TestClient(app) as client:
        assert client.post("/api/v1/checkout/quote", json={"items": [item]}).status_code == 403
        assert client.post("/api/v1/checkout/quote", json={"items": [item, item]}, headers=ORIGIN).status_code == 422
        injected_price = client.post("/api/v1/checkout/quote", json={"items": [item | {"unit_minor": 1}]}, headers=ORIGIN)
        assert injected_price.status_code == 422
        quote = client.post("/api/v1/checkout/quote", json={"items": [item]}, headers=ORIGIN).json()
        request = {
            "request_id": str(uuid4()), "quote_key": quote["quote_key"], "items": [item],
            "contact": contact, "address": address, "delivery_instructions": "Ring the bell.",
        }
        assert client.post("/api/v1/checkout/orders", json=request | {"address": None}, headers=ORIGIN).status_code == 422
        db.products.update_one({"slug": product["slug"]}, {"$set": {"price_minor": 199_900}})
        assert client.post("/api/v1/checkout/orders", json=request, headers=ORIGIN).status_code == 409
        updated_quote = client.post("/api/v1/checkout/quote", json={"items": [item]}, headers=ORIGIN).json()
        request["quote_key"] = updated_quote["quote_key"]
        submitted = client.post("/api/v1/checkout/orders", json=request, headers=ORIGIN)
        assert submitted.status_code == 201
        saved = db.orders.find_one({"number": submitted.json()["number"]})
        assert saved["delivery_address"]["building"] == "Flat 3B"
        assert saved["delivery_address"]["recipient"] == contact["name"]
        assert saved["contact_email"] == contact["email"]
        assert saved["delivery_instructions"] == "Ring the bell."
        assert saved["subtotal_minor"] == 199_900
        assert saved["payment_status"] == "pending"
        assert not saved["charges_confirmed"]
        assert saved["customer_id"] is None
        assert db.products.find_one({"slug": product["slug"]})["variants"][0]["stock"] == product["variants"][0]["stock"]

        db.products.update_one({"slug": product["slug"]}, {"$set": {"variants.0.stock": 0}})
        assert client.post("/api/v1/checkout/orders", json=request, headers=ORIGIN).json() == submitted.json()
        assert client.post("/api/v1/checkout/orders", json=request | {"request_id": str(uuid4())}, headers=ORIGIN).status_code == 409
        assert db.orders.count_documents({}) == 1

        client.post("/api/v1/auth/login", json={"login": "owner@example.test", "password": PASSWORD}, headers=ORIGIN)
        charges = client.patch(f"/api/v1/owner/orders/{saved['number']}/charges", json={
            "revision": 0, "shipping_minor": 7_500, "discount_minor": 0, "tax_minor": 0,
        }, headers=ORIGIN)
        assert charges.status_code == 200
        assert charges.json()["total_minor"] == 207_400
        assert charges.json()["charges_confirmed"] is True


def test_customer_checkout_links_an_owned_saved_address(mongo_app):
    app, db = mongo_app
    product = PRODUCTS[0].model_dump() | {"active": True}
    db.products.insert_one(product)
    db.store_settings.insert_one({"_id": "delivery_fees", "state_fees": {"TS": 7500}, "default_minor": None, "revision": 1})
    own_id, other_id = uuid4().hex, uuid4().hex
    address = {"recipient": "Checkout recipient", "phone": "9000000001", "line1": "64 Lake Road",
               "city": "Hyderabad", "state": "Telangana", "postal_code": "500081", "label": "Work"}
    customer = db.users.insert_one({
        "login": "customer-a", "name": "Signed-in Customer", "role": "customer",
        "password_hash": password_hasher.hash(PASSWORD), "addresses": [address | {"id": own_id}],
    }).inserted_id
    db.users.insert_one({
        "login": "customer-b", "name": "Other Customer", "role": "customer",
        "password_hash": password_hasher.hash(PASSWORD), "addresses": [address | {"id": other_id}],
    })
    item = {"slug": product["slug"], "sku": product["variants"][0]["sku"], "quantity": 1}
    with TestClient(app) as client:
        quote = client.post("/api/v1/checkout/quote", json={"items": [item], "state": "Telangana"}, headers=ORIGIN).json()
        body = {
            "request_id": str(uuid4()), "quote_key": quote["quote_key"], "items": [item],
            "contact": {"name": "Signed-in Customer", "email": "customer@example.test", "phone": "9000000001"},
            "saved_address_id": own_id, "link_to_account": True,
        }
        assert client.post("/api/v1/checkout/orders", json=body, headers=ORIGIN).status_code == 401
        client.post("/api/v1/auth/login", json={"login": "customer-a", "password": PASSWORD}, headers=ORIGIN)
        assert client.post("/api/v1/checkout/orders", json=body | {"saved_address_id": other_id}, headers=ORIGIN).status_code == 404
        order = client.post("/api/v1/checkout/orders", json=body, headers=ORIGIN)
        assert order.status_code == 201
        assert order.json()["linked_to_account"] is True
        db.users.update_one({"_id": customer}, {"$set": {"addresses.0.line1": "New address"}})
        current = client.get("/api/v1/account/orders").json()["items"][0]
        assert current["number"] == order.json()["number"]
        assert current["delivery_address"]["line1"] == "64 Lake Road"
        assert current["address_type"] == "Work"
        assert current["shipping_minor"] == 7500


def test_owner_state_fees_are_applied_and_revalidated_at_checkout(mongo_app):
    app, db = mongo_app
    product = PRODUCTS[0].model_dump() | {"active": True}
    db.products.insert_one(product)
    password = password_hasher.hash(PASSWORD)
    db.users.insert_many([
        {"login": "owner@example.test", "name": "Owner", "role": "owner", "password_hash": password},
        {"login": "customer-a", "name": "Customer", "role": "customer", "password_hash": password},
    ])
    item = {"slug": product["slug"], "sku": product["variants"][0]["sku"], "quantity": 1}
    path = "/api/v1/owner/delivery-fees"
    email = {"name": "Guest Shopper", "email": "guest@example.test", "phone": "9000000001"}
    address = {"building": "3B", "line1": "Lake Road", "area": "Madhapur", "city": "Hyderabad",
               "state": "Telangana", "postal_code": "500081"}
    with TestClient(app) as client:
        def quote(state):
            response = client.post("/api/v1/checkout/quote", json={"items": [item], "state": state}, headers=ORIGIN)
            assert response.status_code == 200
            return response.json()

        region_names = {region["name"] for region in client.get("/api/v1/delivery/regions").json()}
        assert len(region_names) == 36 and {"Telangana", "Ladakh"} <= region_names
        assert quote("Telangana")["delivery_fee_minor"] is None
        assert client.get(path).status_code == 401
        client.post("/api/v1/auth/login", json={"login": "customer-a", "password": PASSWORD}, headers=ORIGIN)
        assert client.put(path, json={"revision": 0}, headers=ORIGIN).status_code == 403
        client.post("/api/v1/auth/login", json={"login": "owner@example.test", "password": PASSWORD}, headers=ORIGIN)
        assert client.get(path).json() == {"revision": 0, "state_fees": {}, "default_minor": None}
        rules = {"revision": 0, "state_fees": {"TS": 5000, "AP": 0}, "default_minor": 9000}
        assert client.put(path, json=rules, headers={}).status_code == 403
        assert client.put(path, json=rules | {"state_fees": {"ZZ": 2500}}, headers=ORIGIN).status_code == 422
        accepted = client.put(path, json=rules, headers=ORIGIN)
        assert accepted.status_code == 200 and accepted.json()["revision"] == 1
        assert client.put(path, json=rules, headers=ORIGIN).status_code == 409
        assert quote("Andhra Pradesh")["delivery_fee_minor"] == 0
        assert quote("Karnataka")["delivery_fee_minor"] == 9000
        first = quote("telangana")
        assert first["delivery_fee_minor"] == 5000
        assert first["estimated_total_minor"] == product["price_minor"] + 5000
        new_rates = {"revision": 1, "state_fees": {"TS": 6500}, "default_minor": 9000}
        assert client.put(path, json=new_rates, headers=ORIGIN).status_code == 200

        body = {"request_id": str(uuid4()), "quote_key": first["quote_key"], "items": [item],
                "contact": email, "address": address}
        order_path = "/api/v1/checkout/orders"
        assert client.post(order_path, json=body, headers=ORIGIN).status_code == 409
        current = quote("Telangana")
        body["quote_key"] = current["quote_key"]
        assert client.post(order_path, json=body | {"address": address | {"state": "Karnataka"}}, headers=ORIGIN).status_code == 409
        placed = client.post(order_path, json=body, headers=ORIGIN)
        assert placed.status_code == 201
        assert placed.json()["delivery_fee_minor"] == 6500

        assert client.put(path, json=new_rates | {"revision": 2, "state_fees": {}}, headers=ORIGIN).status_code == 200
        assert quote("Telangana")["delivery_fee_minor"] == 9000
        stored = client.get(f"/api/v1/owner/orders/{placed.json()['number']}").json()
        assert stored["shipping_minor"] == 6500
        assert stored["total_minor"] == product["price_minor"] + 6500
        assert client.post(order_path, json=body, headers=ORIGIN).json() == placed.json()
