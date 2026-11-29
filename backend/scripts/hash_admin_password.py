"""Print an ADMIN_PASSWORD_HASH value from an interactive password prompt."""

from getpass import GetPassWarning, getpass
from warnings import catch_warnings, simplefilter

from app.passwords import DEMO_PASSWORDS, hash_password


def main() -> None:
    try:
        with catch_warnings():
            simplefilter("error", GetPassWarning)
            password = getpass("Admin password: ")
            if len(password) < 12 or password.lower().strip() in DEMO_PASSWORDS:
                raise SystemExit("Choose a non-demo password with at least 12 characters.")
            if password != getpass("Repeat admin password: "):
                raise SystemExit("The passwords did not match.")
    except GetPassWarning:
        raise SystemExit("Run this command in an interactive terminal.") from None
    try:
        encoded = hash_password(password)
    except ValueError as exc:
        raise SystemExit(str(exc)) from None
    print(encoded)


if __name__ == "__main__":
    main()
