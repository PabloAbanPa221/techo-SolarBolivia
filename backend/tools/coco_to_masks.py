import json
import numpy as np
import cv2
from pathlib import Path
from tqdm import tqdm

dataset = Path("tarija_dataset_v3_final")

images_dir = dataset / "images"
ann_path = dataset / "annotations" / "instances_roofs.json"

out_masks = dataset / "masks"
out_masks.mkdir(exist_ok=True)

data = json.load(open(ann_path, encoding="utf-8"))

# indexar anotaciones por imagen
anns_by_img = {}
for ann in data["annotations"]:
    anns_by_img.setdefault(ann["image_id"], []).append(ann)

print("Generando máscaras...")

for img in tqdm(data["images"]):

    img_name = img["file_name"]
    img_path = images_dir / img_name

    image = cv2.imread(str(img_path))
    h, w = image.shape[:2]

    mask = np.zeros((h, w), dtype=np.uint8)

    for ann in anns_by_img.get(img["id"], []):

        for seg in ann["segmentation"]:
            poly = np.array(seg).reshape(-1,2).astype(np.int32)

            cv2.fillPoly(mask, [poly], 1)

    mask_name = Path(img_name).stem + ".png"
    cv2.imwrite(str(out_masks / mask_name), mask)

print("Máscaras generadas en:", out_masks)