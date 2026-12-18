from typing import Dict, List, Optional


def get_risk_band(score: int) -> str:
    if score <= 19:
        return "Very Low"
    if score <= 39:
        return "Low"
    if score <= 59:
        return "Moderate"
    if score <= 79:
        return "High"
    return "Very High"


def synthesize_risk(
    disease_probability_pct: Optional[float],
    pest_confidence_pct: Optional[float],
    abnormal_tissue_pct: Optional[float],
    soil_stress_score: int,
    conducive_env: bool,
    missing_items: List[str],
) -> Dict:
    components: List[float] = []
    if disease_probability_pct is not None:
        components.append(disease_probability_pct * 0.45)
    if abnormal_tissue_pct is not None:
        components.append(min(45.0, abnormal_tissue_pct * 1.4))
    if conducive_env:
        components.append(25.0)
    components.append(soil_stress_score * 0.25)

    risk_score = min(100, int(round(sum(components))))
    plant_health = None
    if abnormal_tissue_pct is not None:
        plant_health = max(0, min(100, int(round(100 - min(60.0, abnormal_tissue_pct * 1.5) - soil_stress_score * 0.25))))

    return {
        "disease_probability_pct": disease_probability_pct,
        "pest_detection_confidence_pct": pest_confidence_pct,
        "abnormal_tissue_pct": abnormal_tissue_pct,
        "disease_risk_score": risk_score,
        "disease_risk_band": get_risk_band(risk_score),
        "plant_health_score": plant_health,
        "soil_stress_score": soil_stress_score,
        "missing_information": missing_items,
        "notice": "Provisional bands (0-19 Very Low, 20-39 Low, 40-59 Moderate, 60-79 High, 80-100 Very High) require crop-specific field validation.",
    }
