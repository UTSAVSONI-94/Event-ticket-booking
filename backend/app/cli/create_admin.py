import argparse
import sys
from getpass import GetPassWarning, getpass
from warnings import catch_warnings, simplefilter

from pydantic import ValidationError

from app.db.session import get_session_factory
from app.schemas.auth import Registration
from app.services.auth import DuplicateEmailError, create_user


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Create a local application administrator."
    )
    parser.add_argument("--name", required=True)
    parser.add_argument("--email", required=True)
    args = parser.parse_args(argv)

    if not sys.stdin.isatty():
        print(
            "Run this command in an interactive terminal for the hidden password prompts.",
            file=sys.stderr,
        )
        return 2
    try:
        with catch_warnings():
            simplefilter("error", GetPassWarning)
            password = getpass("Admin password: ")
            confirmation = getpass("Confirm password: ")
    except (EOFError, GetPassWarning, KeyboardInterrupt):
        print("Secure password entry cancelled.", file=sys.stderr)
        return 2
    if password != confirmation:
        print("Passwords do not match.", file=sys.stderr)
        return 2

    try:
        registration = Registration(name=args.name, email=args.email, password=password)
    except ValidationError as error:
        for issue in error.errors(include_input=False, include_context=False):
            print(f"{issue['loc'][0]}: {issue['msg']}", file=sys.stderr)
        return 2

    with get_session_factory()() as session:
        try:
            create_user(session, registration, role="admin")
        except DuplicateEmailError:
            print("Email is already registered.", file=sys.stderr)
            return 1
    print("Administrator created.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
