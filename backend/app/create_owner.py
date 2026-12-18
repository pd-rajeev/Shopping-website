import asyncio
import getpass
import re
from datetime import UTC, datetime

from pymongo.errors import DuplicateKeyError

from .auth import normalize_login, password_hasher
from .config import Settings
from .db import connect, ensure_indexes


async def main():
    settings = Settings()
    if settings.demo_catalog:
        raise SystemExit("Configure MongoDB before provisioning an owner.")
    login = normalize_login(input("Owner username or email: "))
    name = input("Owner display name: ").strip()
    email = len(login) <= 254 and re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", login)
    username = re.fullmatch(r"[a-z][a-z0-9._-]{2,63}", login)
    if not (email or username):
        raise SystemExit("Enter a valid email address or a username of 3–64 letters, digits, periods, underscores or hyphens that starts with a letter.")
    if not name or len(name) > 100:
        raise SystemExit("Enter a display name up to 100 characters.")
    password = getpass.getpass("Owner password (at least 15 characters): ")
    if not 15 <= len(password) <= 256 or password != getpass.getpass("Confirm password: "):
        raise SystemExit("Enter matching passwords between 15 and 256 characters.")

    client = connect(settings)
    try:
        db = client[settings.mongo_database]
        await ensure_indexes(db)
        await db.users.insert_one(
            {
                "login": login,
                "name": name,
                "role": "owner",
                "password_hash": password_hasher.hash(password),
                "created_at": datetime.now(UTC),
            }
        )
    except DuplicateKeyError:
        raise SystemExit("A user with this login already exists.") from None
    finally:
        await client.close()
    print("Owner account created.")


if __name__ == "__main__":
    asyncio.run(main())
