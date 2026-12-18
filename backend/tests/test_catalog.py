from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_demo_catalog_is_filterable_and_paginated():
    with TestClient(create_app(Settings(demo_catalog=True, mongo_uri=""))) as client:
        assert client.get("/healthz").json() == {"status": "ok", "demo": True}
        assert [item["slug"] for item in client.get("/api/v1/categories").json()] == ["women", "men"]
        result = client.get(
            "/api/v1/products", params={"category": "women", "sort": "price-asc", "page_size": 1}
        ).json()
        assert result["demo"] is True
        assert result["total"] == 2
        assert [item["slug"] for item in result["items"]] == ["rose-block-print-kurta"]
        result = client.get("/api/v1/products", params={"category": "women", "size": "XL", "available": True})
        assert result.json()["total"] == 0
        detail = client.get("/api/v1/products/sage-cotton-kurta-set")
        assert detail.json()["price_minor"] == 189_900
        assert client.get("/api/v1/products/unknown").status_code == 404
        assert client.get("/api/v1/owner/overview").status_code == 401


def test_demo_does_not_accept_account_logins():
    with TestClient(create_app(Settings(demo_catalog=True, mongo_uri=""))) as client:
        credentials = {"login": "owner@example.test", "password": "test-password"}
        assert client.post("/api/v1/auth/login", json=credentials).status_code == 403
        response = client.post(
            "/api/v1/auth/login", json=credentials, headers={"Origin": "http://localhost:3000"}
        )
        assert response.status_code == 503
