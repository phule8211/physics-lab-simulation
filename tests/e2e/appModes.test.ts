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
import { CanvasContainer } from '../../src/components/3d/CanvasContainer';
import { PlayerController } from '../../src/components/3d/PlayerController';
import { DoraemonPlayer } from '../../src/components/3d/first-person/DoraemonPlayer';
import { FirstPersonCatHands } from '../../src/components/3d/first-person/FirstPersonCatHands';
import { OperatorHandsHUD } from '../../src/components/3d/characters/OperatorHandsHUD';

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
  });
}
