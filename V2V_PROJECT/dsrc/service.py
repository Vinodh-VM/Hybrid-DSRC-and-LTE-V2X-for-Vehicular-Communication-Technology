from datetime import datetime
from typing import Dict, List, Optional, Sequence

from .protocol import DSRCProtocol


class DSRCService:
    """Facade that couples DSRCProtocol with the running simulation."""

    def __init__(self, simulation_engine, protocol: Optional[DSRCProtocol] = None) -> None:
        self.simulation_engine = simulation_engine
        self.protocol = protocol or DSRCProtocol()
        self.last_messages: Dict[str, Dict] = {}
        self.handshake_recorded: set[str] = set()

    # Sync helpers ------------------------------------------------------
    def sync_from_simulation(self) -> None:
        state = self.simulation_engine.get_state()
        vehicles = state.get("vehicles", []) if isinstance(state, dict) else []
        self.protocol.sync_from_simulation(vehicles)

        for vehicle in vehicles:
            vid = vehicle.get("id")
            trusted = bool(vid and self.protocol.is_trusted(vid))
            vehicle["dsrc_trusted"] = trusted
            vehicle["dsrc_last_message"] = (
                self.last_messages.get(vid) if vid in self.last_messages else None
            )

            if trusted and vid and vid not in self.handshake_recorded:
                payload = {
                    "type": "dsrc_handshake",
                    "detail": "Automatic DSRC verification successful.",
                    "timestamp": datetime.utcnow().isoformat(),
                }
                self.protocol.broadcast_v2v(vid, payload)
                self._record_message(vid, payload)
                self.handshake_recorded.add(vid)

    def list_registered(self) -> List[Dict]:
        self.sync_from_simulation()
        return self.protocol.get_registered()

    # Vehicle management ------------------------------------------------
    def register_vehicle(self, vehicle_id: str, metadata: Optional[Dict] = None) -> Dict:
        result = self.protocol.register_vehicle(vehicle_id, metadata=metadata)
        self.sync_from_simulation()
        return result

    def issue_session(self, vehicle_id: str) -> Dict:
        return self.protocol.issue_session(vehicle_id)

    # Messaging ---------------------------------------------------------
    def broadcast_v2v(
        self,
        sender_id: str,
        payload: Dict,
        *,
        recipients: Optional[Sequence[str]] = None,
        session_token: Optional[str] = None,
        auto_record: bool = True,
    ) -> Dict:
        payload_with_meta = dict(payload or {})
        payload_with_meta.setdefault("timestamp", datetime.utcnow().isoformat())

        result = self.protocol.broadcast_v2v(
            sender_id,
            payload_with_meta,
            recipients=recipients,
            session_token=session_token,
        )
        record = result.get("record", {})
        if auto_record:
            self._record_message(
                sender_id,
                payload_with_meta,
                record.get("recipients"),
            )
        return result

    def _record_message(
        self,
        sender_id: str,
        payload: Dict,
        recipients: Optional[Sequence[str]] = None,
    ) -> None:
        message_record = dict(payload)
        message_record["sender"] = sender_id
        message_record["recipients"] = recipients or "broadcast"
        message_record.setdefault("role", "sender")

        self.last_messages[sender_id] = message_record

        sim_vehicles = getattr(self.simulation_engine, "vehicles", [])
        for vehicle in sim_vehicles:
            if vehicle.get("id") == sender_id:
                vehicle["dsrc_last_message"] = message_record

        if isinstance(recipients, (list, tuple)):
            for rid in recipients:
                for vehicle in sim_vehicles:
                    if vehicle.get("id") == rid:
                        recipient_record = dict(message_record)
                        recipient_record["role"] = "recipient"
                        self.last_messages[rid] = recipient_record
                        vehicle["dsrc_last_message"] = recipient_record
                        break

        audience = recipients or "broadcast"
        if isinstance(audience, list):
            audience_desc = ", ".join(audience) if audience else "broadcast"
        else:
            audience_desc = str(audience)

        message = (
            f"Secure V2V message from {sender_id} to {audience_desc} | "
            f"payload: {payload.get('type') or 'custom'}"
        )
        try:
            self.simulation_engine.add_event(
                "dsrc_v2v",
                message,
                payload=payload,
                sender=sender_id,
                recipients=recipients or "broadcast",
            )
        except Exception:
            pass

    def get_logs(self, limit: int = 50) -> List[Dict]:
        return self.protocol.get_logs(limit=limit)

