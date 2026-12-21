"""Database models and helpers for the Anti-Bullying SOS prototype.

SQLite via SQLAlchemy so incidents survive a server restart.
All timestamps are stored as naive UTC and serialised with a trailing "Z".
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    create_engine,
    delete,
    event,
)
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_URL = f"sqlite:///{BASE_DIR / 'sos.db'}"


def utcnow() -> datetime:
    """Current UTC time as a naive datetime (SQLite has no timezone type)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso_utc(dt: datetime | None) -> str | None:
    """Format a naive UTC datetime as ISO-8601 with a Z suffix."""
    if dt is None:
        return None
    return dt.replace(microsecond=0).isoformat() + "Z"


class Base(DeclarativeBase):
    pass


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    user_label: Mapped[str] = mapped_column(String(80), nullable=False)
    mode: Mapped[str] = mapped_column(String(8), nullable=False)  # "silent" | "alarm"
    status: Mapped[str] = mapped_column(String(8), nullable=False, default="ACTIVE")
    pin_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    # SHA-256 of the one-time resolve token returned by POST /sos/start.
    resolve_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    address: Mapped[str] = mapped_column(String(512), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    maps_link: Mapped[str] = mapped_column(String(512), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    failed_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    breadcrumbs: Mapped[list["Breadcrumb"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="Breadcrumb.created_at",
    )


class Breadcrumb(Base):
    __tablename__ = "breadcrumbs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    incident_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)

    incident: Mapped[Incident] = relationship(back_populates="breadcrumbs")


def make_engine(database_url: str) -> Engine:
    """Create the SQLAlchemy engine. SQLite is the supported database."""
    connect_args: dict[str, object] = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    engine = create_engine(database_url, connect_args=connect_args, future=True)

    if database_url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _enable_sqlite_foreign_keys(dbapi_connection, _record) -> None:  # type: ignore[no-untyped-def]
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


def default_database_url() -> str:
    return os.getenv("DATABASE_URL") or DEFAULT_DB_URL


engine = make_engine(default_database_url())
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


def init_db() -> None:
    Base.metadata.create_all(bind=engine)


def purge_expired_data(session: Session, retention_hours: float) -> dict[str, int]:
    """Delete breadcrumbs and resolved incidents older than the retention window.

    Philippine Data Privacy Act (RA 10173) awareness: location history is only
    kept for a short, fixed window and then removed automatically.
    """
    cutoff = utcnow() - timedelta(hours=retention_hours)

    old_points = session.execute(delete(Breadcrumb).where(Breadcrumb.created_at < cutoff))
    # Resolved incidents are removed after the same window; active incidents are
    # never removed, even if they are older than the window.
    old_resolved = session.execute(
        delete(Incident).where(Incident.resolved_at.is_not(None), Incident.resolved_at < cutoff)
    )
    session.commit()
    return {
        "breadcrumbs_deleted": old_points.rowcount or 0,
        "incidents_deleted": old_resolved.rowcount or 0,
    }
