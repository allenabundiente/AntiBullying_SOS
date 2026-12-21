"""Optional identity check plugin interface.

NON-EMERGENCY DEMO SOFTWARE.

This module is a privacy-safe extension point. It stores only a masked ID
reference (for example "ending 1234"). The full ID number is never saved in
the database or written to logs.

Why there is no face capture or PhilSys call by default:

- Face images are biometric data. They are sensitive personal information
  under the Philippine Data Privacy Act (RA 10173) and need explicit consent,
  a lawful basis, and strong security.
- PhilSys numbers and records are protected by the PhilSys Act (RA 11055) and
  may only be used for the purposes allowed by law. A school demo must not
  collect or verify them without an approved agreement.

To add a provider later, implement the IdentityProvider protocol and register
it in PROVIDERS. The default provider is "manual": the student attaches an ID
reference and a responder checks it in person on the dashboard.
"""

from __future__ import annotations

import logging
import os

import httpx

logger = logging.getLogger("sos.identity")

ID_TYPES = ("student_id", "school_id", "other")
STATUSES = ("none", "pending", "verified", "rejected")


def mask_reference(value: str) -> str:
    """Keep only the last 4 characters of an ID reference."""
    cleaned = "".join(value.split())
    if len(cleaned) <= 4:
        return "****"
    return f"ending {cleaned[-4:].upper()}"


class IdentityProvider:
    """Base class for identity check providers."""

    name = "base"
    available = True

    def submit(self, incident_id: str, id_type: str, id_reference: str) -> tuple[str, str | None]:
        """Return (status, provider_name). Status must be pending, verified or rejected.

        Status "pending" means a responder must review the ID manually.
        """
        raise NotImplementedError


class ManualReviewProvider(IdentityProvider):
    """Default provider: store the masked reference and wait for a responder."""

    name = "manual"
    available = True

    def submit(self, incident_id: str, id_type: str, id_reference: str) -> tuple[str, str | None]:
        return "pending", self.name


class HttpIdentityPlugin(IdentityProvider):
    """Generic HTTP adapter for a future school-approved identity service.

    Disabled unless both IDENTITY_PLUGIN_URL and IDENTITY_PLUGIN_API_KEY are
    set. A future PhilSys adapter can follow this same contract. The raw ID
    reference is sent only to this endpoint; only the masked value is stored.
    """

    name = "http_plugin"
    available = False

    def __init__(self) -> None:
        self.url = (os.getenv("IDENTITY_PLUGIN_URL") or "").strip()
        self.api_key = (os.getenv("IDENTITY_PLUGIN_API_KEY") or "").strip()
        self.available = bool(self.url and self.api_key)

    def submit(self, incident_id: str, id_type: str, id_reference: str) -> tuple[str, str | None]:
        if not self.available:
            return "pending", "manual"
        try:
            with httpx.Client(timeout=6.0) as client:
                response = client.post(
                    self.url,
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    json={
                        "incident_id": incident_id,
                        "id_type": id_type,
                        "id_reference": id_reference,
                    },
                )
            if response.status_code != 200:
                logger.warning("Identity plugin returned HTTP %s; using manual review", response.status_code)
                return "pending", "manual"
            data = response.json()
            status = data.get("status") if isinstance(data, dict) else None
            if status in ("verified", "rejected", "pending"):
                return str(status), self.name
            logger.warning("Identity plugin sent an unknown status; using manual review")
            return "pending", "manual"
        except Exception as exc:  # noqa: BLE001 - never block an SOS on the plugin
            logger.warning("Identity plugin failed: %s; using manual review", type(exc).__name__)
            return "pending", "manual"


def providers() -> dict[str, IdentityProvider]:
    """Return the registered providers. Add future adapters here."""
    plugin = HttpIdentityPlugin()
    manual = ManualReviewProvider()
    return {manual.name: manual, plugin.name: plugin}


def get_provider(name: str | None) -> IdentityProvider:
    """Return the requested provider, or the default manual provider."""
    registry = providers()
    if name:
        provider = registry.get(name)
        if provider is not None and provider.available:
            return provider
    return registry["manual"]


def face_match_available() -> bool:
    """Face matching is not included in this prototype on purpose."""
    return False
