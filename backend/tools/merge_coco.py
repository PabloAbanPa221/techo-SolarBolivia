import json
import shutil
from pathlib import Path

dataset1 = Path("tarija_40_coco_v3")
dataset2 = Path("tarija_35_coco_v3")

out = Path("tarija_dataset_v3_final")
if out.exists():
    shutil.rmtree(out)

(out / "images").mkdir(parents=True, exist_ok=True)
(out / "annotations").mkdir(parents=True, exist_ok=True)

ann1 = json.load(open(dataset1 / "annotations" / "instances_default.json", encoding="utf-8"))
ann2 = json.load(open(dataset2 / "annotations" / "instances_default.json", encoding="utf-8"))

images = []
annotations = []
categories = ann1["categories"]

image_id = 1
annotation_id = 1


def resolve_image_path(dataset_root: Path, file_name: str) -> Path:
    candidates = [
        dataset_root / file_name,
        dataset_root / "images" / file_name,
        dataset_root / Path(file_name).name,
        dataset_root / "images" / Path(file_name).name,
    ]
    for c in candidates:
        if c.exists():
            return c
    raise FileNotFoundError(f"No se encontró la imagen para file_name='{file_name}' en dataset '{dataset_root}'")


def process_dataset(dataset_root: Path, ann: dict, prefix: str):
    global image_id, annotation_id

    anns_by_image = {}
    for a in ann["annotations"]:
        anns_by_image.setdefault(a["image_id"], []).append(a)

    for img in ann["images"]:
        old_id = img["id"]
        old_file_name = img["file_name"]

        src_path = resolve_image_path(dataset_root, old_file_name)

        # nombre único para evitar pisar archivos
        orig_name = Path(old_file_name).name
        new_file_name = f"{prefix}_{orig_name}"

        new_img = img.copy()
        new_img["id"] = image_id
        new_img["file_name"] = new_file_name

        dst_path = out / "images" / new_file_name
        shutil.copy(src_path, dst_path)

        images.append(new_img)

        for a in anns_by_image.get(old_id, []):
            new_ann = a.copy()
            new_ann["id"] = annotation_id
            new_ann["image_id"] = image_id
            annotations.append(new_ann)
            annotation_id += 1

        image_id += 1


process_dataset(dataset1, ann1, prefix="old40")
process_dataset(dataset2, ann2, prefix="new35")

merged = {
    "images": images,
    "annotations": annotations,
    "categories": categories,
}

with open(out / "annotations" / "instances_roofs.json", "w", encoding="utf-8") as f:
    json.dump(merged, f, ensure_ascii=False)

print("Dataset fusionado correctamente")
print("Total imágenes:", len(images))
print("Total anotaciones:", len(annotations))
print("Salida:", out.resolve())