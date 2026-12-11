import cv2
import numpy as np


def preprocess_image_for_ocr(image_path: str, output_path: str) -> tuple[int, int]:
    """
    Applies OpenCV preprocessing for scanned PDFs and handwritten notes:
    - Grayscale conversion
    - Resolution upscaling if width < 1400px
    - Mild denoising
    - CLAHE contrast enhancement
    - Deskewing via minAreaRect on foreground pixels
    - Unsharp masking for crisp edges
    Returns (width, height) of the preprocessed image.
    """
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"Unable to read image: {image_path}")

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    h, w = gray.shape[:2]
    if w < 1400:
        scale = min(2.0, 1400.0 / max(1, w))
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    # Mild denoising preserving strokes
    denoised = cv2.fastNlMeansDenoising(gray, h=7, templateWindowSize=7, searchWindowSize=21)

    # CLAHE contrast enhancement
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)

    # Deskew small angles (< 15 deg)
    enhanced = _deskew(enhanced)

    # Unsharp mask sharpening
    blurred = cv2.GaussianBlur(enhanced, (0, 0), sigmaX=1.5)
    sharpened = cv2.addWeighted(enhanced, 1.35, blurred, -0.35, 0)

    cv2.imwrite(output_path, sharpened)
    out_h, out_w = sharpened.shape[:2]
    return int(out_w), int(out_h)


def _deskew(gray: np.ndarray) -> np.ndarray:
    thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]
    coords = np.column_stack(np.where(thresh > 0))
    if len(coords) < 50:
        return gray

    angle = cv2.minAreaRect(coords)[-1]
    if angle < -45:
        angle = -(90 + angle)
    else:
        angle = -angle

    if abs(angle) < 0.3 or abs(angle) > 15.0:
        return gray

    h, w = gray.shape[:2]
    center = (w // 2, h // 2)
    matrix = cv2.getRotationMatrix2D(center, angle, 1.0)
    return cv2.warpAffine(
        gray, matrix, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
    )
