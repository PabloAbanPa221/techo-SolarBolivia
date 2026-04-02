import os
import cv2
import json

IMAGES_DIR = "dataset_cvat_v3/JPEGImages"
MASKS_DIR = "dataset_cvat_v3/SegmentationClass"
OUT_FILE = "dataset_cvat_v3/cvat_polygons.json"

MIN_AREA = 40

data = {
    "version": "1.1",
    "shapes": []
}

image_names = sorted(os.listdir(IMAGES_DIR))

for img_id, name in enumerate(image_names):

    mask_path = os.path.join(MASKS_DIR, name)

    if not os.path.exists(mask_path):
        continue

    mask = cv2.imread(mask_path,0)

    mask = (mask > 0).astype("uint8")*255

    contours,_ = cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)

    for c in contours:

        if cv2.contourArea(c) < MIN_AREA:
            continue

        pts = c.reshape(-1,2)

        points = []

        for x,y in pts:
            points.append(float(x))
            points.append(float(y))

        data["shapes"].append({
            "type":"polygon",
            "label":"roof",
            "points":points,
            "frame":img_id
        })

print("polygons:",len(data["shapes"]))

with open(OUT_FILE,"w") as f:
    json.dump(data,f)

print("saved:",OUT_FILE)