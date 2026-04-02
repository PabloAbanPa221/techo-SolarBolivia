import os
import cv2
import numpy as np
from pathlib import Path
import random

PATCH = 512
STRIDE = 512

IMG_DIR = r"AerialImageDataset/train/images"
MASK_DIR = r"AerialImageDataset/train/gt"

OUT_IMG = r"inria_patches/images/train"
OUT_MASK = r"inria_patches/masks/train"

os.makedirs(OUT_IMG, exist_ok=True)
os.makedirs(OUT_MASK, exist_ok=True)

img_files = sorted(os.listdir(IMG_DIR))

count = 0

for fname in img_files:

    img_path = os.path.join(IMG_DIR, fname)
    mask_path = os.path.join(MASK_DIR, fname)

    img = cv2.imread(img_path)
    mask = cv2.imread(mask_path, cv2.IMREAD_GRAYSCALE)

    h, w = img.shape[:2]

    for y in range(0, h-PATCH, STRIDE):
        for x in range(0, w-PATCH, STRIDE):

            patch_img = img[y:y+PATCH, x:x+PATCH]
            patch_mask = mask[y:y+PATCH, x:x+PATCH]

            if np.mean(patch_mask) < 5:
                continue

            name = f"patch_{count:05d}.png"

            cv2.imwrite(os.path.join(OUT_IMG, name), patch_img)
            cv2.imwrite(os.path.join(OUT_MASK, name), patch_mask)

            count += 1

print("Total patches:", count)