"""
test_pipeline.py
----------------
Unit tests for the GPS simulator and API sender.
No model or video file needed.

Run: python test_pipeline.py
"""

import os
import sys
import math
import tempfile
import unittest

# ── GPS Simulator tests ────────────────────────────────────────────────────
class TestGPSSimulator(unittest.TestCase):

    def setUp(self):
        from gps_simulator import GPSSimulator
        self.GPSSimulator = GPSSimulator

    def test_initial_position(self):
        gps = self.GPSSimulator(start_lat=19.1136, start_lng=72.8697)
        lat, lng = gps.get()
        self.assertAlmostEqual(lat, 19.1136, places=4)
        self.assertAlmostEqual(lng, 72.8697, places=4)

    def test_advances_eastward(self):
        """Heading 90° (east) should increase longitude."""
        gps = self.GPSSimulator(start_lat=0.0, start_lng=0.0, heading_deg=90,
                                 speed_kmh=100, fps=1)
        for _ in range(10):
            gps.next()
        _, lng = gps.get()
        self.assertGreater(lng, 0.0, "Longitude should increase when heading east")

    def test_advances_northward(self):
        """Heading 0° (north) should increase latitude."""
        gps = self.GPSSimulator(start_lat=0.0, start_lng=0.0, heading_deg=0,
                                 speed_kmh=100, fps=1)
        for _ in range(10):
            gps.next()
        lat, _ = gps.get()
        self.assertGreater(lat, 0.0, "Latitude should increase when heading north")

    def test_jitter_within_reasonable_range(self):
        """GPS jitter should be within ±10 metres (≈ 0.0001 degrees)."""
        gps = self.GPSSimulator()
        for _ in range(100):
            lat, lng = gps.next()
            self.assertAlmostEqual(lat, gps.lat, delta=0.0002)
            self.assertAlmostEqual(lng, gps.lng, delta=0.0002)

    def test_reset(self):
        gps = self.GPSSimulator()
        gps.next()
        gps.reset(10.0, 20.0)
        lat, lng = gps.get()
        self.assertAlmostEqual(lat, 10.0, places=4)
        self.assertAlmostEqual(lng, 20.0, places=4)


# ── API Sender tests ───────────────────────────────────────────────────────
class TestAPISender(unittest.TestCase):

    def setUp(self):
        from api_sender import APISender
        self.APISender = APISender

    def _make_fake_jpeg(self) -> str:
        """Create a minimal valid JPEG file and return its path."""
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as f:
            f.write(b"\xff\xd8\xff\xe0" + b"\x00" * 14 + b"\xff\xd9")
            return f.name

    def test_file_not_found_does_not_raise(self):
        """A missing image should log an error but not crash."""
        sender = self.APISender(
            base_url="http://localhost:5000",
            async_mode=False,
            max_retries=1,
            timeout_sec=1,
        )
        # Should return False, not raise
        result = sender._send_with_retry(
            image_path="/nonexistent/path/image.jpg",
            lat=0.0, lng=0.0,
            confidence=0.9,
            timestamp="2024-01-01T00:00:00+00:00",
        )
        self.assertFalse(result)

    def test_connection_error_increments_failed(self):
        """When the backend is unreachable, failed counter should go up."""
        sender = self.APISender(
            base_url="http://127.0.0.1:19999",  # nothing listening here
            async_mode=False,
            max_retries=1,
            timeout_sec=1,
        )
        img = self._make_fake_jpeg()
        try:
            sender.send(image_path=img, lat=0.0, lng=0.0, confidence=0.8)
            self.assertEqual(sender.stats["failed"], 1)
        finally:
            os.unlink(img)

    def test_stats_initial(self):
        sender = self.APISender()
        self.assertEqual(sender.stats, {"sent": 0, "failed": 0})


# ── Run ────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("Running pipeline unit tests…\n")
    unittest.main(verbosity=2)
