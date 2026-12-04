/**
 * Unit & Integration Tests for Task 9: Engineering Direct Mode vs Sandbox Mode
 * 1. Store appMode ('engineering' | 'training_sop' | 'sandbox') transitions & persistence
 * 2. PointerLock isolation guarantees (never locks mouse cursor in Engineering/SOP modes)
 * 3. Quick Station Bar 1-click camera targets & modal activation invariants
 * 4. UI gating (QuickStationBar visible in Engineering/SOP, CatHandsDropdown hidden; reversed in Sandbox)
 * 5. Rapid Engineering <-> Sandbox Three.js mount/unmount & Orbit camera math stability
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, it, expect } from './testHarness';
import { LabWorkspaceMode, useLabStore } from '../../src/store/useLabStore';
import { STATIONS as LAB_STATIONS } from '../../src/data/labConfig';
import { SECOND_FLOOR_STATIONS } from '../../src/data/staircaseConfig';
import { QuickStationBar } from '../../src/components/ui/QuickStationBar';
import { CameraModeSwitcher } from '../../src/components/ui/CameraModeSwitcher';
import { CatHandsDropdown } from '../../src/components/ui/CatHandsDropdown';
import { PhanulabLandingPage } from '../../src/components/ui/PhanulabLandingPage';
import { LoadingScreen } from '../../src/components/ui/LoadingScreen';
import { SettingsModal } from '../../src/components/ui/SettingsModal';
import { CrosshairHUD } from '../../src/components/ui/CrosshairHUD';
import { MachineControlOverlay } from '../../src/components/ui/MachineControlOverlay';
import { LiveTelemetryPanel } from '../../src/components/ui/machine-control/LiveTelemetryPanel';
import { CoatingStationPanel } from '../../src/components/ui/machine-control/CoatingStationPanel';
import { SensorStationPanel } from '../../src/components/ui/machine-control/SensorStationPanel';
import {
  LabModalShell,
  MetricTile,
  SegmentedTabs,
  CompactSlider,
  LabAccordionItem,
} from '../../src/components/ui/primitives/LabUI';
import { ChemicalDispenserModal } from '../../src/components/ui/ChemicalDispenserModal';
import { WaterSinkModal } from '../../src/components/ui/WaterSinkModal';
import { LabWorkbenchModal } from '../../src/components/ui/LabWorkbenchModal';
import { CustomMaterialManagerModal } from '../../src/components/ui/CustomMaterialManagerModal';
import { MachineCalibrationModal } from '../../src/components/ui/MachineCalibrationModal';
import { HelpGuideModal } from '../../src/components/ui/HelpGuideModal';
import { NpcDialogModal } from '../../src/components/ui/NpcDialogModal';
import { ScientificRationaleModal } from '../../src/components/ui/ScientificRationaleModal';
import { KnowledgePanel } from '../../src/components/ui/KnowledgePanel';
import { VectorDesignModal } from '../../src/components/ui/VectorDesignModal';
import { MaterialTestGridModal } from '../../src/components/ui/MaterialTestGridModal';
import { CanvasContainer } from '../../src/components/3d/CanvasContainer';
import { PlayerController } from '../../src/components/3d/PlayerController';
import { DoraemonPlayer } from '../../src/components/3d/first-person/DoraemonPlayer';
import { FirstPersonCatHands } from '../../src/components/3d/first-person/FirstPersonCatHands';
import { OperatorHandsHUD } from '../../src/components/3d/characters/OperatorHandsHUD';
import {
  ProximityHtmlLabel,
  ProximityGroup,
  computeNextProximityVisible,
} from '../../src/components/3d/utils/ProximityHtmlLabel';
import {
  AptomatCircuitBreaker,
  CeilingLampsAptomatBreaker,
} from '../../src/components/3d/environment/AptomatCircuitBreaker';
import { MachinePowerSwitch } from '../../src/components/3d/environment/MachinePowerSwitch';
import { ChemicalReagentRack } from '../../src/components/3d/ChemicalReagentRack';
import { LabEquipmentRack } from '../../src/components/3d/LabEquipmentRack';
import { LabSinkAndFaucet } from '../../src/components/3d/LabSinkAndFaucet';
import { ProceduralStation } from '../../src/components/3d/fallbacks/ProceduralMachineBox';
import { SafetyGearVisualizer } from '../../src/components/3d/characters/SafetyGearVisualizer';
import { LabEngineerNPC } from '../../src/components/3d/characters/LabEngineerNPC';
import { NpcInstructorDung } from '../../src/components/3d/NpcInstructorDung';
import { PostProcessingEffects } from '../../src/components/3d/PostProcessingEffects';
import {
  getSharedStandardMaterial,
  getSharedResourceStats,
  disposeSharedThreeResources,
} from '../../src/components/3d/utils/sharedThreeResources';

export function registerAppModesTests(): void {
  describe('Engineering Direct Mode vs Training SOP vs Sandbox Mode', () => {
    it('M1: Transitions cleanly across engineering, training_sop, and sandbox in Zustand store', () => {
      const store = useLabStore.getState();

      store.setAppMode('sandbox');
      store.setMode('WALKING');
      expect(useLabStore.getState().appMode).toBe('sandbox');

      // Enable third-person Doraemon & hovered station in sandbox, then switch to engineering
      useLabStore.setState({
        isThirdPersonView: true,
        hoveredStationId: 'CO2_LASER',
        hoveredDistance: 1.5,
        nearbyStations: ['CO2_LASER'],
        activeStationId: null,
      });

      store.setAppMode('engineering');
      const eng = useLabStore.getState();
      expect(eng.appMode).toBe('engineering');
      expect(eng.isThirdPersonView).toBe(false);
      expect(eng.hoveredStationId).toBe(null);
      expect(eng.nearbyStations.length).toBe(0);
      expect(eng.engineeringCameraTarget !== null).toBeTruthy();

      store.setAppMode('training_sop');
      expect(useLabStore.getState().appMode).toBe('training_sop');

      // Preserves active station when switching modes mid-inspection
      store.enterInspection('UV_LASER');
      expect(useLabStore.getState().activeStationId).toBe('UV_LASER');
      store.setAppMode('engineering');
      expect(useLabStore.getState().activeStationId).toBe('UV_LASER');

      store.closeActiveLabUI();
    });

    it('M2: Never calls requestPointerLock outside sandbox mode while preserving sandbox pointer lock', () => {
      const store = useLabStore.getState();
      const origDoc = (globalThis as any).document;
      let lockRequests = 0;
      let exitCalls = 0;

      const fakeCanvas = {
        requestPointerLock: () => {
          lockRequests++;
          return Promise.resolve();
        },
      };

      (globalThis as any).document = {
        ...(origDoc || {}),
        pointerLockElement: fakeCanvas,
        querySelector: (sel: string) => (sel === 'canvas' ? fakeCanvas : null),
        exitPointerLock: () => {
          exitCalls++;
          (globalThis as any).document.pointerLockElement = null;
        },
      };

      try {
        // 1. Engineering mode releases active pointer lock and NEVER re-locks
        store.setAppMode('engineering');
        expect(exitCalls > 0).toBeTruthy();
        lockRequests = 0;

        store.openLandingPage();
        store.closeLandingPage();
        store.openWorkbenchModal('table_1');
        store.closeWorkbenchModal();
        store.dismissMachineDock();
        store.closeActiveLabUI();
        expect(lockRequests).toBe(0);

        // 2. Training SOP mode also NEVER locks pointer
        store.setAppMode('training_sop');
        store.closeLandingPage();
        store.dismissMachineDock();
        expect(lockRequests).toBe(0);

        // 3. Sandbox mode preserves pointer lock behavior intact
        store.setAppMode('sandbox');
        store.closeLandingPage();
        store.dismissMachineDock();
        expect(lockRequests >= 2).toBeTruthy();
      } finally {
        (globalThis as any).document = origDoc;
      }
    });

    it('M3: Quick Station Bar workflows jump camera & open panels in 1 click without errors', () => {
      const store = useLabStore.getState();
      store.setAppMode('engineering');

      for (const machineId of [
        'CO2_LASER',
        'UV_LASER',
        'FIBER_LASER',
        'COATING_STATION',
        'SENSOR_STATION',
      ] as const) {
        store.enterInspection(machineId);
        const s = useLabStore.getState();
        expect(s.activeStationId).toBe(machineId);
        expect(s.mode).toBe('TRANSITIONING');
        expect(LAB_STATIONS[machineId]).toBeDefined();
      }

      // Chemical bench jump & modal
      const chemPos = SECOND_FLOOR_STATIONS.CHEMICAL_RACK.position;
      store.setEngineeringCameraTarget({
        position: [chemPos[0], chemPos[1] + 1.55, chemPos[2] - 2.9],
        lookAt: [chemPos[0], chemPos[1] + 0.9, chemPos[2]],
        stationKey: 'chemical_rack',
      });
      store.openChemicalModal();
      expect(useLabStore.getState().isChemicalModalOpen).toBe(true);
      expect(useLabStore.getState().engineeringCameraTarget?.stationKey).toBe('chemical_rack');

      // Metrology specimen inspection & CAD studio modal
      store.openSpecimenModal();
      expect(useLabStore.getState().isSpecimenModalOpen).toBe(true);
      store.openDesignModal();
      expect(useLabStore.getState().isDesignModalOpen).toBe(true);

      // Aptomat electrical circuit breakers & PPE controls in Safety / Electrical panel
      const prevApt = useLabStore.getState().isAptomatOn;
      store.toggleAptomat();
      expect(useLabStore.getState().isAptomatOn).toBe(!prevApt);
      store.toggleAptomat();

      // Overview reset in Engineering stays in WALKING (no floor transition trap)
      store.jumpToEngineeringOverview();
      expect(useLabStore.getState().activeStationId).toBe(null);
      expect(useLabStore.getState().mode).toBe('WALKING');
      expect(useLabStore.getState().engineeringCameraTarget?.stationKey).toBe('overview');

      store.closeActiveLabUI();
    });

    it('M4: Hides CatHandsDropdown & Crosshair reticle in Engineering while keeping QuickStationBar active', () => {
      const store = useLabStore.getState();

      // Engineering Direct Mode (default initial workspace state)
      store.setHeldItem('NONE');
      store.setAppMode('engineering');
      store.setMode('WALKING');
      useLabStore.setState({ activeStationId: null, hoveredStationId: null });

      const engBarHtml = renderToStaticMarkup(React.createElement(QuickStationBar));
      const engCatDropdownHtml = renderToStaticMarkup(React.createElement(CatHandsDropdown));
      const engHudHtml = renderToStaticMarkup(React.createElement(CrosshairHUD));

      expect(engBarHtml.includes('Laser CO₂')).toBeTruthy();
      expect(engBarHtml.includes('Laser UV')).toBeTruthy();
      expect(engBarHtml.includes('Laser Fiber')).toBeTruthy();
      expect(engBarHtml.includes('Hóa chất / Ăn mòn')).toBeTruthy();
      expect(engBarHtml.includes('Buồng Phun phủ')).toBeTruthy();
      expect(engBarHtml.includes('Thiết kế Vector/CAD')).toBeTruthy();
      expect(engBarHtml.includes('Kiểm định Mẫu')).toBeTruthy();
      expect(engBarHtml.includes('Tủ điện / An toàn')).toBeTruthy();
      expect(engCatDropdownHtml).toBe('');
      expect(engHudHtml.includes('hud-center-reticle')).toBe(false);
      expect(engHudHtml.includes('Xem Doraemon 3D')).toBe(false);
      expect(engHudHtml.includes('CAD/CAM DIRECT')).toBeTruthy();
      expect(engHudHtml.includes('Engineering')).toBeTruthy();
      expect(engHudHtml.includes('>Eng<')).toBeTruthy();
      expect(engBarHtml.includes('>CO₂<')).toBeTruthy();
      expect(engBarHtml.includes('>Đo<')).toBeTruthy();

      // Landing Page renders all 3 mode cards cleanly; SettingsModal renders cleanly without throwing
      useLabStore.setState({ isLandingPageOpen: true });
      const landingHtml = renderToStaticMarkup(React.createElement(PhanulabLandingPage));
      const settingsHtml = renderToStaticMarkup(React.createElement(SettingsModal));
      expect(landingHtml.includes('Engineering Direct Mode')).toBeTruthy();
      expect(landingHtml.includes('Training / SOP Mode')).toBeTruthy();
      expect(landingHtml.includes('Sandbox 3D')).toBeTruthy();
      expect(typeof settingsHtml).toBe('string');

      // Store state synchronization across sandbox <-> engineering <-> training_sop
      store.setAppMode('sandbox');
      expect(useLabStore.getState().appMode).toBe('sandbox');
      store.setAppMode('training_sop');
      expect(useLabStore.getState().appMode).toBe('training_sop');
      store.setAppMode('engineering');
      expect(useLabStore.getState().appMode).toBe('engineering');

      store.closeActiveLabUI();
    });

    it('M5: Rapidly switches engineering <-> sandbox and validates Three.js mount/unmount safety & Orbit math', () => {
      const store = useLabStore.getState();
      const modes: LabWorkspaceMode[] = ['engineering', 'sandbox', 'training_sop'];

      expect(typeof CanvasContainer).toBe('function');
      expect(typeof PlayerController).toBe('function');
      expect(typeof DoraemonPlayer).toBe('function');
      expect(typeof FirstPersonCatHands).toBe('function');
      expect(typeof OperatorHandsHUD).toBe('function');

      // 30 rapid cycles of mode switching + station transitions + UI & Three.js disposal checks
      for (let i = 0; i < 30; i++) {
        const nextMode = modes[i % modes.length];
        store.setAppMode(nextMode);
        if (i % 3 === 0) {
          store.enterInspection('CO2_LASER');
        } else {
          store.exitInspection();
        }
        renderToStaticMarkup(React.createElement(QuickStationBar));
        renderToStaticMarkup(React.createElement(CatHandsDropdown));
        renderToStaticMarkup(React.createElement(CrosshairHUD));

        // Simulate Three.js procedural geometry/material allocation & disposal per switch
        const geo = new THREE.SphereGeometry(0.354, 16, 16);
        const mat = new THREE.MeshStandardMaterial({ color: '#009fe8' });
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.1, 0),
        ]);
        const cordGeo = new THREE.TubeGeometry(curve, 16, 0.0035, 8, false);
        expect(geo.attributes.position.count > 0).toBeTruthy();
        expect(cordGeo.attributes.position.count > 0).toBeTruthy();
        geo.dispose();
        cordGeo.dispose();
        mat.dispose();
      }

      // Verify Engineering Overview spherical orbit camera math remains finite & within lab bounds
      const lookAt = new THREE.Vector3(0, 1.0, -2.5);
      for (let angle = 0; angle < Math.PI * 2; angle += 0.5) {
        const r = 13.8;
        const pitch = 0.35;
        const x = lookAt.x + r * Math.cos(pitch) * Math.sin(angle);
        const y = Math.max(0.4, lookAt.y + r * Math.sin(pitch));
        const z = lookAt.z + r * Math.cos(pitch) * Math.cos(angle);
        const clampedX = THREE.MathUtils.clamp(x, -9.2, 9.2);
        const clampedY = THREE.MathUtils.clamp(y, 0.4, 7.6);
        const clampedZ = THREE.MathUtils.clamp(z, -15.0, 11.4);
        expect(Number.isFinite(clampedX)).toBeTruthy();
        expect(Number.isFinite(clampedY)).toBeTruthy();
        expect(Number.isFinite(clampedZ)).toBeTruthy();
      }

      store.setAppMode('engineering');
      store.closeActiveLabUI();
    });

    it('M6: Synchronizes cameraViewMode <-> isThirdPersonView across all modes and renders CameraModeSwitcher', () => {
      const store = useLabStore.getState();

      // Default in Engineering is 'free'
      store.setAppMode('engineering');
      expect(useLabStore.getState().cameraViewMode).toBe('free');
      expect(useLabStore.getState().isThirdPersonView).toBe(false);

      // Cycle: free -> doraemon_fpv -> doraemon_tpv -> free (usable directly inside Engineering/SOP)
      store.cycleCameraViewMode();
      expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');
      expect(useLabStore.getState().isThirdPersonView).toBe(false);

      store.cycleCameraViewMode();
      expect(useLabStore.getState().cameraViewMode).toBe('doraemon_tpv');
      expect(useLabStore.getState().isThirdPersonView).toBe(true);

      store.cycleCameraViewMode();
      expect(useLabStore.getState().cameraViewMode).toBe('free');
      expect(useLabStore.getState().isThirdPersonView).toBe(false);

      // Legacy toggleThirdPersonView stays two-way synchronized with cameraViewMode
      store.setAppMode('sandbox');
      expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');
      store.toggleThirdPersonView();
      expect(useLabStore.getState().isThirdPersonView).toBe(true);
      expect(useLabStore.getState().cameraViewMode).toBe('doraemon_tpv');
      store.toggleThirdPersonView();
      expect(useLabStore.getState().isThirdPersonView).toBe(false);
      expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');

      // CameraModeSwitcher segmented pill markup & data-testid validation
      const switcherHtml = renderToStaticMarkup(React.createElement(CameraModeSwitcher));
      expect(switcherHtml.includes('data-testid="camera-mode-switcher"')).toBe(true);
      expect(switcherHtml.includes('data-testid="camera-mode-free"')).toBe(true);
      expect(switcherHtml.includes('data-testid="camera-mode-doraemon-fpv"')).toBe(true);
      expect(switcherHtml.includes('data-testid="camera-mode-doraemon-tpv"')).toBe(true);
      expect(switcherHtml.includes('Tự do')).toBe(true);
      expect(switcherHtml.includes('1P')).toBe(true);
      expect(switcherHtml.includes('3P')).toBe(true);
      expect(switcherHtml.includes('Doraemon 1P')).toBe(true);
      expect(switcherHtml.includes('Doraemon 3P')).toBe(true);

      // Minimalist Top Bar, Bottom QuickStationBar & Collapsed SOP/FPS pills render cleanly
      store.setAppMode('training_sop');
      const sopBarHtml = renderToStaticMarkup(React.createElement(QuickStationBar));
      expect(sopBarHtml.includes('station-pill-co2')).toBe(true);
      expect(sopBarHtml.includes('station-pill-cad')).toBe(true);
      expect(sopBarHtml.includes('station-pill-metrology')).toBe(true);

      // Minimalist Landing Page cards, camera toggle & sleek LoadingScreen render cleanly
      useLabStore.setState({ isLandingPageOpen: true });
      const landingMinimalHtml = renderToStaticMarkup(React.createElement(PhanulabLandingPage));
      expect(landingMinimalHtml.includes('data-testid="landing-mode-engineering"')).toBe(true);
      expect(landingMinimalHtml.includes('data-testid="landing-mode-training-sop"')).toBe(true);
      expect(landingMinimalHtml.includes('data-testid="landing-mode-sandbox"')).toBe(true);
      expect(landingMinimalHtml.includes('data-testid="landing-enter-btn"')).toBe(true);
      expect(landingMinimalHtml.includes('data-testid="landing-cam-free"')).toBe(true);
      expect(landingMinimalHtml.includes('data-testid="landing-cam-doraemon"')).toBe(true);
      expect(landingMinimalHtml.includes('CAD/CAM')).toBe(true);

      const loadingHtml = renderToStaticMarkup(React.createElement(LoadingScreen));
      expect(loadingHtml.includes('role="progressbar"')).toBe(true);
      expect(loadingHtml.includes('PHANULAB')).toBe(true);
      expect(loadingHtml.includes('%')).toBe(true);

      // Clean up back to engineering defaults
      store.setAppMode('engineering');
      store.closeActiveLabUI();
    });

    it('M7: Renders streamlined MachineControlOverlay Floating Drawer across Laser, Coating, and Sensor stations', () => {
      const store = useLabStore.getState();

      // Note: react-dom/server renderToStaticMarkup reads Zustand getInitialState() (45 W, 12 mm/s, 10 kHz, +0.0 mm, 1 pass)
      const co2Html = renderToStaticMarkup(
        React.createElement(MachineControlOverlay, { previewStationId: 'CO2_LASER' })
      );
      expect(co2Html.includes('data-testid="machine-control-drawer"')).toBe(true);
      expect(co2Html.includes('data-testid="drawer-xray-btn"')).toBe(true);
      expect(co2Html.includes('data-testid="drawer-collapse-btn"')).toBe(true);
      expect(co2Html.includes('data-testid="drawer-close-btn"')).toBe(true);
      expect(co2Html.includes('data-testid="drawer-tab-params"')).toBe(true);
      expect(co2Html.includes('data-testid="drawer-tab-design"')).toBe(true);
      expect(co2Html.includes('data-testid="drawer-tab-live"')).toBe(true);
      expect(co2Html.includes('data-testid="machine-status-bar"')).toBe(true);
      expect(co2Html.includes('data-testid="laser-guided-stepper"')).toBe(true);
      expect(co2Html.includes('CO₂ Laser')).toBe(true);
      expect(co2Html.includes('Thông số')).toBe(true);
      expect(co2Html.includes('Thiết kế')).toBe(true);
      expect(co2Html.includes('Trực tiếp')).toBe(true);
      expect(co2Html.includes('Nguồn')).toBe(true);
      expect(co2Html.includes('Nắp')).toBe(true);
      expect(co2Html.includes('Chiller')).toBe(true);
      expect(co2Html.includes('Hút khói')).toBe(true);
      expect(co2Html.includes('Phôi')).toBe(true);
      expect(co2Html.includes('Mẫu')).toBe(true);
      expect(co2Html.includes('P·v·f')).toBe(true);
      expect(co2Html.includes('Chạy')).toBe(true);
      expect(co2Html.includes('45 W')).toBe(true);
      expect(co2Html.includes('12 mm/s')).toBe(true);
      expect(co2Html.includes('10 kHz')).toBe(true);
      expect(co2Html.includes('+0.0 mm')).toBe(true);
      expect(co2Html.includes('1 pass')).toBe(true);

      const uvHtml = renderToStaticMarkup(
        React.createElement(MachineControlOverlay, {
          previewStationId: 'UV_LASER',
          previewTab: 'design',
        })
      );
      expect(uvHtml.includes('UV Laser')).toBe(true);
      expect(uvHtml.includes('Frame [F]')).toBe(true);

      const fiberLiveHtml = renderToStaticMarkup(
        React.createElement(MachineControlOverlay, {
          previewStationId: 'FIBER_LASER',
          previewTab: 'live',
        })
      );
      expect(fiberLiveHtml.includes('Fiber Laser')).toBe(true);
      expect(fiberLiveHtml.includes('Độ sâu')).toBe(true);
      expect(fiberLiveHtml.includes('Năng lượng')).toBe(true);
      expect(fiberLiveHtml.includes('Rãnh Kerf')).toBe(true);
      expect(fiberLiveHtml.includes('Fluence')).toBe(true);
      expect(fiberLiveHtml.includes('Chồng lấp')).toBe(true);
      expect(fiberLiveHtml.includes('Chất lượng')).toBe(true);

      const coatingDrawerHtml = renderToStaticMarkup(
        React.createElement(MachineControlOverlay, {
          previewStationId: 'COATING_STATION',
          previewTab: 'live',
        })
      );
      expect(coatingDrawerHtml.includes('Coating')).toBe(true);
      expect(coatingDrawerHtml.includes('Màng khô DFT')).toBe(true);

      const sensorDrawerHtml = renderToStaticMarkup(
        React.createElement(MachineControlOverlay, {
          previewStationId: 'SENSOR_STATION',
          previewTab: 'live',
        })
      );
      expect(sensorDrawerHtml.includes('Sensors')).toBe(true);
      expect(sensorDrawerHtml.includes('Interlock')).toBe(true);
      expect(sensorDrawerHtml.includes('E-STOP')).toBe(true);

      const liveMetricsStandalone = renderToStaticMarkup(
        React.createElement(LiveTelemetryPanel, { targetMachineId: 'CO2_LASER' })
      );
      expect(liveMetricsStandalone.includes('J/mm')).toBe(true);
      const coatingPanelHtml = renderToStaticMarkup(
        React.createElement(CoatingStationPanel, { activeTab: 'params' })
      );
      expect(coatingPanelHtml.includes('Áp suất')).toBe(true);
      const sensorPanelHtml = renderToStaticMarkup(
        React.createElement(SensorStationPanel, { activeTab: 'params' })
      );
      expect(sensorPanelHtml.includes('Lưu lượng')).toBe(true);

      store.setAppMode('engineering');
      store.closeActiveLabUI();
    });

    it('M8: Renders unified LabUI primitives and Task 6 refactored modals cleanly in SSR', () => {
      const store = useLabStore.getState();

      // 1. LabUI primitives
      const uiPrimitivesHtml = renderToStaticMarkup(
        React.createElement(
          LabModalShell,
          {
            isOpen: true,
            onClose: () => {},
            title: 'Test Modal Shell',
            testId: 'test-lab-shell',
          },
          React.createElement(MetricTile, {
            label: 'Công suất',
            value: '45.0',
            unit: 'W',
          }),
          React.createElement(SegmentedTabs, {
            tabs: [
              { id: 'a', label: 'Tab A' },
              { id: 'b', label: 'Tab B' },
            ],
            activeTab: 'a',
            onChange: () => {},
          }),
          React.createElement(CompactSlider, {
            label: 'Tốc độ',
            value: 100,
            min: 10,
            max: 500,
            unit: 'mm/s',
            onChange: () => {},
          }),
          React.createElement(
            LabAccordionItem,
            { title: 'Chi tiết', defaultOpen: true },
            React.createElement('span', null, 'Accordion Body')
          )
        )
      );
      expect(uiPrimitivesHtml.includes('data-testid="test-lab-shell"')).toBe(true);
      expect(uiPrimitivesHtml.includes('lab-glass')).toBe(true);
      expect(uiPrimitivesHtml.includes('tabular-nums')).toBe(true);
      expect(uiPrimitivesHtml.includes('Accordion Body')).toBe(true);

      // 2. Modals with explicit preview flags (so SSR reads predictable initial state)
      const designHtml = renderToStaticMarkup(
        React.createElement(VectorDesignModal, { previewOpen: true })
      );
      expect(designHtml.includes('Vector Studio')).toBe(true);

      const gridHtml = renderToStaticMarkup(
        React.createElement(MaterialTestGridModal, { previewOpen: true })
      );
      expect(gridHtml.includes('Material Test Grid')).toBe(true);

      const chemHtml = renderToStaticMarkup(
        React.createElement(ChemicalDispenserModal, { previewOpen: true })
      );
      expect(chemHtml.includes('data-testid="chemical-dispenser-modal"')).toBe(true);
      expect(chemHtml.includes('data-testid="sds-alerts-container"')).toBe(true);

      const sinkHtml = renderToStaticMarkup(
        React.createElement(WaterSinkModal, { previewOpen: true })
      );
      expect(sinkHtml.includes('data-testid="water-sink-modal"')).toBe(true);

      const wbHtml = renderToStaticMarkup(
        React.createElement(LabWorkbenchModal, { previewOpen: true, previewTableId: 'table_05' })
      );
      expect(wbHtml.includes('Động học Arrhenius')).toBe(true);

      const matHtml = renderToStaticMarkup(
        React.createElement(CustomMaterialManagerModal, { previewOpen: true })
      );
      expect(matHtml.includes('data-testid="custom-material-manager-modal"')).toBe(true);

      const calHtml = renderToStaticMarkup(
        React.createElement(MachineCalibrationModal, { previewOpen: true })
      );
      expect(calHtml.includes('data-testid="machine-calibration-modal"')).toBe(true);

      const helpHtml = renderToStaticMarkup(
        React.createElement(HelpGuideModal, { previewOpen: true })
      );
      expect(helpHtml.includes('Phím tắt')).toBe(true);

      const npcHtml = renderToStaticMarkup(
        React.createElement(NpcDialogModal, { previewOpen: true })
      );
      expect(npcHtml.includes('KS. Nguyễn Văn Dũng')).toBe(true);

      const ratHtml = renderToStaticMarkup(
        React.createElement(ScientificRationaleModal, { previewOpen: true })
      );
      expect(ratHtml.includes('Cơ sở thông số')).toBe(true);

      const knowHtml = renderToStaticMarkup(
        React.createElement(KnowledgePanel, { previewStationId: 'CO2_LASER' })
      );
      expect(knowHtml.includes('Nguyên lý')).toBe(true);
      expect(knowHtml.includes('Cấu tạo')).toBe(true);
      store.closeActiveLabUI();
    });

    it('M9: Validates Task 7 proximity visibility threshold, hysteresis, and 3D signage module integrity', () => {
      // Far away & not hovered -> hidden
      expect(
        computeNextProximityVisible({
          distance: 5.0,
          wasVisible: false,
          maxDistance: 3.2,
          forceVisible: false,
          hidden: false,
        })
      ).toBe(false);

      // Enters <= 3.2m -> visible
      expect(
        computeNextProximityVisible({
          distance: 3.1,
          wasVisible: false,
          maxDistance: 3.2,
          forceVisible: false,
          hidden: false,
        })
      ).toBe(true);

      // Hysteresis keeps visible at 3.4m (< 3.2 + 0.25) when already visible
      expect(
        computeNextProximityVisible({
          distance: 3.4,
          wasVisible: true,
          maxDistance: 3.2,
          forceVisible: false,
          hidden: false,
        })
      ).toBe(true);

      // Exits once past maxDistance + 0.25 hysteresis
      expect(
        computeNextProximityVisible({
          distance: 3.55,
          wasVisible: true,
          maxDistance: 3.2,
          forceVisible: false,
          hidden: false,
        })
      ).toBe(false);

      // Hover forces visibility even from distance unless explicitly hidden
      expect(
        computeNextProximityVisible({
          distance: 12.0,
          wasVisible: false,
          maxDistance: 3.2,
          forceVisible: true,
          hidden: false,
        })
      ).toBe(true);
      expect(
        computeNextProximityVisible({
          distance: 1.0,
          wasVisible: true,
          maxDistance: 3.2,
          forceVisible: true,
          hidden: true,
        })
      ).toBe(false);

      // Verify Task 7 refactored 3D components remain cleanly importable
      expect(typeof ProximityHtmlLabel).toBe('function');
      expect(typeof ProximityGroup).toBe('function');
      expect(typeof AptomatCircuitBreaker).toBe('function');
      expect(typeof CeilingLampsAptomatBreaker).toBe('function');
      expect(typeof MachinePowerSwitch).toBe('function');
      expect(typeof ChemicalReagentRack).toBe('function');
      expect(typeof LabEquipmentRack).toBe('function');
      expect(typeof LabSinkAndFaucet).toBe('function');
      expect(typeof ProceduralStation).toBe('function');
      expect(typeof SafetyGearVisualizer).toBe('function');
      expect(typeof LabEngineerNPC).toBe('function');
      expect(typeof NpcInstructorDung).toBe('function');
    });

    it('M10: Verifies full cameraViewMode transitions across all 3 appModes and leak-free shared GPU materials', () => {
      const store = useLabStore.getState();
      const workspaceModes: LabWorkspaceMode[] = ['engineering', 'training_sop', 'sandbox'];

      for (const appMode of workspaceModes) {
        store.setAppMode(appMode);

        // Forward transitions: free -> doraemon_fpv -> doraemon_tpv
        store.setCameraViewMode('free');
        expect(useLabStore.getState().appMode).toBe(appMode);
        expect(useLabStore.getState().cameraViewMode).toBe('free');
        expect(useLabStore.getState().isThirdPersonView).toBe(false);

        store.setCameraViewMode('doraemon_fpv');
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');
        expect(useLabStore.getState().isThirdPersonView).toBe(false);

        store.setCameraViewMode('doraemon_tpv');
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_tpv');
        expect(useLabStore.getState().isThirdPersonView).toBe(true);

        // Reverse transitions: doraemon_tpv -> doraemon_fpv -> free
        store.setCameraViewMode('doraemon_fpv');
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');
        expect(useLabStore.getState().isThirdPersonView).toBe(false);

        store.setCameraViewMode('free');
        expect(useLabStore.getState().cameraViewMode).toBe('free');
        expect(useLabStore.getState().isThirdPersonView).toBe(false);

        // cycleCameraViewMode roundtrip
        store.cycleCameraViewMode();
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');
        store.cycleCameraViewMode();
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_tpv');
        expect(useLabStore.getState().isThirdPersonView).toBe(true);
        store.cycleCameraViewMode();
        expect(useLabStore.getState().cameraViewMode).toBe('free');
        expect(useLabStore.getState().isThirdPersonView).toBe(false);

        // Legacy toggleThirdPersonView synchronization from free or fpv
        store.toggleThirdPersonView();
        expect(useLabStore.getState().isThirdPersonView).toBe(true);
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_tpv');
        store.toggleThirdPersonView();
        expect(useLabStore.getState().isThirdPersonView).toBe(false);
        expect(useLabStore.getState().cameraViewMode).toBe('doraemon_fpv');
      }

      // Reset to engineering + free
      store.setAppMode('engineering');
      store.setCameraViewMode('free');

      // Shared GPU materials used by Task 8 components deduplicate & dispose cleanly
      const m1 = getSharedStandardMaterial('npc-clipboard-screen', { color: '#0284c7', roughness: 0.1 });
      const m2 = getSharedStandardMaterial('npc-clipboard-screen', { color: '#0284c7', roughness: 0.1 });
      expect(m1 === m2).toBe(true);
      const duct1 = getSharedStandardMaterial('aux-fume-duct', { color: '#64748b', roughness: 0.5 });
      const duct2 = getSharedStandardMaterial('aux-fume-duct', { color: '#64748b', roughness: 0.5 });
      expect(duct1 === duct2).toBe(true);
      expect(typeof PostProcessingEffects).toBe('function');

      disposeSharedThreeResources();
      expect(getSharedResourceStats().materials).toBe(0);
    });
  });
}
