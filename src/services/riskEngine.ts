import { RiskAssessmentResult, RiskLevel } from '../types';

export const RISK_THRESHOLDS = {
  rainfall_1h_mm: {
    low: 15.0,
    moderate: 35.0,
    high: 65.0,
  },
  rainfall_6h_mm: {
    low: 30.0,
    moderate: 65.0,
    high: 115.0,
  },
  rainfall_24h_mm: {
    low: 64.5,      // IMD Heavy Rainfall baseline
    moderate: 115.5, // IMD Very Heavy Rainfall baseline
    high: 204.4,     // IMD Extremely Heavy Rainfall baseline
  },
  river_discharge_m3s: {
    warning: 800.0,
    danger: 1800.0,
    extreme: 3500.0,
  },
  weights: {
    rainfall_1h: 0.25,
    rainfall_6h: 0.25,
    rainfall_24h: 0.25,
    river_discharge: 0.25,
  }
};

export function calculateRisk(
  rainfall_1h_mm: number | null | undefined,
  rainfall_6h_mm: number | null | undefined,
  rainfall_24h_mm: number | null | undefined,
  river_discharge: number | null | undefined,
  previous_river_discharge: number | null | undefined,
  river_data_available: boolean = false
): RiskAssessmentResult {
  const factorsAvailable = {
    rainfall_1h: rainfall_1h_mm !== null && rainfall_1h_mm !== undefined && !isNaN(rainfall_1h_mm),
    rainfall_6h: rainfall_6h_mm !== null && rainfall_6h_mm !== undefined && !isNaN(rainfall_6h_mm),
    rainfall_24h: rainfall_24h_mm !== null && rainfall_24h_mm !== undefined && !isNaN(rainfall_24h_mm),
    river_discharge: river_data_available && river_discharge !== null && river_discharge !== undefined && !isNaN(river_discharge),
  };

  if (!factorsAvailable.rainfall_1h && !factorsAvailable.river_discharge) {
    return {
      risk_level: 'INSUFFICIENT DATA',
      risk_score: null,
      factors_available: factorsAvailable,
      recommended_action: 'Risk cannot be calculated due to insufficient sensor telemetry. Consult official government bulletins.',
      explanation: ['No valid rainfall or river observation data available for the selected station.'],
    };
  }

  const subScores: number[] = [];
  const subWeights: number[] = [];
  const explanations: string[] = [];

  let r1Score: number | undefined;
  let r6Score: number | undefined;
  let r24Score: number | undefined;
  let rivScore: number | undefined;
  let surgePenalty = 0;

  // 1-hour rainfall component
  if (factorsAvailable.rainfall_1h && rainfall_1h_mm !== null && rainfall_1h_mm !== undefined) {
    if (rainfall_1h_mm < 15.0) {
      r1Score = (rainfall_1h_mm / 15.0) * 35.0;
      explanations.push(`Current 1-hour rainfall (${rainfall_1h_mm.toFixed(1)} mm) is below the 15 mm advisory threshold.`);
    } else if (rainfall_1h_mm < 35.0) {
      r1Score = 35.0 + ((rainfall_1h_mm - 15.0) / 20.0) * 35.0;
      explanations.push(`Current 1-hour rainfall (${rainfall_1h_mm.toFixed(1)} mm) indicates moderate rain intensity.`);
    } else {
      r1Score = Math.min(100.0, 70.0 + ((rainfall_1h_mm - 35.0) / 30.0) * 30.0);
      explanations.push(`Current 1-hour rainfall (${rainfall_1h_mm.toFixed(1)} mm) exceeds torrential rain threshold (>35 mm/h).`);
    }
    subScores.push(r1Score);
    subWeights.push(0.25);
  }

  // 6-hour rainfall component
  if (factorsAvailable.rainfall_6h && rainfall_6h_mm !== null && rainfall_6h_mm !== undefined) {
    if (rainfall_6h_mm < 30.0) {
      r6Score = (rainfall_6h_mm / 30.0) * 35.0;
      explanations.push(`6-hour accumulation (${rainfall_6h_mm.toFixed(1)} mm) is well within absorption capacity.`);
    } else if (rainfall_6h_mm < 65.0) {
      r6Score = 35.0 + ((rainfall_6h_mm - 30.0) / 35.0) * 35.0;
      explanations.push(`6-hour accumulation (${rainfall_6h_mm.toFixed(1)} mm) indicates elevated catchment saturation.`);
    } else {
      r6Score = Math.min(100.0, 70.0 + ((rainfall_6h_mm - 65.0) / 50.0) * 30.0);
      explanations.push(`6-hour accumulation (${rainfall_6h_mm.toFixed(1)} mm) triggers significant flash-flood runoff risk.`);
    }
    subScores.push(r6Score);
    subWeights.push(0.25);
  }

  // 24-hour rainfall component
  if (factorsAvailable.rainfall_24h && rainfall_24h_mm !== null && rainfall_24h_mm !== undefined) {
    if (rainfall_24h_mm < 64.5) {
      r24Score = (rainfall_24h_mm / 64.5) * 35.0;
      explanations.push(`24-hour rainfall (${rainfall_24h_mm.toFixed(1)} mm) is below IMD Heavy Rainfall mark (64.5 mm).`);
    } else if (rainfall_24h_mm < 115.5) {
      r24Score = 35.0 + ((rainfall_24h_mm - 64.5) / 51.0) * 35.0;
      explanations.push(`24-hour rainfall (${rainfall_24h_mm.toFixed(1)} mm) falls under IMD Very Heavy Rainfall range.`);
    } else {
      r24Score = Math.min(100.0, 70.0 + ((rainfall_24h_mm - 115.5) / 88.9) * 30.0);
      explanations.push(`24-hour rainfall (${rainfall_24h_mm.toFixed(1)} mm) reaches IMD Extremely Heavy Rainfall (>115.5 mm).`);
    }
    subScores.push(r24Score);
    subWeights.push(0.25);
  }

  // River discharge component
  if (factorsAvailable.river_discharge && river_discharge !== null && river_discharge !== undefined) {
    const wThresh = RISK_THRESHOLDS.river_discharge_m3s.warning;
    const dThresh = RISK_THRESHOLDS.river_discharge_m3s.danger;

    if (river_discharge < wThresh) {
      rivScore = (river_discharge / wThresh) * 40.0;
      explanations.push(`River discharge (${river_discharge.toFixed(1)} m³/s) is below Warning Level (${wThresh} m³/s).`);
    } else if (river_discharge < dThresh) {
      rivScore = 40.0 + ((river_discharge - wThresh) / (dThresh - wThresh)) * 30.0;
      explanations.push(`River discharge (${river_discharge.toFixed(1)} m³/s) is between Warning and Danger levels.`);
    } else {
      rivScore = Math.min(100.0, 70.0 + ((river_discharge - dThresh) / dThresh) * 30.0);
      explanations.push(`River discharge (${river_discharge.toFixed(1)} m³/s) breaches Danger Level (${dThresh} m³/s)!`);
    }

    if (previous_river_discharge !== null && previous_river_discharge !== undefined && river_discharge > previous_river_discharge) {
      const surgeRate = (river_discharge - previous_river_discharge) / Math.max(1.0, previous_river_discharge);
      surgePenalty = Math.min(15.0, surgeRate * 25.0);
      rivScore = Math.min(100.0, rivScore + surgePenalty);
      explanations.push(`Discharge rate of rise (+${(river_discharge - previous_river_discharge).toFixed(1)} m³/s) adds surge hazard penalty.`);
    }
    subScores.push(rivScore);
    subWeights.push(0.25);
  }

  if (subScores.length === 0) {
    return {
      risk_level: 'INSUFFICIENT DATA',
      risk_score: null,
      factors_available: factorsAvailable,
      recommended_action: 'Data unavailable. Check telemetry feeds.',
      explanation: ['No valid metrics detected for assessment.'],
    };
  }

  const totalWeight = subWeights.reduce((a, b) => a + b, 0);
  const compositeScore = Math.round(
    subScores.reduce((sum, score, idx) => sum + score * (subWeights[idx] / totalWeight), 0) * 10
  ) / 10;

  let riskLevel: RiskLevel = 'LOW';
  let recommendedAction = '';

  if (compositeScore < 40.0) {
    riskLevel = 'LOW';
    recommendedAction = 'Continue routine automated monitoring. Catchment drainage is functioning normally.';
  } else if (compositeScore < 70.0) {
    riskLevel = 'MODERATE';
    recommendedAction = 'Increase observation frequency. Alert local Disaster Management Authority (DDMA) and inspect vulnerable low-lying culverts.';
  } else {
    riskLevel = 'HIGH';
    recommendedAction = 'Activate emergency response protocols. Deploy SDRF/NDRF teams to pre-identified inundation zones, issue evacuation advisories, and verify barrage discharge with upstream authorities.';
  }

  return {
    risk_level: riskLevel,
    risk_score: compositeScore,
    rainfall_1h_score: r1Score ? Math.round(r1Score * 10) / 10 : undefined,
    rainfall_6h_score: r6Score ? Math.round(r6Score * 10) / 10 : undefined,
    rainfall_24h_score: r24Score ? Math.round(r24Score * 10) / 10 : undefined,
    river_score: rivScore ? Math.round(rivScore * 10) / 10 : undefined,
    surge_penalty: surgePenalty > 0 ? Math.round(surgePenalty * 10) / 10 : undefined,
    factors_available: factorsAvailable,
    recommended_action: recommendedAction,
    explanation: explanations,
  };
}
