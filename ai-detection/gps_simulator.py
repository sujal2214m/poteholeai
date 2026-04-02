"""
gps_simulator.py
----------------
Simulates GPS coordinates as if a vehicle is driving along a road.

Strategy:
  - Start at a real-world origin (e.g., Mumbai suburb)
  - Each call advances latitude/longitude slightly (mimics ~30 km/h movement)
  - Adds tiny random noise to simulate real GPS jitter (±3 meters)
"""

import random
import math


class GPSSimulator:
    """
    Simulates a vehicle traveling along a straight road route.

    Args:
        start_lat  : Starting latitude  (default: Mumbai, Andheri)
        start_lng  : Starting longitude
        speed_kmh  : Simulated vehicle speed in km/h
        fps        : Frames-per-second of the video (used to calc distance per frame)
        heading_deg: Direction of travel in degrees (0 = North, 90 = East, etc.)
    """

    EARTH_RADIUS_KM = 6371.0

    def __init__(
        self,
        start_lat: float = 19.1136,
        start_lng: float = 72.8697,
        speed_kmh: float = 30.0,
        fps: float = 25.0,
        heading_deg: float = 90.0,   # travelling East by default
    ):
        self.lat = start_lat
        self.lng = start_lng
        self.speed_kmh = speed_kmh
        self.fps = fps
        self.heading_rad = math.radians(heading_deg)

        # Distance covered per frame in km
        self._km_per_frame = (speed_kmh / 3600.0) / fps

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def next(self) -> tuple[float, float]:
        """
        Advance the vehicle by one frame and return (latitude, longitude).
        Includes ±3 m Gaussian noise to simulate real GPS jitter.
        """
        self._advance()
        return self._jitter(self.lat), self._jitter(self.lng)

    def get(self) -> tuple[float, float]:
        """Return current position without advancing (read-only)."""
        return self.lat, self.lng

    def reset(self, lat: float, lng: float) -> None:
        """Teleport the vehicle to a new starting point."""
        self.lat = lat
        self.lng = lng

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _advance(self) -> None:
        """Move vehicle along the heading by one frame's worth of distance."""
        d = self._km_per_frame
        R = self.EARTH_RADIUS_KM

        lat_rad = math.radians(self.lat)

        # Haversine-based incremental movement
        delta_lat = (d / R) * math.cos(self.heading_rad)
        delta_lng = (d / (R * math.cos(lat_rad))) * math.sin(self.heading_rad)

        self.lat += math.degrees(delta_lat)
        self.lng += math.degrees(delta_lng)

    @staticmethod
    def _jitter(coord: float) -> float:
        """Add ±3 m of Gaussian noise (≈ 0.000027 degrees)."""
        return coord + random.gauss(0, 0.000027)


# ------------------------------------------------------------------
# Quick test – run: python gps_simulator.py
# ------------------------------------------------------------------
if __name__ == "__main__":
    gps = GPSSimulator(speed_kmh=40, fps=25, heading_deg=45)
    print("Simulating 10 GPS frames at 40 km/h heading NE:\n")
    for i in range(10):
        lat, lng = gps.next()
        print(f"  Frame {i+1:2d}: lat={lat:.7f}, lng={lng:.7f}")
