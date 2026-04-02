import os
import cv2
import numpy as np

INPUT_DIR = "dataset_cvat_v3/SegmentationClass"
OUTPUT_DIR = "dataset_cvat_v3/SegmentationClass_fixed"

os.makedirs(OUTPUT_DIR, exist_ok=True)

for name in sorted(os.listdir(INPUT_DIR)):
    if not name.lower().endswith(".png"):
        continue

    path = os.path.join(INPUT_DIR, name)
    mask = cv2.imread(path, cv2.IMREAD_GRAYSCALE)

    if mask is None:
        print("No se pudo leer:", name)
        continue

    fixed = np.zeros_like(mask, dtype=np.uint8)
    fixed[mask > 0] = 1

    out_path = os.path.join(OUTPUT_DIR, name)
    cv2.imwrite(out_path, fixed)

    print("convertida:", name)

print("DONE")