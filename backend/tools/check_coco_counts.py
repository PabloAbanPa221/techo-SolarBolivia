import json
from pathlib import Path

ann_path = Path("tarija_dataset_v3_final/annotations/instances_roofs.json")
data = json.load(open(ann_path, encoding="utf-8"))

print("imagenes en json:", len(data["images"]))
print("anotaciones en json:", len(data["annotations"]))
print("categorias:", [c["name"] for c in data["categories"]])