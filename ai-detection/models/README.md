# models/

Place your trained YOLOv8 weights file here.

## How to get best.pt

### Option A — Train on Google Colab (recommended)
1. Open `train/pothole_train.ipynb` in Google Colab
2. Run all cells (uses T4 GPU, ~2 hours for 100 epochs)
3. At the end, the notebook downloads `best.pt` to your computer
4. Copy `best.pt` into this folder

### Option B — Download a community model
1. Visit https://universe.roboflow.com/search?q=pothole
2. Find a model with mAP50 > 0.70
3. Export as YOLOv8 format → download weights

### Option C — Use YOLOv8 default weights (for pipeline testing only)
The script will auto-download `yolov8n.pt` from Ultralytics if the path doesn't exist.
This model is trained on COCO (80 general classes) and won't detect potholes,
but it lets you verify the full pipeline works before your model is ready.

## Expected structure after training:
```
models/
  best.pt      ← 6 MB (YOLOv8n) — place this here
  last.pt      ← optional: last epoch weights (larger, usually worse)
```
