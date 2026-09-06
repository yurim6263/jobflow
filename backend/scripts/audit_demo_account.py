"""Print record counts for one authenticated JobFlow account without exposing secrets."""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.supabase import get_supabase_client, get_user_supabase_client


TABLES = (
    "jobs", "applications", "todos", "calendar_events", "documents",
    "interviews", "career_projects", "career_skills",
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    parser.add_argument("password")
    args = parser.parse_args()

    auth = get_supabase_client().auth.sign_in_with_password(
        {"email": args.email, "password": args.password}
    )
    if not auth.session or not auth.user:
        raise RuntimeError("로그인에 실패했습니다.")
    client = get_user_supabase_client(auth.session.access_token)
    print(f"user_id={auth.user.id}")
    for table in TABLES:
        response = client.table(table).select("id", count="exact").limit(1).execute()
        print(f"{table}={response.count or 0}")


if __name__ == "__main__":
    main()
