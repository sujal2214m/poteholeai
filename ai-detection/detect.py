"""
detect.py
---------
Main vehicle unit simulation script.

What it does:
  1. Reads a dashcam video file (or live webcam) frame by frame
  2. Runs each frame through YOLOv8 for pothole detection
  3. When a confident detection occurs:
       a. Draws bounding boxes on the frame (display only)
       b. Saves a cropped + context image to disk
       c. Asks GPSSimulator for current coordinates
       d. Sends everything to the backend via APISender
  4. Displays a live preview window (press Q to quit)

Usage:
  python detect.py                          # uses settings from config.py / .env
  python detect.py --video road.mp4         # explicit video path
  python detect.py --video 0                # webcam (device index 0)
  python detect.py --no-send                # run detection only, skip API calls
  python detect.py --no-display             # headless mode (server / CI)
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import cv2

# ---------------------------------------------------------------------------
# Inline config  (override with CLI flags or environment variables)
# ---------------------------------------------------------------------------
DEFAULT_VIDEO      = os.getenv("VIDEO_SOURCE", "test_road.mp4")
DEFAULT_MODEL      = os.getenv("MODEL_PATH",   "models/best.pt")
DEFAULT_API_URL    = os.getenv("API_URL",       "http://localhost:5000")
DEFAULT_CONF_THRESH = float(os.getenv("CONF_THRESH", "0.45"))
DEFAULT_THROTTLE_S  = float(os.getenv("THROTTLE_S",  "3.0"))   # min seconds between sends
OUTPUT_DIR          = Path(os.getenv("OUTPUT_DIR", "detections"))
LOG_LEVEL           = os.getenv("LOG_LEVEL", "INFO")

# ---------------------------------------------------------------------------
# Logging setup  (must happen before importing our modules)
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("detect")

# ---------------------------------------------------------------------------
# Lazy imports  (give a friendly error if packages are missing)
# ---------------------------------------------------------------------------
try:
    from ultralytics import YOLO
except ImportError:
    sys.exit("❌ ultralytics not installed. Run: pip install ultralytics")

from gps_simulator import GPSSimulator
from api_sender import APISender


# ===========================================================================
# Helper: overlay a semi-transparent HUD on the frame
# ===========================================================================
def draw_hud(
    frame,
    frame_no: int,
    fps_actual: float,
    lat: float,
    lng: float,
    detections: int,
    sent: int,
    failed: int,
) -> None:
    """Render a dark glass-effect HUD in the top-left corner."""
    lines = [
        f"Frame : {frame_no}",
        f"FPS   : {fps_actual:.1f}",
        f"GPS   : {lat:.6f}, {lng:.6f}",
        f"Det   : {detections} total",
        f"Sent  : {sent}  Failed: {failed}",
    ]

    x0, y0 = 10, 10
    pad = 8
    line_h = 22
    box_h = pad * 2 + line_h * len(lines)
    box_w = 340

    # Semi-transparent background
    overlay = frame.copy()
    cv2.rectangle(overlay, (x0, y0), (x0 + box_w, y0 + box_h), (0, 0, 0), -1)
    cv2.addWeighted(overlay, 0.5, frame, 0.5, 0, frame)

    for i, line in enumerate(lines):
        cv2.putText(
            frame, line,
            (x0 + pad, y0 + pad + (i + 1) * line_h - 4),
            cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 180), 1, cv2.LINE_AA,
        )


# ===========================================================================
# Helper: save detection image (full frame + side-by-side crop)
# ===========================================================================
def save_detection_image(
    frame,
    x1: int, y1: int, x2: int, y2: int,
    frame_no: int,
    output_dir: Path,
) -> str:
    """
    Save two images:
      1. Full annotated frame  →  detections/full/frame_XXXXX.jpg
      2. Cropped region        →  detections/crop/frame_XXXXX.jpg

    Returns the path of the cropped image (sent to backend).
    """
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "full").mkdir(exist_ok=True)
    (output_dir / "crop").mkdir(exist_ok=True)

    name = f"frame_{frame_no:06d}.jpg"

    # Save full annotated frame
    full_path = output_dir / "full" / name
    cv2.imwrite(str(full_path), frame)

    # Crop with 30px context padding so the pothole isn't edge-clipped
    PAD = 30
    h, w = frame.shape[:2]
    crop = frame[
        max(0, y1 - PAD) : min(h, y2 + PAD),
        max(0, x1 - PAD) : min(w, x2 + PAD),
    ]
    crop_path = output_dir / "crop" / name
    cv2.imwrite(str(crop_path), crop)

    return str(crop_path)


# ===========================================================================
# Core detection loop
# ===========================================================================
def run_detection(
    video_source,
    model_path: str,
    api_url: str,
    conf_thresh: float,
    throttle_s: float,
    do_send: bool,
    do_display: bool,
    output_dir: Path,
) -> None:

    # ── Load YOLOv8 model ──────────────────────────────────────────────────
    logger.info("Loading YOLOv8 model from: %s", model_path)
    try:
        model = YOLO(model_path)
    except Exception as e:
        sys.exit(f"❌ Could not load model: {e}")

    # Check if model has 'pothole' in its class names
    class_names = model.names  # dict {0: 'pothole', …}
    logger.info("Model classes: %s", class_names)

    # ── Open video source ──────────────────────────────────────────────────
    try:
        src = int(video_source)  # webcam index if numeric string
    except (ValueError, TypeError):
        src = str(video_source)

    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        sys.exit(f"❌ Cannot open video source: {video_source}")

    video_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or -1
    logger.info("Video FPS=%.1f  Total frames=%s", video_fps, total_frames if total_frames > 0 else "∞")

    # ── Initialise helpers ─────────────────────────────────────────────────
    gps = GPSSimulator(fps=video_fps, speed_kmh=30, heading_deg=90)
    sender = APISender(base_url=api_url, async_mode=True) if do_send else None

    # ── State variables ────────────────────────────────────────────────────
    frame_no         = 0
    total_detections = 0
    last_sent_time   = 0.0
    fps_timer        = time.time()
    fps_display      = 0.0

    logger.info("🚗  Starting detection. Press Q to quit.")
    print("-" * 60)

    # ══════════════════════════════════════════════════════════════════════
    # Main frame loop
    # ══════════════════════════════════════════════════════════════════════
    while True:
        ret, frame = cap.read()
        if not ret:
            logger.info("📹 Video stream ended (frame %d).", frame_no)
            break

        frame_no += 1
        lat, lng = gps.next()   # advance GPS by one frame

        # ── YOLOv8 inference ──────────────────────────────────────────────
        results = model(frame, verbose=False, conf=conf_thresh)[0]

        now = time.time()
        best_conf  = 0.0
        best_box   = None

        for box in results.boxes:
            conf       = float(box.conf[0])
            class_id   = int(box.cls[0])
            label      = class_names.get(class_id, f"cls{class_id}")

            x1, y1, x2, y2 = map(int, box.xyxy[0])

            # Draw bounding box on display frame
            color = (0, 80, 255)   # BGR red-ish
            cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
            cv2.putText(
                frame, f"{label} {conf:.0%}",
                (x1, y1 - 8),
                cv2.FONT_HERSHEY_SIMPLEX, 0.65, color, 2, cv2.LINE_AA,
            )

            # Track highest-confidence detection this frame
            if conf > best_conf:
                best_conf = conf
                best_box  = (x1, y1, x2, y2)

        # ── Throttled send: only send once every throttle_s seconds ───────
        if best_box and (now - last_sent_time) >= throttle_s:
            total_detections += 1
            x1, y1, x2, y2 = best_box

            # Flash a green border so you can see a detection was captured
            cv2.rectangle(frame, (0, 0), (frame.shape[1]-1, frame.shape[0]-1), (0, 255, 0), 6)

            # Save images to disk
            img_path = save_detection_image(frame, x1, y1, x2, y2, frame_no, output_dir)

            ts = datetime.now(timezone.utc)
            logger.info(
                "🕳️  Pothole #%d | frame=%d | conf=%.2f | lat=%.6f lng=%.6f | img=%s",
                total_detections, frame_no, best_conf, lat, lng, Path(img_path).name,
            )

            # Send to backend
            if do_send and sender:
                sender.send(
                    image_path=img_path,
                    lat=lat,
                    lng=lng,
                    confidence=best_conf,
                    timestamp=ts,
                )

            last_sent_time = now

        # ── FPS counter (updated every second) ───────────────────────────
        if now - fps_timer >= 1.0:
            fps_display = frame_no / (now - (fps_timer - 1.0))  # rough rolling fps
            fps_timer   = now

        # ── HUD overlay ──────────────────────────────────────────────────
        s = sender.stats if sender else {"sent": 0, "failed": 0}
        draw_hud(frame, frame_no, fps_display, lat, lng, total_detections, s["sent"], s["failed"])

        # ── Optional progress bar at bottom ──────────────────────────────
        if total_frames > 0:
            progress = frame_no / total_frames
            bar_w = int(frame.shape[1] * progress)
            cv2.rectangle(frame, (0, frame.shape[0]-6), (bar_w, frame.shape[0]), (0, 255, 120), -1)

        # ── Display ───────────────────────────────────────────────────────
        if do_display:
            cv2.imshow("🚗 Pothole Detection — Vehicle Unit Simulation", frame)
            key = cv2.waitKey(1) & 0xFF
            if key == ord("q") or key == 27:  # Q or ESC
                logger.info("User requested quit.")
                break

    # ── Cleanup ───────────────────────────────────────────────────────────
    cap.release()
    if do_display:
        cv2.destroyAllWindows()

    # ── Final summary ─────────────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("  📊  Session Summary")
    print("=" * 60)
    print(f"  Frames processed : {frame_no}")
    print(f"  Potholes detected: {total_detections}")
    if sender:
        print(f"  Reports sent     : {sender.stats['sent']}")
        print(f"  Send failures    : {sender.stats['failed']}")
    print(f"  Saved images at  : {output_dir.resolve()}")
    print("=" * 60)


# ===========================================================================
# CLI entry point
# ===========================================================================
def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Pothole Vehicle Unit Simulation",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python detect.py
  python detect.py --video road.mp4
  python detect.py --video 0 --conf 0.5
  python detect.py --video road.mp4 --no-send --no-display
        """,
    )
    parser.add_argument("--video",      default=DEFAULT_VIDEO,        help="Video file path or webcam index (0, 1, …)")
    parser.add_argument("--model",      default=DEFAULT_MODEL,        help="Path to YOLOv8 .pt weights file")
    parser.add_argument("--api-url",    default=DEFAULT_API_URL,      help="Backend base URL")
    parser.add_argument("--conf",       default=DEFAULT_CONF_THRESH,  type=float, help="Confidence threshold (0–1)")
    parser.add_argument("--throttle",   default=DEFAULT_THROTTLE_S,   type=float, help="Min seconds between API sends")
    parser.add_argument("--out",        default=str(OUTPUT_DIR),      help="Directory to save detection images")
    parser.add_argument("--no-send",    action="store_true",          help="Disable backend API calls")
    parser.add_argument("--no-display", action="store_true",          help="Headless mode (no preview window)")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    run_detection(
        video_source = args.video,
        model_path   = args.model,
        api_url      = args.api_url,
        conf_thresh  = args.conf,
        throttle_s   = args.throttle,
        do_send      = not args.no_send,
        do_display   = not args.no_display,
        output_dir   = Path(args.out),
    )
