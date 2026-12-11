import os
from typing import List

# Workaround for ModelScope/PaddleOCR env var issue on Python 3.13
os.environ.setdefault("HUB_DATASET_ENDPOINT", "https://modelscope.cn/api/v1/datasets")
os.environ.setdefault("DISABLE_MODEL_SOURCE_CHECK", "True")

from .base import OCRBlock, OCREngine, OCRResult


class PaddleOCREngine(OCREngine):
    """PaddleOCR implementation with lazy initialization and bounding-box preservation."""

    def __init__(self, lang: str = "en") -> None:
        self._lang = lang
        self._ocr = None

    @property
    def name(self) -> str:
        return "paddleocr"

    def _get_ocr(self):
        if self._ocr is None:
            from paddleocr import PaddleOCR

            self._ocr = PaddleOCR(use_angle_cls=True, lang=self._lang, show_log=False)
        return self._ocr

    def recognize(self, image_path: str) -> OCRResult:
        ocr = self._get_ocr()
        raw_results = ocr.ocr(image_path, cls=True)

        blocks: List[OCRBlock] = []
        lines: List[str] = []
        confidences: List[float] = []

        if raw_results:
            for page_items in raw_results:
                if not page_items:
                    continue
                for item in page_items:
                    if not item or len(item) < 2:
                        continue
                    box_pts, text_info = item[0], item[1]
                    text = str(text_info[0]).strip()
                    conf = float(text_info[1]) if len(text_info) > 1 else 0.0
                    if not text:
                        continue
                    xs = [pt[0] for pt in box_pts]
                    ys = [pt[1] for pt in box_pts]
                    blocks.append(
                        OCRBlock(
                            x1=float(min(xs)),
                            y1=float(min(ys)),
                            x2=float(max(xs)),
                            y2=float(max(ys)),
                            text=text,
                            confidence=max(0.0, min(1.0, conf)),
                            block_type="line",
                        )
                    )
                    lines.append(text)
                    confidences.append(conf)

        avg_conf = sum(confidences) / len(confidences) if confidences else 0.0
        return OCRResult(
            text="\n".join(lines),
            confidence=max(0.0, min(1.0, avg_conf)),
            engine=self.name,
            blocks=blocks,
        )
