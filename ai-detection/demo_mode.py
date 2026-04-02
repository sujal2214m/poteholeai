"""
demo_mode.py
------------
Runs the vehicle simulation WITHOUT a real YOLOv8 model.

Use this when:
  - You haven't trained/downloaded a model yet
  - You want to test the full pipeline (GPS → save image → POST to backend)
    without needing GPU / ultralytics installed
  - Demonstrating the system to others quickly

How fake detections work:
  - Every N frames (default: every 75 frames ≈ 3 seconds at 25 fps)
    we randomly decide whether a "pothole" was detected
  - We draw a fake bounding box on screen
  - We go through the exact same save → POST path as detect.py

Usage:
  python demo_mode.py
  python demo_mode.py --video road.mp4 --api-url http://localhost:5000
  python demo_mode.py --no-send          # skip backend calls
"""

from __future__ import annotations

import argparse
import logging
import os
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import cv2

from gps_simulator import GPSSimulator
from api_sender import APISender

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("demo_mode")

OUTPUT_DIR = Path("detections")

# Fake confidence generator: slightly randomised around 0.75
def fake_confidence() -> float:
    return round(random.uniform(0.60, 0.92), 3)


def demo_loop(
    video_source,
    api_url: str,
    detect_every_n: int,
    do_send: bool,
    do_display: bool,
) -> None:

    try:
        src = int(video_source)
    except (ValueError, TypeError):
        src = str(video_source)

    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video source: {video_source}")

    fps          = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or -1
    gps          = GPSSimulator(fps=fps)
    sender       = APISender(base_url=api_url, async_mode=True) if do_send else None

    frame_no         = 0
    total_detections = 0
    last_sent        = 0.0

    (OUTPUT_DIR / "full").mkdir(parents=True, exist_ok=True)
    (OUTPUT_DIR / "crop").mkdir(parents=True, exist_ok=True)

    logger.info("🎬 Demo mode started (fake detections every ~%d frames). Press Q to quit.", detect_every_n)

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        frame_no += 1
        lat, lng = gps.next()
        h, w     = frame.shape[:2]
        now      = time.time()

        # ── Decide whether to fake a detection this frame ─────────────────
        should_detect = (frame_no % detect_every_n == 0) and random.random() > 0.3

        if should_detect and (now - last_sent) >= 1.5:
            total_detections += 1
            conf = fake_confidence()

            # Generate a plausible bounding box in the lower-centre of frame
            # (roads are usually in the lower half of dashcam footage)
            bx  = random.randint(w // 4, w * 3 // 4)
            by  = random.randint(h // 2, h * 3 // 4)
            bw  = random.randint(80, 200)
            bh  = random.randint(50, 120)
            x1, y1 = max(0, bx - bw // 2), max(0, by - bh // 2)
            x2, y2 = min(w, bx + bw // 2), min(h, by + bh // 2)

            # Draw on frame
            cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 80, 255), 2)
            cv2.putText(frame, f"pothole {conf:.0%}", (x1, y1 - 8),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 80, 255), 2, cv2.LINE_AA)
            # Green border flash
            cv2.rectangle(frame, (0, 0), (w-1, h-1), (0, 255, 0), 6)

            # Save images
            name = f"frame_{frame_no:06d}.jpg"
            cv2.imwrite(str(OUTPUT_DIR / "full" / name), frame)
            PAD  = 30
            crop = frame[max(0, y1-PAD):min(h, y2+PAD), max(0, x1-PAD):min(w, x2+PAD)]
            crop_path = str(OUTPUT_DIR / "crop" / name)
            cv2.imwrite(crop_path, crop)

            logger.info(
                "🕳️  DEMO Pothole #%d | frame=%d conf=%.2f lat=%.6f lng=%.6f",
                total_detections, frame_no, conf, lat, lng,
            )

            if do_send and sender:
                sender.send(
                    image_path=crop_path,
                    lat=lat, lng=lng,
                    confidence=conf,
                    timestamp=datetime.now(timezone.utc),
                )

            last_sent = now

        # ── HUD ──────────────────────────────────────────────────────────
        lines = [
            "[ DEMO MODE — No real model ]",
            f"Frame: {frame_no}  GPS: {lat:.5f}, {lng:.5f}",
            f"Detections: {total_detections}",
        ]
        if sender:
            lines.append(f"Sent: {sender.stats['sent']}  Failed: {sender.stats['failed']}")

        for i, ln in enumerate(lines):
            cv2.putText(frame, ln, (10, 25 + i * 22),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 180), 1, cv2.LINE_AA)

        # Progress bar
        if total_frames > 0:
            bar_w = int(w * frame_no / total_frames)
            cv2.rectangle(frame, (0, h-6), (bar_w, h), (0, 255, 120), -1)

        if do_display:
            cv2.imshow("🎬 Pothole Detection — DEMO MODE", frame)
            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), 27):
                break

    cap.release()
    if do_display:
        cv2.destroyAllWindows()

    print("\n" + "=" * 55)
    print("  Demo session complete")
    print(f"  Frames: {frame_no} | Detections: {total_detections}")
    if sender:
        print(f"  Sent: {sender.stats['sent']} | Failed: {sender.stats['failed']}")
    print("=" * 55)


def parse_args():
    p = argparse.ArgumentParser(description="Pothole demo mode (no model required)")
    p.add_argument("--video",          default="test_road.mp4", help="Video path or 0 for webcam")
    p.add_argument("--api-url",        default="http://localhost:5000")
    p.add_argument("--detect-every",   default=75, type=int,    help="Fake a detection every N frames")
    p.add_argument("--no-send",        action="store_true")
    p.add_argument("--no-display",     action="store_true")
    return p.parse_args()


if __name__ == "__main__":
    args = parse_args()
    demo_loop(
        video_source   = args.video,
        api_url        = args.api_url,
        detect_every_n = args.detect_every,
        do_send        = not args.no_send,
        do_display     = not args.no_display,
    )
