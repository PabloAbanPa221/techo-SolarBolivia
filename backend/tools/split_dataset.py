import random
import shutil
from pathlib import Path

dataset = Path("tarija_dataset_v3_final")

images = dataset / "images"
masks = dataset / "masks"

out = Path("dataset_segformer_tarija_v1")

splits = {
    "train": 0.7,
    "val": 0.2,
    "test": 0.1
}

# crear carpetas
for s in splits:
    (out / "images" / s).mkdir(parents=True, exist_ok=True)
    (out / "masks" / s).mkdir(parents=True, exist_ok=True)

files = list(images.glob("*.png"))

random.shuffle(files)

n = len(files)

train_end = int(n * splits["train"])
val_end = train_end + int(n * splits["val"])

train_files = files[:train_end]
val_files = files[train_end:val_end]
test_files = files[val_end:]

def copy_files(file_list, split):

    for img_path in file_list:

        name = img_path.name

        mask_path = masks / name

        shutil.copy(img_path, out / "images" / split / name)
        shutil.copy(mask_path, out / "masks" / split / name)

copy_files(train_files, "train")
copy_files(val_files, "val")
copy_files(test_files, "test")

print("Dataset dividido:")
print("train:", len(train_files))
print("val:", len(val_files))
print("test:", len(test_files))