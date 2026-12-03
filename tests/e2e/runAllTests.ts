/**
 * Main E2E Test Suite Runner
 * Aggregates and executes all 4 tiers of tests:
 * - Tier 1: Feature Coverage (F1 to F15)
 * - Tier 2: Boundary & Corner Cases
 * - Tier 3: Cross-Feature Interactions
 * - Tier 4: Real-World Industrial Application Scenarios
 */

declare const process: any;
import { clearSuites, runAllRegisteredSuites } from './testHarness';
import { registerTier1Tests } from './tier1_features.test';
import { registerTier2Tests } from './tier2_boundaries.test';
import { registerTier3Tests } from './tier3_interactions.test';
import { registerTier4Tests } from './tier4_scenarios.test';
import { registerStaircaseGroundHeightTests } from './staircase_ground_height.test';
import { registerLaserPhysicsTests } from './laserPhysics.test';
import { registerCustomMaterialsAndCalibrationTests } from './customMaterialsAndCalibration.test';
import { registerChemistryAndSdsTests } from './chemistryAndSds.test';
import { registerCadCamTests } from './cadCam.test';
import { registerTestGridTests } from './testGrid.test';
import { registerAppModesTests } from './appModes.test';
import { registerSopCertificationTests } from './sopCertification.test';
import { registerMetrologyAndReportTests } from './metrologyAndReport.test';
import { registerPerformanceAndWorkerTests } from './performanceAndWorker.test';

export async function runAllTests() {
  clearSuites();

  console.log('Registering Web Worker, 3D Resource & Telemetry tests...');
  registerPerformanceAndWorkerTests();

  console.log('Registering Virtual Metrology Microscope & Lab Report Exporter tests...');
  registerMetrologyAndReportTests();

  console.log('Registering SOP Certification Engine & Fault Injection tests...');
  registerSopCertificationTests();

  console.log('Registering Engineering vs Sandbox Mode & Three.js lifecycle tests...');
  registerAppModesTests();

  console.log('Registering Material Test Grid Generator & Simulator tests...');
  registerTestGridTests();

  console.log('Registering CAD Import & CAM Exporter tests...');
  registerCadCamTests();

  console.log('Registering Wet Chemistry Kinetics & SDS Safety Matrix tests...');
  registerChemistryAndSdsTests();

  console.log('Registering Custom Materials & Machine Calibration tests...');
  registerCustomMaterialsAndCalibrationTests();

  console.log('Registering Quantitative Laser Physics Engine unit tests...');
  registerLaserPhysicsTests();

  console.log('Registering Staircase & Mezzanine Height-Aware Ground Physics tests...');
  registerStaircaseGroundHeightTests();

  console.log('Registering Tier 1 Feature Coverage tests (F1 - F15)...');
  registerTier1Tests();

  console.log('Registering Tier 2 Boundary & Corner Cases tests...');
  registerTier2Tests();

  console.log('Registering Tier 3 Cross-Feature Interaction tests...');
  registerTier3Tests();

  console.log('Registering Tier 4 Real-World Application Scenario tests...');
  registerTier4Tests();

  const results = await runAllRegisteredSuites();
  return results;
}

// Direct execution entrypoint
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.includes('runAllTests')) {
  runAllTests()
    .then((results) => {
      process.exit(results.success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Fatal test runner execution failure:', err);
      process.exit(1);
    });
}
