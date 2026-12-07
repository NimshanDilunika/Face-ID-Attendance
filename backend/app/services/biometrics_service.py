import threading
import numpy as np  # type: ignore[reportMissingImports]
import cv2  # type: ignore[reportMissingImports]
from insightface.app import FaceAnalysis  # type: ignore[reportMissingImports]
from app.core.config import settings

_analyzer_lock = threading.Lock()
_face_analyzer: FaceAnalysis | None = None


def get_face_analyzer() -> FaceAnalysis:
    """Lazily initialize and cache the InsightFace FaceAnalysis model."""
    global _face_analyzer
    if _face_analyzer is None:
        with _analyzer_lock:
            if _face_analyzer is None:
                analyzer = FaceAnalysis(
                    name=settings.INSIGHTFACE_MODEL,
                    providers=["CPUExecutionProvider"],
                )
                analyzer.prepare(ctx_id=0, det_size=(640, 640))
                _face_analyzer = analyzer
    return _face_analyzer


def _resize_for_inference(img: np.ndarray, max_dim: int = 1024) -> np.ndarray:
    height, width = img.shape[:2]
    largest = max(height, width)
    if largest <= max_dim:
        return img
    scale = max_dim / float(largest)
    new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
    return cv2.resize(img, new_size, interpolation=cv2.INTER_AREA)


def _check_face_sharpness(img: np.ndarray, bbox: np.ndarray) -> float:
    """Measure Laplacian sharpness on a normalized 160px-wide face crop."""
    h, w = img.shape[:2]
    x1, y1, x2, y2 = [int(v) for v in bbox]
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)
    crop = img[y1:y2, x1:x2]
    if crop.size == 0:
        return 0.0
    crop_w = crop.shape[1]
    if crop_w > 0 and crop_w != 160:
        crop_h = max(1, int(crop.shape[0] * (160.0 / crop_w)))
        crop = cv2.resize(crop, (160, crop_h), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def process_and_extract_embedding(image_bytes: bytes) -> list[float]:
    if not image_bytes:
        raise ValueError("Empty image file.")
    if len(image_bytes) > settings.MAX_IMAGE_BYTES:
        raise ValueError("Image exceeds maximum allowed size.")

    try:
        img = cv2.imdecode(np.frombuffer(image_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
    except (cv2.error, TypeError, ValueError):
        raise ValueError("Invalid image file.")
    if img is None:
        raise ValueError("Invalid image file.")

    img = _resize_for_inference(img, max_dim=1024)

    analyzer = get_face_analyzer()
    faces = analyzer.get(img)
    if len(faces) == 0:
        raise ValueError("No face detected in camera frame. Ensure your face is well-lit and centered.")
    if len(faces) > 1:
        raise ValueError("Multiple faces detected. Ensure only one person is in frame.")

    face = faces[0]
    if getattr(face, "det_score", 1.0) < 0.45:
        raise ValueError("Face is unclear. Move to better lighting and face the camera directly.")

    blur_score = _check_face_sharpness(img, face.bbox)
    if blur_score < 18.0:
        raise ValueError("Image too blurry. Hold steady and capture again in clear lighting.")

    return face.normed_embedding.tolist()


def verify_cosine_similarity(vec1: list[float], vec2: list[float]) -> float:
    v1 = np.array(vec1, dtype=np.float32)
    v2 = np.array(vec2, dtype=np.float32)
    norm1, norm2 = np.linalg.norm(v1), np.linalg.norm(v2)
    if norm1 == 0 or norm2 == 0:
        return 0.0
    return float(np.dot(v1, v2) / (norm1 * norm2))
