import secrets
import time
from typing import Dict, List, Optional, Sequence


class DSRCProtocol:
    """In-memory DSRC protocol simulator for V2V security primitives."""

    def __init__(self) -> None:
        self._registry: Dict[str, Dict] = {}
        self._certificates: Dict[str, Dict] = {}
        self._sessions: Dict[str, Dict] = {}
        self._audit_log: List[Dict] = []

    # Vehicle lifecycle -------------------------------------------------
    def register_vehicle(self, vehicle_id: str, *, metadata: Optional[Dict] = None) -> Dict:
        if not vehicle_id:
            raise ValueError("vehicle_id is required")

        meta = metadata.copy() if metadata else {}
        meta.setdefault("registered_at", time.time())

        existing = self._registry.get(vehicle_id, {})
        status = meta.get("status") or existing.get("status") or "verified"
        meta["status"] = status

        existing.update(meta)
        self._registry[vehicle_id] = existing

        cert = self._certificates.get(vehicle_id)
        if not cert:
            cert = self._issue_certificate(vehicle_id)
        return {"vehicle_id": vehicle_id, "certificate": cert}

    def sync_from_simulation(self, vehicles: Sequence[Dict]) -> None:
        """Ensure all simulated vehicles have DSRC identities."""
        for vehicle in vehicles:
            vehicle_id = vehicle.get("id")
            if not vehicle_id:
                continue

            metadata = {
                "type": vehicle.get("type"),
                "direction": vehicle.get("direction"),
                "communication_mode": vehicle.get("communication_mode"),
                "last_sync": time.time(),
                "status": "verified"
                if vehicle.get("communication_mode") == "V2V"
                else "unverified",
            }

            if vehicle_id not in self._registry:
                self.register_vehicle(vehicle_id, metadata=metadata)
            else:
                self._registry[vehicle_id].update(metadata)
                if vehicle_id not in self._certificates:
                    self._issue_certificate(vehicle_id)

    def get_registered(self) -> List[Dict]:
        return [
            {"vehicle_id": vid, **meta}
            for vid, meta in sorted(self._registry.items())
        ]

    # Session & certificate helpers ------------------------------------
    def issue_session(self, vehicle_id: str) -> Dict:
        if vehicle_id not in self._registry:
            raise ValueError(f"Vehicle {vehicle_id} not registered")

        token = secrets.token_hex(16)
        session = {
            "vehicle_id": vehicle_id,
            "token": token,
            "issued_at": time.time(),
            "expires_in": 300,  # 5 minutes
        }
        self._sessions[token] = session
        return session

    def validate_session(self, token: str) -> bool:
        session = self._sessions.get(token)
        if not session:
            return False
        return (time.time() - session["issued_at"]) <= session["expires_in"]

    def _issue_certificate(self, vehicle_id: str) -> Dict:
        cert = {
            "vehicle_id": vehicle_id,
            "serial": secrets.token_hex(8),
            "issued_at": time.time(),
            "fingerprint": secrets.token_hex(16),
        }
        self._certificates[vehicle_id] = cert
        return cert

    # Messaging ---------------------------------------------------------
    def broadcast_v2v(
        self,
        sender_id: str,
        payload: Dict,
        *,
        recipients: Optional[Sequence[str]] = None,
        session_token: Optional[str] = None,
    ) -> Dict:
        if sender_id not in self._registry:
            raise ValueError(f"Sender {sender_id} not registered")

        if session_token and not self.validate_session(session_token):
            raise ValueError("Invalid or expired session token")

        if recipients:
            missing = [rid for rid in recipients if rid not in self._registry]
            if missing:
                raise ValueError(f"Unknown recipients: {', '.join(missing)}")

        record = {
            "timestamp": time.time(),
            "sender": sender_id,
            "recipients": list(recipients) if recipients else "broadcast",
            "payload": payload,
        }
        self._audit_log.append(record)
        self._audit_log[:] = self._audit_log[-200:]

        return {"status": "delivered", "record": record}

    def get_logs(self, limit: int = 50) -> List[Dict]:
        return list(self._audit_log[-limit:])

    def is_trusted(self, vehicle_id: str) -> bool:
        entry = self._registry.get(vehicle_id)
        return bool(entry and entry.get("status") == "verified")

