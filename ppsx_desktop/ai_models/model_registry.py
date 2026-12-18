from dataclasses import dataclass
from typing import Dict, Optional


@dataclass
class ModelPrediction:
    status: str  # MODEL_NOT_TRAINED | TRAINED_VALIDATED
    predicted_disease: str
    disease_probability_pct: Optional[float]
    pest_detected: str
    pest_confidence_pct: Optional[float]
    uncertainty_status: str


def run_crop_model_inference(crop_name: str, weights_path: Optional[str] = None) -> ModelPrediction:
    """
    Executes crop-specific PyTorch/YOLO inference if validated weights exist.
    Strictly returns MODEL NOT TRAINED instead of fabricating predictions.
    """
    if not weights_path:
        return ModelPrediction(
            status="MODEL_NOT_TRAINED",
            predicted_disease="MODEL NOT TRAINED",
            disease_probability_pct=None,
            pest_detected="MODEL NOT TRAINED",
            pest_confidence_pct=None,
            uncertainty_status="HIGH_UNCERTAINTY",
        )
    # When user provides trained .pt weights, load PyTorch/Ultralytics here.
    return ModelPrediction(
        status="MODEL_NOT_TRAINED",
        predicted_disease="UNKNOWN / INCONCLUSIVE",
        disease_probability_pct=None,
        pest_detected="UNKNOWN / INCONCLUSIVE",
        pest_confidence_pct=None,
        uncertainty_status="HIGH_UNCERTAINTY",
    )
