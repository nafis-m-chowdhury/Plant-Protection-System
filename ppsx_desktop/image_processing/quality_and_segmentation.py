from typing import Dict


def check_image_quality_cv2(image_path: str) -> Dict:
    import cv2  # type: ignore

    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Image not found: {image_path}")
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    brightness = float(gray.mean())
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    h, w = gray.shape
    status = "ACCEPTABLE"
    if w < 320 or h < 240:
        status = "LOW_RESOLUTION"
    elif brightness < 42:
        status = "UNDEREXPOSED"
    elif brightness > 220:
        status = "OVEREXPOSED"
    elif sharpness < 35:
        status = "BLURRY"
    return {"width": w, "height": h, "brightness_mean": round(brightness, 1), "sharpness_var": round(sharpness, 1), "status": status}


def segment_leaf_hsv_cv2(image_path: str) -> Dict:
    import cv2  # type: ignore
    import numpy as np  # type: ignore

    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Image not found: {image_path}")
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    # Exclude dark slate background
    fg_mask = (hsv[:, :, 1] >= 35) | (hsv[:, :, 2] >= 105)
    fg_count = max(1, int(np.count_nonzero(fg_mask)))
    green_mask = fg_mask & (hsv[:, :, 0] >= 34) & (hsv[:, :, 0] <= 85) & (hsv[:, :, 1] >= 45)
    yellow_mask = fg_mask & (hsv[:, :, 0] >= 18) & (hsv[:, :, 0] < 34) & (hsv[:, :, 1] >= 50)
    healthy_pct = round(float(np.count_nonzero(green_mask)) / fg_count * 100.0, 1)
    chlorosis_pct = round(float(np.count_nonzero(yellow_mask)) / fg_count * 100.0, 1)
    abnormal_pct = round(max(0.0, min(100.0, 100.0 - healthy_pct)), 1)
    return {
        "healthy_green_pct": healthy_pct,
        "chlorosis_pct": chlorosis_pct,
        "abnormal_tissue_pct": abnormal_pct,
        "note": "HSV colorimetric segmentation only; NOT a disease classification confidence score.",
    }
