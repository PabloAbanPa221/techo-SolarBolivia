import os
import cv2
from xml.etree.ElementTree import Element, SubElement, ElementTree

IMAGES_DIR = "dataset_cvat_v3/JPEGImages"
MASKS_DIR = "dataset_cvat_v3/SegmentationClass"
OUT_XML = "dataset_cvat_v3/cvat_annotations.xml"

MIN_AREA = 40  # ignora ruido pequeño


def contour_to_points_str(contour):
    pts = contour.reshape(-1, 2)
    return ";".join([f"{int(x)},{int(y)}" for x, y in pts])


def main():
    image_names = sorted(
        [f for f in os.listdir(IMAGES_DIR) if f.lower().endswith(".png")]
    )
    mask_names = set(
        [f for f in os.listdir(MASKS_DIR) if f.lower().endswith(".png")]
    )

    root = Element("annotations")

    version = SubElement(root, "version")
    version.text = "1.1"

    meta = SubElement(root, "meta")
    task = SubElement(meta, "task")
    labels = SubElement(task, "labels")

    label_bg = SubElement(labels, "label")
    name_bg = SubElement(label_bg, "name")
    name_bg.text = "background"

    label_roof = SubElement(labels, "label")
    name_roof = SubElement(label_roof, "name")
    name_roof.text = "roof"

    added = 0

    for idx, img_name in enumerate(image_names):
        if img_name not in mask_names:
            print(f"Falta máscara para {img_name}, se omite")
            continue

        img_path = os.path.join(IMAGES_DIR, img_name)
        mask_path = os.path.join(MASKS_DIR, img_name)

        img = cv2.imread(img_path)
        mask = cv2.imread(mask_path, cv2.IMREAD_GRAYSCALE)

        if img is None or mask is None:
            print(f"Error leyendo {img_name}, se omite")
            continue

        h, w = img.shape[:2]

        image_tag = SubElement(
            root,
            "image",
            {
                "id": str(added),
                "name": img_name,
                "width": str(w),
                "height": str(h),
            },
        )

        # sirve tanto si la máscara está en 0/1 como en 0/255
        bin_mask = (mask > 0).astype("uint8") * 255

        contours, _ = cv2.findContours(
            bin_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )

        valid_polys = 0
        for c in contours:
            area = cv2.contourArea(c)
            if area < MIN_AREA:
                continue

            pts_str = contour_to_points_str(c)

            SubElement(
                image_tag,
                "polygon",
                {
                    "label": "roof",
                    "source": "manual",
                    "occluded": "0",
                    "points": pts_str,
                    "z_order": "0",
                },
            )
            valid_polys += 1

        if valid_polys == 0:
            # deja la imagen sin polígonos si no hay techos válidos
            pass

        print(f"OK: {img_name} -> {valid_polys} polígonos")
        added += 1

    ElementTree(root).write(OUT_XML, encoding="utf-8", xml_declaration=True)

    print("\n====================================")
    print("Total imágenes encontradas:", len(image_names))
    print("Total imágenes exportadas:", added)
    print("XML generado en:", OUT_XML)
    print("====================================")


if __name__ == "__main__":
    main()