"""Database models and helpers for the Anti-Bullying SOS prototype.

SQLite via SQLAlchemy so incidents survive a server restart.
All timestamps are stored as naive UTC and serialised with a trailing "Z".
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    create_engine,
    delete,
    event,
    select,
)
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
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
    is_drill: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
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
    # Optional identity check. Only the masked reference is stored; the full
    # student ID number is never saved in the database.
    identity_status: Mapped[str] = mapped_column(String(16), nullable=False, default="none")
    identity_provider: Mapped[str | None] = mapped_column(String(32), nullable=True)
    identity_id_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    identity_reference_masked: Mapped[str | None] = mapped_column(String(64), nullable=True)
    identity_submitted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    identity_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # Responder acknowledgement from the dashboard.
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    acknowledged_by: Mapped[str | None] = mapped_column(String(80), nullable=True)

    breadcrumbs: Mapped[list["Breadcrumb"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="Breadcrumb.created_at",
    )


class Account(Base):
    """Test / demo accounts for responders and students. Passwords and PINs are bcrypt hashes."""

    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # "responder" | "student"
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    secret_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    # Student profile fields (null for responders).
    label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    student_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    trusted_contact: Mapped[str | None] = mapped_column(String(20), nullable=True)
    campus_security: Mapped[str | None] = mapped_column(String(20), nullable=True)
    barangay_desk: Mapped[str | None] = mapped_column(String(20), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)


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
    # Small forward-only migration for SQLite databases made by older versions.
    identity_columns = {
        "identity_status": "VARCHAR(16) NOT NULL DEFAULT 'none'",
        "identity_provider": "VARCHAR(32)",
        "identity_id_type": "VARCHAR(32)",
        "identity_reference_masked": "VARCHAR(64)",
        "identity_submitted_at": "DATETIME",
        "identity_reviewed_at": "DATETIME",
        "is_drill": "BOOLEAN NOT NULL DEFAULT 0",
        "acknowledged_at": "DATETIME",
        "acknowledged_by": "VARCHAR(80)",
    }
    if engine.dialect.name == "sqlite":
        with engine.begin() as connection:
            existing = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(incidents)")}
            for name, ddl in identity_columns.items():
                if name not in existing:
                    try:
                        connection.exec_driver_sql(f"ALTER TABLE incidents ADD COLUMN {name} {ddl}")
                    except OperationalError:
                        # Another process added the column at the same moment.
                        pass
            # Older rows (for example from an early seed run) may have no
            # breadcrumb at all, so the dashboard showed "0 points". Give each
            # incident its initial position as the first point.
            connection.exec_driver_sql(
                "INSERT INTO breadcrumbs (incident_id, lat, lng, accuracy, created_at) "
                "SELECT i.id, i.lat, i.lng, NULL, i.created_at FROM incidents i "
                "WHERE NOT EXISTS (SELECT 1 FROM breadcrumbs b WHERE b.incident_id = i.id)"
            )


def purge_expired_data(session: Session, retention_hours: float) -> dict[str, int]:
    # Identity fields live on the incident row, so they are removed with it.
    """Delete breadcrumbs and resolved incidents older than the retention window.

    Philippine Data Privacy Act (RA 10173) awareness: location history is only
    kept for a short, fixed window and then removed automatically.
    """
    cutoff = utcnow() - timedelta(hours=retention_hours)

    # Active incidents are never removed. Keep their newest location point so
    # responders still see the last known position; older points of resolved
    # incidents are deleted as usual.
    active_ids = [
        row[0]
        for row in session.execute(select(Incident.id).where(Incident.status == "ACTIVE"))
    ]
    keep_ids: list[int] = []
    for incident_id in active_ids:
        newest = session.execute(
            select(Breadcrumb.id)
            .where(Breadcrumb.incident_id == incident_id)
            .order_by(Breadcrumb.created_at.desc(), Breadcrumb.id.desc())
            .limit(1)
        ).scalar_one_or_none()
        if newest is not None:
            keep_ids.append(newest)

    delete_old = delete(Breadcrumb).where(Breadcrumb.created_at < cutoff)
    if keep_ids:
        delete_old = delete_old.where(Breadcrumb.id.notin_(keep_ids))
    old_points = session.execute(delete_old)

    # An active incident whose points were all purged (for example from an
    # older database) still gets its start position back as one point.
    for incident in session.execute(
        select(Incident).where(Incident.status == "ACTIVE")
    ).scalars():
        has_point = session.execute(
            select(Breadcrumb.id).where(Breadcrumb.incident_id == incident.id).limit(1)
        ).first()
        if has_point is None:
            session.add(
                Breadcrumb(
                    incident_id=incident.id,
                    lat=incident.lat,
                    lng=incident.lng,
                    accuracy=None,
                    created_at=incident.created_at,
                )
            )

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
