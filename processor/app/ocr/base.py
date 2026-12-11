from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List


@dataclass
class OCRBlock:
    x1: float
    y1: float
    x2: float
    y2: float
    text: str
    confidence: float
    block_type: str = "line"


@dataclass
class OCRResult:
    text: str
    confidence: float
    engine: str
    blocks: List[OCRBlock] = field(default_factory=list)


class OCREngine(ABC):
    """Pluggable OCR engine interface so OCR backends can be swapped cleanly."""

    @property
    @abstractmethod
    def name(self) -> str:
        ...

    @abstractmethod
    def recognize(self, image_path: str) -> OCRResult:
        ...
