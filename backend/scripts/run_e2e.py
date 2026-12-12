"""Run browser journeys on a fresh, disposable PostgreSQL Compose project."""

import os
import secrets
import socket
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from time import monotonic, sleep
from urllib.error import URLError
from urllib.request import urlopen
from uuid import uuid4

from app.core.config import get_settings
from app.db.session import get_session_factory
from app.models import Event
from app.schemas.auth import Registration
from app.services.auth import create_user
from app.services.bookings import book_tickets

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
FRONTEND = ROOT / "frontend"


def free_ports() -> tuple[int, int, int]:
    with socket.socket() as db, socket.socket() as api, socket.socket() as web:
        for listener in (db, api, web):
            listener.bind(("127.0.0.1", 0))
        return db.getsockname()[1], api.getsockname()[1], web.getsockname()[1]


def run(args: list[str], cwd: Path = ROOT) -> None:
    subprocess.run(args, cwd=cwd, check=True)


def seed() -> None:
    starts = (datetime.now(UTC) + timedelta(days=14)).replace(
        hour=18, minute=30, second=0, microsecond=0
    )
    password = os.environ["E2E_PASSWORD"]
    with get_session_factory()() as session:
        for name, email, role in (
            ("Integration Admin", "admin@example.com", "admin"),
            ("Integration Booker", "booker@example.com", "user"),
            ("Other Booker", "other@example.com", "user"),
        ):
            user = create_user(
                session,
                Registration(name=name, email=email, password=password),
                role=role,
            )
            if email == "other@example.com":
                other_user = user.id

        events = {}
        for code, name, venue, category, days, price, seats in (
            ("JAZZ-14", "Harbour Jazz", "Pier Hall", "Concert", 0, "19.95", 5),
            ("DESIGN-14", "Design Assembly", "Town Hall", "Conference", 1, "45.50", 12),
            ("SOLD-14", "Sold Out Showcase", "Grand Theatre", "Theatre", 2, "10.00", 0),
            ("PAST-14", "Past Showcase", "Old Hall", "Concert", -30, "12.00", 4),
            ("SECURITY-14", "Security Workshop", "Lab", "Conference", 3, "30.00", 3),
        ):
            event = Event(
                event_code=code,
                name=name,
                venue=venue,
                category=category,
                event_datetime=starts + timedelta(days=days),
                ticket_price=Decimal(price),
                seats_available=seats,
            )
            events[code] = event
            session.add(event)
        session.commit()
        other_booking = book_tickets(session, events["SECURITY-14"].id, other_user, 1)
        os.environ.update(
            E2E_EVENT_DATE=starts.date().isoformat(),
            E2E_PAST_ID=str(events["PAST-14"].id),
            E2E_SOLD_ID=str(events["SOLD-14"].id),
            E2E_JAZZ_ID=str(events["JAZZ-14"].id),
            E2E_OTHER_BOOKING_ID=str(other_booking.id),
        )


@contextmanager
def server(command: list[str], cwd: Path, probe: str) -> Iterator[None]:
    with tempfile.TemporaryFile() as log:
        process = subprocess.Popen(
            command, cwd=cwd, stdout=log, stderr=subprocess.STDOUT
        )
        try:
            deadline = monotonic() + 30
            while process.poll() is None and monotonic() < deadline:
                try:
                    with urlopen(probe, timeout=1) as response:
                        if response.status == 200:
                            break
                except (URLError, TimeoutError):
                    sleep(0.2)
            else:
                raise RuntimeError(f"Server did not become ready at {probe}.")
            yield
        except Exception:
            log.seek(0)
            print(log.read().decode(errors="replace")[-6000:], file=sys.stderr)
            raise
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def main() -> None:
    project = f"evently-e2e-{uuid4().hex[:10]}"
    compose = ["docker", "compose", "-p", project, "-f", "compose.e2e.yaml"]
    docker_password = secrets.token_hex(24)
    os.environ["E2E_DB_PASSWORD"] = docker_password
    # Check the engine before attempting to allocate a disposable project.
    subprocess.run(["docker", "info", "--format", "{{.ServerVersion}}"], check=True)
    db_port, api_port, web_port = free_ports()
    os.environ["E2E_DB_PORT"] = str(db_port)
    print(f"Starting disposable project {project}.", flush=True)
    api = f"http://127.0.0.1:{api_port}"
    web = f"http://127.0.0.1:{web_port}"

    try:
        run([*compose, "up", "-d", "--wait"])
        binding = subprocess.check_output(
            [*compose, "port", "postgres", "5432"], cwd=ROOT, text=True
        ).strip()
        host, _, port = binding.rpartition(":")
        if host != "127.0.0.1" or port != str(db_port):
            raise RuntimeError(
                "The disposable PostgreSQL port must be bound to loopback."
            )
        os.environ.update(
            DATABASE_URL=f"postgresql+psycopg://tickets_e2e:{docker_password}@{binding}/tickets_e2e",
            JWT_SECRET=secrets.token_urlsafe(48),
            CORS_ALLOWED_ORIGINS=f'["{web}"]',
            VITE_API_BASE_URL=api,
            E2E_API_URL=api,
            E2E_WEB_URL=web,
            E2E_RUN_ID=project,
            E2E_PASSWORD=secrets.token_urlsafe(24),
        )
        get_settings.cache_clear()
        run([sys.executable, "-m", "alembic", "upgrade", "head"], BACKEND)
        seed()

        api_command = [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(api_port),
        ]
        web_command = [
            "node",
            "node_modules/vite/bin/vite.js",
            "--host",
            "127.0.0.1",
            "--port",
            str(web_port),
            "--strictPort",
        ]
        playwright = ["npm", "run", "test:e2e", "--"]
        with server(web_command, FRONTEND, web):
            with server(api_command, BACKEND, f"{api}/health"):
                run(
                    [
                        *playwright,
                        "--output",
                        "test-results/journeys",
                        "journeys.spec.ts",
                    ],
                    FRONTEND,
                )
            with server(api_command, BACKEND, f"{api}/health"):
                print("Verifying persistence after restarting FastAPI.", flush=True)
                run(
                    [
                        *playwright,
                        "--output",
                        "test-results/after-api-restart",
                        "persistence.spec.ts",
                    ],
                    FRONTEND,
                )
                print("Restarting the same PostgreSQL container.", flush=True)
                before = subprocess.check_output(
                    [*compose, "ps", "-q", "postgres"], cwd=ROOT
                )
                run([*compose, "restart", "postgres"])
                run([*compose, "up", "-d", "--wait"])
                after = subprocess.check_output(
                    [*compose, "ps", "-q", "postgres"], cwd=ROOT
                )
                if not before.strip() or before != after:
                    raise RuntimeError(
                        "Expected the same PostgreSQL container after restart."
                    )
                run(
                    [
                        *playwright,
                        "--output",
                        "test-results/after-db-restart",
                        "persistence.spec.ts",
                    ],
                    FRONTEND,
                )
    finally:
        run([*compose, "down", "--volumes"])


if __name__ == "__main__":
    main()
