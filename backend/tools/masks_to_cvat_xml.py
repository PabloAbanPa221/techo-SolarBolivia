import os
import cv2
from xml.etree.ElementTree import Element, SubElement, ElementTree

# ==========================
# CONFIG
# ==========================
IMAGES_DIR = "dts_roofs_tarija_v2/v3_selection/images"
MASKS_DIR = "dts_roofs_tarija_v2/v3_selection/masks"
OUT_XML = "dts_roofs_tarija_v2/v3_selection/cvat_annotations.xml"

MIN_AREA = 40  # ignora ruido pequeño


def contour_to_points_str(contour):
    pts = contour.reshape(-1, 2)
    return ";".join([f"{int(x)},{int(y)}" for x, y in pts])


def main():
    image_names = sorted([
        f for f in os.listdir(IMAGES_DIR)
        if f.lower().endswith(".png")
    ])

    root = Element("annotations")

    version = SubElement(root, "version")
    version.text = "1.1"

    meta = SubElement(root, "meta")
    task = SubElement(meta, "task")

    labels = SubElement(task, "labels")

    # label background
    label_bg = SubElement(labels, "label")
    name_bg = SubElement(label_bg, "name")
    name_bg.text = "background"

    # label roof
    label_roof = SubElement(labels, "label")
    name_roof = SubElement(label_roof, "name")
    name_roof.text = "roof"

    for idx, img_name in enumerate(image_names):
        img_path = os.path.join(IMAGES_DIR, img_name)
        mask_path = os.path.join(MASKS_DIR, img_name)

        if not os.path.exists(mask_path):
            print(f"Falta máscara para {img_name}, se omite")
            continue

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
                "id": str(idx),
                "name": img_name,
                "width": str(w),
                "height": str(h),
            },
        )

        # La máscara puede venir como 0/1 o 0/255
        bin_mask = (mask > 0).astype("uint8") * 255

        contours, _ = cv2.findContours(
            bin_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )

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

        print(f"OK: {img_name}")

    ElementTree(root).write(OUT_XML, encoding="utf-8", xml_declaration=True)
    print(f"\nXML generado en: {OUT_XML}")


if __name__ == "__main__":
    main()