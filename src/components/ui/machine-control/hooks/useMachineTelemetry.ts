import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore, MachineId } from '../../../../store/useLabStore';
import { MaterialInteraction, resolveMaterialItem } from '../../../../data/materialsConfig';
import { STATIONS } from '../../../../data/labConfig';
import { resolveCalibrationProfile } from '../../../../data/calibrationProfiles';
import type { MachineCalibrationProfile } from '../../../../types/lab';
import { BoundingBox, computeBoundingBox } from '../../../../data/vectorDesigns';
import {
  getRecommendedParameters,
  LaserPhysicsResult,
  MaterialPhysicalSpec,
  RecommendedSettings,
  resolveMaterialPhysicalSpec,
  simulateLaserPhysics,
} from '../../../../utils/laserPhysicsEngine';

const DEFAULT_INTERACTION: MaterialInteraction = {
  status: 'COMPATIBLE',
  statusText: 'KHẢ DỤNG',
  badgeColor: '#10b981',
  effectDescription: 'Tương thích gia công tiêu chuẩn.',
  sparkColor: '#fbbf24',
  canCutOrEngrave: true,
};

/**
 * Navigation and dock visibility selectors without subscribing to high-frequency slider or progress ticks.
 */
export function useStationOverlayContext() {
  const {
    mode,
    activeStationId,
    hoveredStationId,
    isMachineDockDismissed,
    isKnowledgePanelCollapsed,
    exitInspection,
    dismissMachineDock,
  } = useLabStore(
    useShallow((s) => ({
      mode: s.mode,
      activeStationId: s.activeStationId,
      hoveredStationId: s.hoveredStationId,
      isMachineDockDismissed: s.isMachineDockDismissed,
      isKnowledgePanelCollapsed: s.isKnowledgePanelCollapsed,
      exitInspection: s.exitInspection,
      dismissMachineDock: s.dismissMachineDock,
    }))
  );

  const currentStationId =
    activeStationId || (mode === 'WALKING' && hoveredStationId ? hoveredStationId : null);
  const currentStation =
    currentStationId && currentStationId in STATIONS ? STATIONS[currentStationId] : null;
  const targetMachineId = (
    currentStationId && currentStationId in STATIONS ? currentStationId : 'CO2_LASER'
  ) as MachineId;

  const isOverlayHidden =
    !currentStationId ||
    !currentStation ||
    !(currentStationId in STATIONS) ||
    (mode === 'WALKING' && isMachineDockDismissed);

  const isKnowledgePanelOpen = Boolean(activeStationId) && !isKnowledgePanelCollapsed;

  const stopUsingMachine = () => {
    if (mode === 'INSPECTING') {
      exitInspection();
    }
    dismissMachineDock();
    if (useLabStore.getState().appMode === 'sandbox') {
      try {
        document.querySelector('canvas')?.requestPointerLock();
      } catch {
        // Ignore pointer lock errors when headless or interrupted
      }
    }
  };

  return {
    currentStationId,
    currentStation,
    targetMachineId,
    isOverlayHidden,
    isKnowledgePanelOpen,
    stopUsingMachine,
  };
}

/**
 * Memoized CAD vector toolpath bounding box selector.
 */
export function useDesignBoundingBox(): BoundingBox {
  const currentToolpaths = useLabStore((s) => s.currentToolpaths);
  return useMemo(() => computeBoundingBox(currentToolpaths), [currentToolpaths]);
}

/**
 * Material optical interaction metadata for the active laser machine.
 */
export function useMaterialInteraction(stationId: string | null) {
  const { selectedMaterial, processMode, customMaterials } = useLabStore(
    useShallow((s) => ({
      selectedMaterial: s.selectedMaterial,
      processMode: s.processMode,
      customMaterials: s.customMaterials,
    }))
  );

  const currentMatConfig = resolveMaterialItem(selectedMaterial, customMaterials);
  const interaction =
    (stationId ? currentMatConfig?.interactions?.[stationId] : undefined) || DEFAULT_INTERACTION;

  return {
    selectedMaterial,
    processMode,
    currentMatConfig,
    interaction,
    isReflective: interaction.status === 'BLOCKED_REFLECTIVE',
    isIneffective: interaction.status === 'INEFFECTIVE',
  };
}

/**
 * Resolves the active real-machine calibration profile for the given laser station.
 */
export function useActiveMachineCalibration(targetMachineId: MachineId): MachineCalibrationProfile {
  const { activeCalibrationProfileIds, customCalibrationProfiles } = useLabStore(
    useShallow((s) => ({
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
    }))
  );
  return useMemo(
    () =>
      resolveCalibrationProfile(
        targetMachineId,
        activeCalibrationProfileIds,
        customCalibrationProfiles
      ),
    [targetMachineId, activeCalibrationProfileIds, customCalibrationProfiles]
  );
}

/**
 * Memoized AI-recommended optimal laser parameters for active machine, material, and process mode.
 */
export function useRecommendedLaserPreset(targetMachineId: MachineId): {
  recSettings: RecommendedSettings;
  matPhys: MaterialPhysicalSpec;
} {
  const {
    selectedMaterial,
    processMode,
    customMaterials,
    activeCalibrationProfileIds,
    customCalibrationProfiles,
  } = useLabStore(
    useShallow((s) => ({
      selectedMaterial: s.selectedMaterial,
      processMode: s.processMode,
      customMaterials: s.customMaterials,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
    }))
  );

  const calibrationProfile = useMemo(
    () =>
      resolveCalibrationProfile(
        targetMachineId,
        activeCalibrationProfileIds,
        customCalibrationProfiles
      ),
    [targetMachineId, activeCalibrationProfileIds, customCalibrationProfiles]
  );

  const matPhys = useMemo(
    () => resolveMaterialPhysicalSpec(selectedMaterial, customMaterials),
    [selectedMaterial, customMaterials]
  );
  const recSettings = useMemo(
    () =>
      getRecommendedParameters(targetMachineId, selectedMaterial, processMode, {
        customMaterials,
        calibrationProfile,
      }),
    [targetMachineId, selectedMaterial, processMode, customMaterials, calibrationProfile]
  );

  return { recSettings, matPhys };
}

/**
 * Real-time laser physics simulation memoized outside React JSX rendering.
 * Only components displaying live physics outputs subscribe to (P, v, f) updates.
 */
export function useMachineTelemetry(targetMachineId: MachineId): {
  laserPowerWatts: number;
  effectivePowerWatts: number;
  scanSpeedMmS: number;
  pulseFrequencyKhz: number;
  focalOffsetMm: number;
  passes: number;
  processMode: string;
  linearEnergyDensity: number;
  matPhys: MaterialPhysicalSpec;
  calibrationProfile: MachineCalibrationProfile;
  recSettings: RecommendedSettings;
  liveSim: LaserPhysicsResult;
} {
  const {
    laserPowerWatts,
    scanSpeedMmS,
    pulseFrequencyKhz,
    focalOffsetMm,
    passes,
    selectedMaterial,
    processMode,
    customMaterials,
    activeCalibrationProfileIds,
    customCalibrationProfiles,
    lensContaminationFactor,
    chillerStatus,
  } = useLabStore(
    useShallow((s) => ({
      laserPowerWatts: s.laserPowerWatts,
      scanSpeedMmS: s.scanSpeedMmS,
      pulseFrequencyKhz: s.pulseFrequencyKhz,
      focalOffsetMm: s.focalOffsetMm,
      passes: s.passes,
      selectedMaterial: s.selectedMaterial,
      processMode: s.processMode,
      customMaterials: s.customMaterials,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
      lensContaminationFactor: s.lensContaminationFactor,
      chillerStatus: s.chillerStatus,
    }))
  );

  const calibrationProfile = useMemo(() => {
    const base = resolveCalibrationProfile(
      targetMachineId,
      activeCalibrationProfileIds,
      customCalibrationProfiles
    );
    const sootScale = Math.max(0.45, 1 - lensContaminationFactor * 0.45);
    const chillerScale = chillerStatus === 'overheat' ? 0.65 : 1;
    if (sootScale === 1 && chillerScale === 1) return base;
    return {
      ...base,
      powerEfficiencyFactor: Number((base.powerEfficiencyFactor * sootScale * chillerScale).toFixed(3)),
    };
  }, [
    targetMachineId,
    activeCalibrationProfileIds,
    customCalibrationProfiles,
    lensContaminationFactor,
    chillerStatus,
  ]);

  const matPhys = useMemo(
    () => resolveMaterialPhysicalSpec(selectedMaterial, customMaterials),
    [selectedMaterial, customMaterials]
  );

  const recSettings = useMemo(
    () =>
      getRecommendedParameters(targetMachineId, selectedMaterial, processMode, {
        customMaterials,
        calibrationProfile,
      }),
    [targetMachineId, selectedMaterial, processMode, customMaterials, calibrationProfile]
  );

  const liveSim = useMemo(
    () =>
      simulateLaserPhysics(
        laserPowerWatts,
        scanSpeedMmS,
        pulseFrequencyKhz,
        targetMachineId,
        selectedMaterial,
        processMode,
        { focalOffsetMm, passes, calibrationProfile, customMaterials }
      ),
    [
      laserPowerWatts,
      scanSpeedMmS,
      pulseFrequencyKhz,
      focalOffsetMm,
      passes,
      targetMachineId,
      selectedMaterial,
      processMode,
      calibrationProfile,
      customMaterials,
    ]
  );

  const linearEnergyDensity = liveSim.energyDensityJPerMm;

  return {
    laserPowerWatts,
    effectivePowerWatts: liveSim.effectivePowerWatts,
    scanSpeedMmS,
    pulseFrequencyKhz,
    focalOffsetMm,
    passes,
    processMode,
    linearEnergyDensity,
    matPhys,
    calibrationProfile,
    recSettings,
    liveSim,
  };
}
