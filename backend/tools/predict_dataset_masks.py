import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT_DIR))

import os
import cv2
import numpy as np

from roof_api.onnx_engine import _get_session, _resolve_model_path, _softmax_2ch

# -------------------------------
# CONFIGURACION
# -------------------------------

IMAGES_DIR = "dts_roofs_tarija_v2/images"
OUTPUT_DIR = "dts_roofs_tarija_v2/pred_masks_v2"

MODEL_PATH = "roof_api/models/segformer_roof_v2.onnx"

THRESHOLD = 0.72  # mas estricto para dataset

os.makedirs(OUTPUT_DIR, exist_ok=True)

# -------------------------------
# cargar modelo ONNX
# -------------------------------

model_path = _resolve_model_path(MODEL_PATH)
sess = _get_session(model_path)
inp_name = sess.get_inputs()[0].name

# -------------------------------
# preprocesado
# -------------------------------

def preprocess(img):
    img = cv2.resize(img, (512, 512))

    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0

    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    rgb = (rgb - mean) / (std + 1e-9)

    x = np.transpose(rgb, (2, 0, 1))[None, ...]
    return x.astype(np.float32)

# -------------------------------
# loop dataset
# -------------------------------

images = sorted(os.listdir(IMAGES_DIR))
print("imagenes encontradas:", len(images))

for name in images:
    path = os.path.join(IMAGES_DIR, name)

    img = cv2.imread(path)
    if img is None:
        print("error leyendo", name)
        continue

    x = preprocess(img)

    logits = sess.run(None, {inp_name: x})[0]
    logits = logits[0]

    prob = _softmax_2ch(logits)

    mask = (prob > THRESHOLD).astype(np.uint8) * 255

    # limpieza ligera
    kernel = np.ones((3, 3), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)

    out_path = os.path.join(OUTPUT_DIR, name)
    cv2.imwrite(out_path, mask)

    print("pred:", name)

print("DONE")