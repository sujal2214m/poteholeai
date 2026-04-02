# 🚗 Vehicle Unit — Pothole Detection Simulation

A Python script that reads a dashcam video, detects potholes using YOLOv8,
attaches GPS coordinates, and sends each detection to the backend REST API in real-time.

---

## 📁 File Breakdown

```
ai-detection/
├── detect.py           ← Main script (requires YOLOv8 model)
├── demo_mode.py        ← Fake detections (no model needed — great for first run)
├── gps_simulator.py    ← Simulates GPS movement along a road
├── api_sender.py       ← Sends detection data to backend via HTTP POST
├── test_pipeline.py    ← Unit tests (no video or model required)
├── requirements.txt    ← Python packages to install
├── .env.example        ← Configuration template (copy to .env)
└── models/
    └── best.pt         ← (Place your trained YOLOv8 weights here)
```

---

## ⚙️ How Each Part Works

### `gps_simulator.py`
Simulates a vehicle moving at a set speed and heading.

- Uses the **Haversine formula** to convert km/h + heading into Δlat/Δlng per frame
- Adds **Gaussian noise (±3 m)** to mimic real GPS jitter
- Produces a new (lat, lng) pair for every video frame

When you have a real GPS module (NMEA serial / GPSd), replace `gps.next()` 
calls in `detect.py` with reads from your GPS device.

---

### `api_sender.py`
Sends a multipart HTTP POST to the backend whenever a pothole is detected.

**POST body:**
```
image      → cropped JPEG file
latitude   → float (e.g. 19.113642)
longitude  → float (e.g. 72.869701)
confidence → float 0.0–1.0 (e.g. 0.82)
timestamp  → ISO 8601 UTC string
```

**Features:**
- **Retry logic** — 3 attempts with 1s / 2s / 4s exponential back-off
- **Async mode** — runs in a background thread so detection never pauses
- **Stats** — tracks `sent` and `failed` counts for the session HUD

---

### `detect.py`
The main detection loop.

```
┌─────────────────────────────────────────────────────────┐
│ for each frame in video:                                │
│   lat, lng = gps.next()          ← advance GPS         │
│   results  = yolo(frame)         ← YOLOv8 inference    │
│   for each box in results:                              │
│     draw bounding box + label                           │
│     pick highest-confidence box                         │
│   if best_box AND time since last send ≥ throttle:      │
│     save cropped image to disk                          │
│     sender.send(image, lat, lng, confidence)            │
│   draw HUD + progress bar                               │
│   cv2.imshow(frame)                                     │
└─────────────────────────────────────────────────────────┘
```

**Throttle (default 3s):**  
Even if potholes appear in every frame, we only send one report every 3 seconds.
This prevents flooding the backend with hundreds of near-identical reports for the same pothole.

**Saved images:**
```
detections/
  full/frame_000123.jpg   ← Full annotated frame
  crop/frame_000123.jpg   ← Tight crop (sent to backend)
```

---

## 🚀 How to Run

### Step 1 — Create virtual environment

```powershell
cd "e:\AI PROJECT\ai-detection"
python -m venv venv
.\venv\Scripts\Activate.ps1
```

### Step 2 — Install dependencies

```powershell
pip install -r requirements.txt
```

> ⚠️ First install takes ~5 minutes (PyTorch is large).
> If you have an NVIDIA GPU, instead run:
> `pip install torch torchvision --index-url https://download.pytorch.org/whl/cu118`
> then `pip install ultralytics opencv-python requests`

### Step 3 — Add a test video

Place any road/dashcam footage in `ai-detection/` and rename it `test_road.mp4`.

**Free dashcam footage sources:**
- https://www.pexels.com/search/videos/road/ (free, no login)
- Any dashcam YouTube video downloaded via `yt-dlp`

Or use your webcam: set `VIDEO_SOURCE=0` in `.env`

### Step 4 — Copy config

```powershell
copy .env.example .env
```

Edit `.env` to point to your video and backend URL.

---

## ▶️ Run Options

### A) Demo mode (no model required) — START HERE

```powershell
python demo_mode.py --video test_road.mp4 --no-send
```

This runs fake detections through the full pipeline without needing the model or backend.
When you're ready to connect to the backend, remove `--no-send`.

---

### B) Full detection (requires trained model)

Place `best.pt` in `models/` (download from Colab training output), then:

```powershell
python detect.py --video test_road.mp4
```

#### CLI flags:
```
--video     path to video file, or 0 for webcam  [default: test_road.mp4]
--model     path to .pt weights                  [default: models/best.pt]
--api-url   backend base URL                     [default: http://localhost:5000]
--conf      confidence threshold 0-1             [default: 0.45]
--throttle  seconds between sends                [default: 3.0]
--out       detection image output dir           [default: detections/]
--no-send   disable API calls (dry run)
--no-display headless mode (no preview window)
```

#### Examples:
```powershell
# Dry run (no API calls, just see detections)
python detect.py --video test_road.mp4 --no-send

# Higher confidence threshold to reduce false positives
python detect.py --video test_road.mp4 --conf 0.6

# Connect to deployed backend on Render
python detect.py --video test_road.mp4 --api-url https://pothole-api.onrender.com

# Headless (no window) — useful on a Raspberry Pi or server
python detect.py --video test_road.mp4 --no-display
```

---

### C) Run unit tests

```powershell
python test_pipeline.py
```

No video or model needed. Tests GPS accuracy and API error handling.

---

## 🖥️ What You'll See on Screen

```
┌─────────────────────────────────────────────────────────────────┐
│ Frame : 342      FPS   : 24.7                                   │ ← HUD
│ GPS   : 19.113745, 72.870112                                    │
│ Det   : 3 total  Sent  : 3  Failed: 0                           │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                                                         │    │
│  │                [dashcam video playing]                  │    │
│  │                                                         │    │
│  │        ┌─────────────────┐                              │    │
│  │        │  pothole 78%    │  ← red bounding box          │    │
│  │        └─────────────────┘                              │    │
│  └─────────────────────────────────────────────────────────┘    │
│  ████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░       │ ← progress
└─────────────────────────────────────────────────────────────────┘
```

When a detection is sent:
- The entire frame flashes with a **green border** (visible feedback)
- Console logs: `🕳️  Pothole #3 | frame=342 | conf=0.78 | lat=19.113745 lng=72.870112`

---

## 🔁 POST Request Format

The backend receives a `multipart/form-data` POST at `POST /api/potholes`:

```http
POST /api/potholes HTTP/1.1
Content-Type: multipart/form-data; boundary=...

--boundary
Content-Disposition: form-data; name="image"; filename="frame_000342.jpg"
Content-Type: image/jpeg

<binary JPEG data>
--boundary
Content-Disposition: form-data; name="latitude"

19.113745
--boundary
Content-Disposition: form-data; name="longitude"

72.870112
--boundary
Content-Disposition: form-data; name="confidence"

0.782
--boundary
Content-Disposition: form-data; name="timestamp"

2024-06-15T08:42:17.123456+00:00
```

---

## 🛠️ Troubleshooting

| Problem | Fix |
|---------|-----|
| `Cannot open video source` | Check filename, path, or use `--video 0` for webcam |
| `Could not load model` | Place `best.pt` in `models/` or point `--model` to correct path |
| `Backend unreachable` | Start the backend first, or use `--no-send` for testing |
| `No module named ultralytics` | Activate venv and run `pip install ultralytics` |
| Very slow inference | Install CUDA-enabled PyTorch; or use ONNX export for CPU |
| Too many detections sent | Increase `--conf` (e.g. 0.6) or `--throttle` (e.g. 5.0) |

---

## 🔌 Connecting to a Real GPS Module

Replace the `gps.next()` call in `detect.py` with:

```python
import serial, pynmea2

ser = serial.Serial('/dev/ttyUSB0', 9600, timeout=1)
line = ser.readline().decode('ascii', errors='replace')
if line.startswith('$GPRMC') or line.startswith('$GPGGA'):
    msg = pynmea2.parse(line)
    lat, lng = float(msg.latitude), float(msg.longitude)
```

Install: `pip install pyserial pynmea2`

---

## 📦 Using a Pre-Trained Model (Before Training Your Own)

You can test with a COCO-pretrained model to see the pipeline working,
even though it isn't trained on potholes:

```python
# In detect.py, temporarily use:
model = YOLO("yolov8n.pt")   # downloads ~6MB automatically
# This detects general objects; potholes won't be recognized
# but you can verify the pipeline, GPS, API send all work correctly
```

Or try a community pothole model from Roboflow Universe:
https://universe.roboflow.com/search?q=pothole
