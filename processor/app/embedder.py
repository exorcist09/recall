from typing import List


class NomicEmbedder:
    """Local embedding generator using nomic-embed-text-v1.5 via SentenceTransformers."""

    def __init__(self, model_name: str = "nomic-ai/nomic-embed-text-v1.5") -> None:
        self._model_name = model_name
        self._model = None

    @property
    def model_name(self) -> str:
        return self._model_name

    def _get_model(self):
        if self._model is None:
            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(
                self._model_name, trust_remote_code=True
            )
        return self._model

    def embed_texts(self, texts: List[str], is_query: bool = False) -> List[List[float]]:
        if not texts:
            return []
        model = self._get_model()
        prefix = "search_query: " if is_query else "search_document: "
        prefixed = [
            f"{prefix}{t}" if "nomic" in self._model_name.lower() else t for t in texts
        ]
        vectors = model.encode(prefixed, normalize_embeddings=True)
        return [v.tolist() for v in vectors]
