import os
import random
import shutil
from pathlib import Path

random.seed(42)

SRC_IMG = Path("inria_patches/images/train")
SRC_MASK = Path("inria_patches/masks/train")

OUT_IMG_TRAIN = Path("inria_small/images/train")
OUT_IMG_VAL = Path("inria_small/images/val")
OUT_MASK_TRAIN = Path("inria_small/masks/train")
OUT_MASK_VAL = Path("inria_small/masks/val")

for p in [OUT_IMG_TRAIN, OUT_IMG_VAL, OUT_MASK_TRAIN, OUT_MASK_VAL]:
    p.mkdir(parents=True, exist_ok=True)

files = sorted([f.name for f in SRC_IMG.glob("*.png")])

# barajar
random.shuffle(files)

train_n = 1200
val_n = 200

selected = files[: train_n + val_n]
train_files = selected[:train_n]
val_files = selected[train_n:train_n + val_n]

def copy_split(file_list, out_img_dir, out_mask_dir):
    for name in file_list:
        shutil.copy2(SRC_IMG / name, out_img_dir / name)
        shutil.copy2(SRC_MASK / name, out_mask_dir / name)

copy_split(train_files, OUT_IMG_TRAIN, OUT_MASK_TRAIN)
copy_split(val_files, OUT_IMG_VAL, OUT_MASK_VAL)

print("train:", len(train_files))
print("val:", len(val_files))
print("listo en carpeta: inria_small")