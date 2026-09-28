"""Check presentation prerequisites without printing credentials or user data."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.supabase import get_supabase_client


def main() -> None:
    client = get_supabase_client()
    try:
        client.table("application_stage_history").select("id", count="exact").limit(1).execute()
        client.table("document_career_evidence").select("id", count="exact").limit(1).execute()
        print("migration_017=present")
    except Exception:
        print("migration_017=missing")
    users = client.auth.admin.list_users(page=1, per_page=100)
    print(f"auth_users={len(users)}")


if __name__ == "__main__":
    main()
