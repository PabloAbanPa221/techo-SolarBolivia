import json
from pathlib import Path

ann_path = Path("tarija_dataset_v3_final/annotations/instances_roofs.json")
images_dir = Path("tarija_dataset_v3_final/images")

data = json.load(open(ann_path, encoding="utf-8"))

json_names = [img["file_name"] for img in data["images"]]
missing = []
present = 0

for name in json_names:
    p = images_dir / name
    if p.exists():
        present += 1
    else:
        missing.append(name)

print("imagenes en json:", len(json_names))
print("imagenes encontradas en carpeta:", present)
print("faltantes:", len(missing))

if missing:
    print("\nPrimeras faltantes:")
    for x in missing[:20]:
        print(" -", x)
else:
    print("\nTodo bien: todas las imágenes del COCO existen en /images")