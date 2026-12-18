import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { getRiskBandColor } from '../src/core/riskEngine';
import { PpsxDatabase } from './db';

/**
 * Generates the 17-Section Integrated Multi-Source Plant Protection Diagnostic Report (PDF).
 */
export function buildSamplePdfBuffer(db: PpsxDatabase, sampleId: string, rootDir = process.cwd()): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const sample = db.listSamples({ sampleId }).find((s) => s.id === sampleId);
    if (!sample) {
      reject(new Error(`Sample ${sampleId} not found`));
      return;
    }

    const farm = db.listFarms().find((f) => f.id === sample.farmId);
    const field = db.listFields(sample.farmId).find((f) => f.id === sample.fieldId);
    const cycle = db.listCropCycles(sample.fieldId).find((c) => c.id === sample.cropCycleId);
    const event = db.listSamplingEvents(sample.cropCycleId).find((e) => e.id === sample.eventId);
    const point = db.listSamplingPoints(sample.eventId).find((p) => p.id === sample.pointId);
    const readings = db.getSampleReadings(sampleId);
    const images = db.getSampleImages(sampleId);
    const analysis = db.getLatestAnalysis(sampleId);
    const verification = db.getLatestVerification(sampleId);

    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const sectionTitle = (title: string) => {
      if (doc.y > 700) doc.addPage();
      doc.moveDown(0.55);
      doc.fontSize(10.5).font('Helvetica-Bold').fillColor('#0F172A').text(title);
      doc.moveTo(40, doc.y + 2).lineTo(555, doc.y + 2).strokeColor('#CBD5E1').stroke();
      doc.moveDown(0.3);
    };

    const bodyLine = (label: string, val: string) => {
      doc.fontSize(8.8).fillColor('#1E293B');
      doc.font('Helvetica-Bold').text(`${label}: `, { continued: true });
      doc.font('Helvetica').text(val);
    };

    // Header Banner
    doc.rect(0, 0, doc.page.width, 72).fill('#070B14');
    doc.fillColor('#00FF88').fontSize(16).font('Helvetica-Bold').text('PPS-X — INTEGRATED DIAGNOSTIC REPORT (17 SECTIONS)', 40, 18);
    doc
      .fillColor('#94A3B8')
      .fontSize(8.8)
      .font('Helvetica')
      .text('Multi-Source AIoT Validation, Fusion, Biotic/Abiotic Differential Diagnosis & Plant Protection Decision Support', 40, 41);
    if (sample.isDemo) {
      doc.fillColor('#FACC15').fontSize(8.5).font('Helvetica-Bold').text('DEMO SPECIMEN', 455, 22);
    }

    doc.moveDown(2.1);

    // 1. Farm and Field Information
    sectionTitle('1. Farm & Field Information');
    bodyLine('Farm', `${farm?.name ?? sample.farmId} (${sample.farmId}) — ${farm?.upazila ?? ''}, ${farm?.district ?? ''}, ${farm?.division ?? ''} Division`);
    bodyLine('Field Plot', `${field?.name ?? sample.fieldId} (${sample.fieldId}) · Soil Texture: ${field?.soilTexture ?? 'N/A'} · GPS: ${field?.gpsCoordinates || 'Unspecified'}`);

    // 2. Crop and Variety Information
    sectionTitle('2. Crop & Variety Information');
    bodyLine('Crop & Cycle', `${sample.cropName} · Cycle ${sample.cropCycleId} · Variety: ${cycle?.variety || 'N/A'} · Season: ${cycle?.season || 'N/A'}`);
    bodyLine('Growth Stage', `${sample.growthStage} · Planting Date: ${cycle?.plantingDate || 'N/A'}`);

    // 3. Sample Collection Metadata
    sectionTitle('3. Sample Collection Metadata');
    bodyLine('Sample ID & Type', `${sample.id} (${sample.sampleType.toUpperCase()}) · Collected: ${sample.collectedAt} · Status: ${sample.status}`);
    bodyLine('Event & Point', `${sample.eventId} (${event?.collectorName || 'Collector N/A'}) / ${sample.pointId} (${point?.label || 'Plot point'})`);

    // 4. Weather Station Observations
    sectionTitle('4. Weather Station Observations');
    if (analysis?.weatherObservation) {
      const wx = analysis.weatherObservation;
      bodyLine('Station & Source', `WMO ${wx.stationId} ${wx.stationName} (${wx.distanceKm} km, ${wx.matchBasis}) · Protocol: ${wx.protocol || wx.source} · Type: ${wx.observationType || 'MEASURED_OBSERVATION'}`);
      bodyLine('Meteorology', `Ambient Temp ${wx.airTempC ?? 'N/A'}°C · RH ${wx.relativeHumidityPct ?? 'N/A'}% · Dew Pt ${wx.dewPointC ?? 'N/A'}°C · 24h Rain ${wx.rainfall24hMm ?? 'N/A'} mm · Wind ${wx.windSpeedKmh ?? 'N/A'} km/h · Pressure ${wx.surfacePressureHpa ?? 'N/A'} hPa`);
    } else {
      bodyLine('Weather Status', 'No weather station observation synced for this sample.');
    }

    // 5. Field Sensor Device Measurements
    sectionTitle('5. Field Sensor Device Measurements (Source B)');
    const scalarParams: Array<[string, string]> = [
      ['airTempC', 'Canopy Air Temp (SHT41)'],
      ['relativeHumidityPct', 'Canopy RH (SHT41)'],
      ['soilTempC', 'Soil Temp (DS18B20)'],
      ['soilMoisturePct', 'Soil Moisture (Capacitive)'],
      ['soilPh', 'Soil pH'],
      ['soilEcDsM', 'Soil Bulk EC (RS485/Modbus)'],
      ['leafWetnessPct', 'Leaf Wetness (Capacitive)'],
    ];
    for (const [p, label] of scalarParams) {
      const r = readings.find((x) => x.parameter === p);
      bodyLine(
        label,
        r && r.value !== null
          ? `${r.value} ${r.unit} [${r.sensorId} · ${r.method} · ${r.calibrationStatus} · ${r.qualityFlag}]`
          : 'DISCONNECTED / NOT MEASURED'
      );
    }

    // 6. Data Quality Assessment
    sectionTitle('6. Multi-Source Data Quality Assessment');
    if (analysis?.validationSummary) {
      const v = analysis.validationSummary;
      bodyLine('Overall Data Quality Score', `${v.dataQualityScore}/100 · Auto-Analysis Gate: ${v.autoDiagnosisGatePassed ? 'PASSED' : `BLOCKED (${v.gateBlockReason})`}`);
      bodyLine('Audit Summary', `Checks: ${v.checks.length} · Stale Flags: ${v.staleFlags.length} · Spatial Warnings: ${v.spatialWarnings.length} · Calibration Warnings: ${v.calibrationWarnings.length}`);
    } else {
      bodyLine('Validation', 'Run diagnostic analysis to generate 6-stage data quality audit.');
    }

    // 7. Source Discrepancy / Conflict Report
    sectionTitle('7. Source Discrepancy & Intelligent Data Fusion Report');
    if (analysis?.fusionResult) {
      const f = analysis.fusionResult;
      bodyLine('Source Weights', `Station Weight: ${f.sourceReliability.weatherStationWeight} · Field Device Weight: ${f.sourceReliability.fieldDeviceWeight} · Spatial Relevance: ${f.spatialRelevanceScore}/100`);
      bodyLine('Fusion Narrative', f.fusionNarrative);
      if (f.conflicts.length > 0) {
        for (const c of f.conflicts) {
          bodyLine(`Conflict (${c.parameter})`, `${c.sourceALabel}=${c.sourceAValue} vs ${c.sourceBLabel}=${c.sourceBValue} (${c.deltaDescription}) -> ${c.analyticSelection}`);
        }
      } else {
        bodyLine('Source Conflicts', 'No significant cross-source conflicts detected.');
      }
    } else {
      bodyLine('Fusion', 'Data fusion summary not computed.');
    }

    // 8. Combined Environmental & Time-Series Analysis
    sectionTitle('8. Combined Environmental & Leaf Wetness Time-Series Analysis');
    if (analysis?.fusionResult) {
      bodyLine('Leaf Wetness Duration', `${analysis.fusionResult.leafWetnessDuration.status}: ${analysis.fusionResult.leafWetnessDuration.note}`);
      if (analysis.weatherObservation?.forecastSummary) {
        bodyLine('72h Weather Condition', `${analysis.weatherObservation.forecastSummary.overallConditionStatus} — ${analysis.weatherObservation.forecastSummary.summary}`);
      }
      if (analysis.fusionResult.missingDataItems.length > 0) {
        bodyLine('Missing Data Tracked', analysis.fusionResult.missingDataItems.join('; '));
      }
    }

    // 9. Soil Condition Assessment
    sectionTitle('9. Soil Condition Assessment');
    if (analysis) {
      bodyLine('Overall Soil Condition', `${analysis.soilAssessment.overallCondition} (Stress Score: ${analysis.soilAssessment.soilStressScore}/100)`);
      bodyLine('Details', `Moisture: ${analysis.soilAssessment.moistureStress.status} · Salinity: ${analysis.soilAssessment.salinityStress.status} · pH: ${analysis.soilAssessment.phLimitation.status} · Note: Bulk EC does NOT measure NPK.`);
    }

    // 10. Plant Health Assessment (Sample vs Field)
    sectionTitle('10. Plant Health Assessment (Sample vs Field-Level)');
    if (analysis) {
      bodyLine('Sample Plant Health Score', analysis.riskAssessment.plantHealthScore !== null ? `${analysis.riskAssessment.plantHealthScore}/100 (${analysis.differentialDiagnosis?.separatedIndicators.plantHealthStatus || 'ASSESSED'})` : 'Insufficient botanical data');
      if (analysis.fieldCondition) {
        bodyLine('Field-Level Condition', `${analysis.fieldCondition.fieldConditionSummary} (${analysis.fieldCondition.sampleVsFieldNote})`);
      }
    }

    // 11. Microscopy & Imaging Summary
    sectionTitle('11. Microscopy, Spectral & Thermal Imaging Summary');
    if (analysis) {
      bodyLine('HSV Tissue Segmentation', analysis.segmentation ? `Healthy ${analysis.segmentation.healthyGreenPct}% · Chlorosis ${analysis.segmentation.chlorosisYellowPct}% · Necrosis ${analysis.segmentation.necrosisDarkPct}% · Abnormal Tissue Area ${analysis.segmentation.abnormalTissuePct}%` : 'No optical segmentation saved.');
      bodyLine('AS7341 Spectral', analysis.spectralSummary.note);
      if (analysis.thermalStats) {
        bodyLine('MLX90640 Thermal', `Min ${analysis.thermalStats.minTempC}°C · Mean ${analysis.thermalStats.meanTempC}°C · Max ${analysis.thermalStats.maxTempC}°C · ΔLeaf-Ambient ${analysis.thermalStats.deltaLeafAmbientC ?? 'N/A'}°C`);
      }
    }

    // 12. AI Differential Diagnosis Candidates
    sectionTitle('12. AI Biotic & Abiotic Differential Diagnosis');
    if (analysis?.differentialDiagnosis) {
      const dd = analysis.differentialDiagnosis;
      bodyLine('Diagnostic Classification', `${dd.diagnosticClassificationLabel} — Primary Hypothesis: ${dd.primaryHypothesis}`);
      if (dd.inconclusiveBanner) {
        bodyLine('Inconclusive Gate', dd.inconclusiveBanner);
      }
      for (const c of dd.candidates.slice(0, 4)) {
        bodyLine(`Rank #${c.rank} [${c.category} · ${c.subCategory}]`, `${c.possibleCondition} (${c.causalAgent}) — Match Score: ${c.confidenceScore}% | Env: ${c.environmentalSuitability} | Evidence: ${c.supportingEvidence[0] || 'N/A'}`);
      }
    }

    // 13. Disease Risk Assessment
    sectionTitle('13. Provisional Disease Risk Assessment');
    if (analysis) {
      const riskColor = getRiskBandColor(analysis.riskAssessment.diseaseRiskBand);
      doc.rect(40, doc.y, 515, 22).fill('#0F172A');
      doc
        .fillColor(riskColor)
        .fontSize(9.8)
        .font('Helvetica-Bold')
        .text(`Provisional Disease Risk Score: ${analysis.riskAssessment.diseaseRiskScore}/100 (${analysis.riskAssessment.diseaseRiskBand})`, 48, doc.y + 6);
      doc.moveDown(1.1);
      bodyLine('Provisional Disclaimer', analysis.riskAssessment.provisionalBandNotice);
    }

    // 14. Confidence and Uncertainty Analysis
    sectionTitle('14. Separated Indicators, Confidence & Uncertainty Analysis');
    if (analysis) {
      bodyLine('Disease Probability (Classifier)', analysis.modelPrediction.diseaseProbabilityPct !== null ? `${analysis.modelPrediction.diseaseProbabilityPct}%` : 'MODEL NOT TRAINED (withheld, never fabricated)');
      bodyLine('Pest Detection Confidence', analysis.modelPrediction.pestConfidencePct !== null ? `${analysis.modelPrediction.pestConfidencePct}%` : 'MODEL NOT TRAINED');
      bodyLine('Abnormal Tissue Area (Pixels)', analysis.riskAssessment.abnormalTissuePct !== null ? `${analysis.riskAssessment.abnormalTissuePct}%` : 'Not segmented');
      bodyLine('Uncertainty Status', `${analysis.riskAssessment.uncertaintyStatus} — ${analysis.modelPrediction.disclaimer}`);
    }

    // 15. Recommended Confirmatory Tests
    sectionTitle('15. Recommended Confirmatory Tests & Next Steps');
    if (analysis?.differentialDiagnosis) {
      const tests = Array.from(new Set(analysis.differentialDiagnosis.candidates.slice(0, 3).map((c) => `${c.possibleCondition}: ${c.recommendedConfirmatoryTest}`)));
      for (const t of tests) bodyLine('Confirmatory Method', t);
    } else if (analysis) {
      for (const s of analysis.riskAssessment.suggestedNextSteps) bodyLine('Next Step', s);
    }

    // 16. Plant Protection & IPM Recommendations
    sectionTitle('16. Plant Protection & IPM Decision Support Recommendations');
    if (analysis?.decisionSupport) {
      const ds = analysis.decisionSupport;
      bodyLine('Decision Trigger Status', `${ds.triggerStatus} — Target: ${ds.targetCondition}`);
      bodyLine('Immediate Inspection', ds.immediateInspectionActions.join('; '));
      bodyLine('Cultural & Mechanical', [...ds.culturalControls, ...ds.mechanicalControls].join('; '));
      bodyLine('Biological & Soil/Irrigation', [...ds.biologicalControls, ...ds.soilNutrientCorrections, ...ds.irrigationAdjustments].join('; '));
      bodyLine('IPM Strategy', ds.ipmMeasures.join('; '));
      bodyLine('Chemical Safety Gate', `${ds.chemicalGuidance.guidanceText} (${ds.chemicalGuidance.phiAndSafetyWarning})`);
    }

    // 17. Expert Verification Status
    sectionTitle('17. Expert Verification & Ground-Truth Status');
    if (verification) {
      bodyLine('Verification Status', `${verification.status} · Expert: ${verification.expertName} · Confirmed: ${verification.confirmedDiagnosis}`);
      bodyLine('Severity & Reference Method', `${verification.severityLevel} · Method: ${verification.referenceMethod} · Eligible for Training: ${verification.eligibleForTraining ? 'YES' : 'NO'}`);
    } else {
      bodyLine('Verification Status', 'PENDING EXPERT VERIFICATION — Unverified predictions are strictly excluded from training datasets.');
    }

    // Attach specimen images on final page if available
    if (images.length > 0) {
      doc.addPage();
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#0F172A').text('Appendix: Attached Specimen & Microscopy Imagery');
      doc.moveDown(0.5);
      for (const img of images.slice(0, 2)) {
        const rel = img.filePath.replace(/^\/+/, '');
        const abs = path.join(rootDir, rel);
        doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#0F172A').text(`${img.modality} — ${img.magnification} (${img.illumination})`);
        doc.fontSize(8.5).font('Helvetica').fillColor('#475569').text(`Quality: ${img.qualityJson?.status ?? 'Not checked'} · Captured: ${img.capturedAt}`);
        if (fs.existsSync(abs)) {
          try {
            doc.image(abs, { fit: [420, 240] });
          } catch {
            doc.text(`[Image file unreadable at ${img.filePath}]`);
          }
        }
        doc.moveDown(0.8);
      }
    }

    doc.end();
  });
}
