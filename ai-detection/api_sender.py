"""
api_sender.py
-------------
Handles sending detected pothole data to the backend REST API.

Responsibilities:
  - Multipart POST with: image file, lat, lng, confidence, timestamp
  - Retry logic (3 attempts with exponential back-off)
  - Detailed logging so you can see what was sent and what the server replied
  - Async-compatible: uses a background thread so detection is never blocked
"""

import os
import time
import logging
import threading
import requests
from datetime import datetime, timezone
from pathlib import Path

logger = logging.getLogger(__name__)


class APISender:
    """
    Sends pothole reports to the backend API.

    Args:
        base_url    : Backend URL, e.g. "http://localhost:5000"
        endpoint    : Pothole creation endpoint (default: /api/potholes)
        auth_token  : Optional JWT bearer token if the endpoint requires auth
        max_retries : Number of retry attempts on failure
        timeout_sec : HTTP request timeout in seconds
        async_mode  : If True, sends in background thread (non-blocking)
    """

    def __init__(
        self,
        base_url: str = "http://localhost:5000",
        endpoint: str = "/api/potholes",
        auth_token: str | None = None,
        max_retries: int = 3,
        timeout_sec: int = 15,
        async_mode: bool = True,
    ):
        self.url = base_url.rstrip("/") + endpoint
        self.auth_token = auth_token
        self.max_retries = max_retries
        self.timeout_sec = timeout_sec
        self.async_mode = async_mode

        # Track how many were sent / failed this session
        self._sent = 0
        self._failed = 0

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def send(
        self,
        image_path: str,
        lat: float,
        lng: float,
        confidence: float,
        timestamp: datetime | None = None,
    ) -> None:
        """
        Send a pothole report.  If async_mode=True this returns immediately
        and the HTTP call runs in a daemon thread.

        Args:
            image_path : Absolute path to the JPEG image file
            lat        : GPS latitude
            lng        : GPS longitude
            confidence : Detection confidence score (0.0 – 1.0)
            timestamp  : UTC datetime of detection (defaults to now)
        """
        if timestamp is None:
            timestamp = datetime.now(timezone.utc)

        payload = dict(
            image_path=image_path,
            lat=lat,
            lng=lng,
            confidence=confidence,
            timestamp=timestamp.isoformat(),
        )

        if self.async_mode:
            t = threading.Thread(target=self._send_with_retry, kwargs=payload, daemon=True)
            t.start()
        else:
            self._send_with_retry(**payload)

    @property
    def stats(self) -> dict:
        return {"sent": self._sent, "failed": self._failed}

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _send_with_retry(
        self,
        image_path: str,
        lat: float,
        lng: float,
        confidence: float,
        timestamp: str,
    ) -> bool:
        """Attempt the POST request up to max_retries times."""

        headers = {}
        if self.auth_token:
            headers["Authorization"] = f"Bearer {self.auth_token}"

        for attempt in range(1, self.max_retries + 1):
            try:
                with open(image_path, "rb") as img_file:
                    files = {"image": (Path(image_path).name, img_file, "image/jpeg")}
                    data = {
                        "latitude": str(lat),
                        "longitude": str(lng),
                        "confidence": str(round(confidence, 4)),
                        "timestamp": timestamp,
                    }

                    response = requests.post(
                        self.url,
                        files=files,
                        data=data,
                        headers=headers,
                        timeout=self.timeout_sec,
                    )

                if response.status_code in (200, 201):
                    self._sent += 1
                    logger.info(
                        "✅ Sent [%d] | lat=%.6f lng=%.6f conf=%.2f | HTTP %d",
                        self._sent, lat, lng, confidence, response.status_code,
                    )
                    return True
                else:
                    logger.warning(
                        "⚠️  Server returned HTTP %d | body: %s",
                        response.status_code, response.text[:200],
                    )

            except requests.exceptions.ConnectionError:
                logger.warning("🔌 Backend unreachable (attempt %d/%d)", attempt, self.max_retries)
            except requests.exceptions.Timeout:
                logger.warning("⏱️  Request timed out (attempt %d/%d)", attempt, self.max_retries)
            except FileNotFoundError:
                logger.error("❌ Image file not found: %s", image_path)
                return False  # No point retrying
            except Exception as exc:
                logger.error("❌ Unexpected error: %s", exc)

            if attempt < self.max_retries:
                sleep_sec = 2 ** (attempt - 1)   # 1s, 2s, 4s back-off
                logger.info("   Retrying in %ds…", sleep_sec)
                time.sleep(sleep_sec)

        self._failed += 1
        logger.error("❌ Failed to send after %d attempts", self.max_retries)
        return False


# ------------------------------------------------------------------
# Quick test – run: python api_sender.py
# ------------------------------------------------------------------
if __name__ == "__main__":
    import tempfile, struct
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    # Create a tiny fake JPEG so the file open() doesn't fail
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as f:
        # Minimal valid JPEG bytes (SOI + EOI markers)
        f.write(b"\xff\xd8\xff\xe0" + b"\x00" * 14 + b"\xff\xd9")
        tmp = f.name

    sender = APISender(base_url="http://localhost:5000", async_mode=False)
    sender.send(image_path=tmp, lat=19.1136, lng=72.8697, confidence=0.82)
    print("Stats:", sender.stats)
    os.unlink(tmp)
