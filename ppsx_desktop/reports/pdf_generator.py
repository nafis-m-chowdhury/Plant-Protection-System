import os
from typing import Dict


def generate_pdf_report(sample: Dict, analysis: Dict, output_path: str) -> str:
    from reportlab.lib.pagesizes import A4  # type: ignore
    from reportlab.pdfgen import canvas  # type: ignore

    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)
    c = canvas.Canvas(output_path, pagesize=A4)
    width, height = A4

    c.setFillColorRGB(0.03, 0.05, 0.09)
    c.rect(0, height - 70, width, 70, fill=1, stroke=0)
    c.setFillColorRGB(0.0, 1.0, 0.53)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(40, height - 35, "PPS-X — Plant Protection System X Diagnostic Report")
    c.setFillColorRGB(0.7, 0.75, 0.85)
    c.setFont("Helvetica", 9)
    c.drawString(40, height - 52, "Offline Laptop-Centered Agricultural Diagnostic & Decision-Support Platform (Bangladesh)")

    y = height - 105
    c.setFillColorRGB(0.1, 0.12, 0.18)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y, f"Sample ID: {sample.get('id')} | Crop: {sample.get('crop_name')} | Stage: {sample.get('growth_stage')}")
    y -= 22
    c.setFont("Helvetica", 10)
    c.drawString(40, y, f"Farm: {sample.get('farm_id')} | Field: {sample.get('field_id')} | Cycle: {sample.get('crop_cycle_id')}")
    y -= 28

    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y, "Diagnostic Findings & Separated Risk Indicators")
    y -= 18
    c.setFont("Helvetica", 10)
    lines = [
        f"Model Prediction: {analysis.get('predicted_disease', 'MODEL NOT TRAINED')}",
        f"Disease Probability: {analysis.get('disease_probability_pct', 'MODEL NOT TRAINED')}",
        f"Abnormal Tissue Area: {analysis.get('abnormal_tissue_pct', 'Not segmented')}%",
        f"Provisional Disease Risk Score: {analysis.get('disease_risk_score', 0)}/100 ({analysis.get('disease_risk_band', 'Very Low')})",
        f"Soil Stress Score: {analysis.get('soil_stress_score', 0)}/100",
        "Scientific Notice: Bulk EC does not measure NPK. Missing rainfall is never 0 mm. Do not auto-prescribe pesticides.",
    ]
    for line in lines:
        c.drawString(45, y, line)
        y -= 16

    c.showPage()
    c.save()
    return output_path
