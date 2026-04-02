import os
import cv2
import numpy as np
import onnxruntime as ort

def load_session(model_path: str):
    providers = ["CPUExecutionProvider"]
    # Si algún día usas GPU: ["CUDAExecutionProvider", "CPUExecutionProvider"]
    return ort.InferenceSession(model_path, providers=providers)

def preprocess_rgb(image_bgr: np.ndarray) -> np.ndarray:
    # BGR -> RGB, [0,1], CHW float32
    rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
    x = rgb.astype(np.float32) / 255.0
    x = np.transpose(x, (2, 0, 1))  # CHW
    x = np.expand_dims(x, 0)        # NCHW
    return x

def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))

def predict_mask(session: ort.InferenceSession, image_bgr_512: np.ndarray, thresh: float = 0.5) -> np.ndarray:
    x = preprocess_rgb(image_bgr_512)
    inp_name = session.get_inputs()[0].name
    out = session.run(None, {inp_name: x})[0]   # logits [1,2,128,128] o [1,2,512,512]
    logits = out[0]  # [2,h,w]
    # Tomamos canal "roof" (1)
    roof_logits = logits[1]

    # Upsample a 512x512 si viene 128x128
    if roof_logits.shape[0] != 512:
        roof_logits = cv2.resize(roof_logits, (512, 512), interpolation=cv2.INTER_LINEAR)

    prob = sigmoid(roof_logits)  # aproximación válida para binario (si exportaste softmax, lo adaptamos)
    mask = (prob >= thresh).astype(np.uint8) * 255
    return mask, prob

def clean_mask(mask_255: np.ndarray) -> np.ndarray:
    m = (mask_255 > 127).astype(np.uint8)
    kernel = np.ones((3,3), np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, kernel, iterations=1)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, kernel, iterations=2)
    return (m * 255).astype(np.uint8)

def mask_to_largest_polygon(mask_255: np.ndarray, min_area_px: int = 400) -> np.ndarray | None:
    m = (mask_255 > 127).astype(np.uint8)
    contours, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    # elegir el contorno de mayor área
    contours = sorted(contours, key=cv2.contourArea, reverse=True)
    cnt = contours[0]
    if cv2.contourArea(cnt) < min_area_px:
        return None

    # simplificar un poco el contorno
    epsilon = 0.01 * cv2.arcLength(cnt, True)
    approx = cv2.approxPolyDP(cnt, epsilon, True)

    # approx shape: (N,1,2) -> (N,2)
    poly = approx.reshape(-1, 2)
    if poly.shape[0] < 3:
        return None
    return poly