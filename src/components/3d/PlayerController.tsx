import React, { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useKeyboardControls } from '../../hooks/useKeyboardControls';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore, playerWorldState } from '../../store/useLabStore';
import { STATIONS } from '../../data/labConfig';
import { ALL_COLLIDERS, resolveMovementWithCollisions } from './CollisionManager';
import { CameraViewMode, MachineId, StationId } from '../../types/lab';
import { getGroundHeightAt, SECOND_FLOOR_STATIONS, LAB_TABLES, WALL_SWITCHES, MEZZANINE_CONFIG } from '../../data/staircaseConfig';
import { sound } from '../../utils/audioSystem';
const EYE_HEIGHT = 1.7;
const DORAEMON_EYE_HEIGHT = 1.18; // Eye height calibrated to FullBodyDoraemon head proportions (~1.15-1.25m)
const TPV_CAM_HEIGHT = 1.44;
const TPV_BACK_DISTANCE = 2.15;
const TPV_SHOULDER_OFFSET = 0.22;
const WALK_SPEED = 4.2;
const SPRINT_SPEED = 7.5;
const INTERACTION_DISTANCE = 3.2;

// Scratch reusable vectors for 60 FPS zero-allocation physics and interaction loops
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _moveDirection = new THREE.Vector3();
const _viewDir = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _adjustedLookAt = new THREE.Vector3();
const _thirdPersonPos = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _tempPos = new THREE.Vector3();
const _targetWorldPos = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Resolves third-person camera behind Doraemon without clipping into workshop walls/pillars/machines.
 */
function resolveTpvCameraCollision(
  originX: number,
  originZ: number,
  desiredX: number,
  desiredY: number,
  desiredZ: number,
  out: THREE.Vector3
): void {
  const camRadius = 0.24;
  const camFeetY = desiredY - 0.24;
  const camHeadY = desiredY + 0.24;
  const steps = 6;
  let safeX = originX;
  let safeZ = originZ;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const testX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(originX, desiredX, t), -9.4, 9.4);
    const testZ = THREE.MathUtils.clamp(THREE.MathUtils.lerp(originZ, desiredZ, t), -15.4, 11.4);
    let blocked = false;
    for (let c = 0; c < ALL_COLLIDERS.length; c++) {
      const box = ALL_COLLIDERS[c];
      if (camFeetY >= box.max[1] || camHeadY <= box.min[1]) continue;
      const closestX = Math.max(box.min[0], Math.min(testX, box.max[0]));
      const closestZ = Math.max(box.min[2], Math.min(testZ, box.max[2]));
      const dx = testX - closestX;
      const dz = testZ - closestZ;
      if (dx * dx + dz * dz < camRadius * camRadius) {
        blocked = true;
        break;
      }
    }
    if (blocked) break;
    safeX = testX;
    safeZ = testZ;
  }

  out.set(safeX, Math.max(0.35, desiredY), safeZ);
}

export function PlayerController() {
  const { camera, gl } = useThree();
  const keys = useKeyboardControls();

  const {
    appMode,
    mode,
    activeStationId,
    setHoveredStation,
    setPointerLocked,
    enterInspection,
    exitInspection,
    setSavedPlayerPosition,
    savedPlayerPosition,
    setMode,
    setCameraHeading,
    setPlayerElevation,
    isDesignModalOpen,
    isSpecimenModalOpen,
    isHelpModalOpen,
    isNpcDialogOpen,
    isChemicalModalOpen,
    isEquipmentModalOpen,
    isSinkModalOpen,
    isWorkbenchModalOpen,
    isLandingPageOpen,
    isSettingsModalOpen,
    isMaterialManagerOpen,
    isCalibrationModalOpen,
    isTestGridModalOpen,
  } = useLabStore(
    useShallow((s) => ({
      appMode: s.appMode,
      mode: s.mode,
      activeStationId: s.activeStationId,
      setHoveredStation: s.setHoveredStation,
      setPointerLocked: s.setPointerLocked,
      enterInspection: s.enterInspection,
      exitInspection: s.exitInspection,
      setSavedPlayerPosition: s.setSavedPlayerPosition,
      savedPlayerPosition: s.savedPlayerPosition,
      setMode: s.setMode,
      setCameraHeading: s.setCameraHeading,
      setPlayerElevation: s.setPlayerElevation,
      isDesignModalOpen: s.isDesignModalOpen,
      isSpecimenModalOpen: s.isSpecimenModalOpen,
      isHelpModalOpen: s.isHelpModalOpen,
      isNpcDialogOpen: s.isNpcDialogOpen,
      isChemicalModalOpen: s.isChemicalModalOpen,
      isEquipmentModalOpen: s.isEquipmentModalOpen,
      isSinkModalOpen: s.isSinkModalOpen,
      isWorkbenchModalOpen: s.isWorkbenchModalOpen,
      isLandingPageOpen: s.isLandingPageOpen,
      isSettingsModalOpen: s.isSettingsModalOpen,
      isMaterialManagerOpen: s.isMaterialManagerOpen,
      isCalibrationModalOpen: s.isCalibrationModalOpen,
      isTestGridModalOpen: s.isTestGridModalOpen,
    }))
  );

  const isAnyModalOpen =
    isLandingPageOpen ||
    isDesignModalOpen ||
    isSpecimenModalOpen ||
    isHelpModalOpen ||
    isNpcDialogOpen ||
    isChemicalModalOpen ||
    isEquipmentModalOpen ||
    isSinkModalOpen ||
    isWorkbenchModalOpen ||
    isSettingsModalOpen ||
    isMaterialManagerOpen ||
    isCalibrationModalOpen ||
    isTestGridModalOpen ||
    activeStationId !== null ||
    mode === 'INSPECTING';

  // Automatically release mouse pointer whenever any tab/modal opens or when leaving sandbox mode
  useEffect(() => {
    if ((isAnyModalOpen || appMode !== 'sandbox') && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isAnyModalOpen, appMode]);

  const velocity = useRef(new THREE.Vector3());
  const position = useRef(new THREE.Vector3(0, EYE_HEIGHT, 0));
  const isJumping = useRef(false);
  const verticalVelocity = useRef(0);

  // Transition animation references
  const transitionProgress = useRef(0);
  const startCameraPos = useRef(new THREE.Vector3());
  const targetCameraPos = useRef(new THREE.Vector3());
  const targetLookAt = useRef(new THREE.Vector3());

  // Inspection interactive orbit state
  const isDragging = useRef(false);
  const prevMouseX = useRef(0);
  const prevMouseY = useRef(0);
  const orbitYaw = useRef(0);
  const orbitPitch = useRef(0.25);
  const orbitRadius = useRef(2.5);
  const overviewYaw = useRef(0);
  const overviewPitch = useRef(0.32);
  const overviewRadius = useRef(13.8);
  const overviewLookAt = useRef(new THREE.Vector3(0, 1.0, -2.5));
  const reticleOffset = useRef({ x: 0, y: 0 });
  const prevCameraViewMode = useRef<CameraViewMode>(useLabStore.getState().cameraViewMode);
  const viewBlendRemaining = useRef(0);

  // Universal hand interaction handler: works whether hands are free or holding an item
  const executeInteraction = (targetId: StationId) => {
    const store = useLabStore.getState();
    playerWorldState.handTapTrigger++;

    if (targetId === 'aptomat_tube_lights') {
      store.toggleAptomat();
      sound.playRelayClick();
    } else if (targetId === 'aptomat_ceiling_lamps') {
      store.toggleCeilingLampsAptomat();
      sound.playRelayClick();
    } else if (targetId === 'npc_dung') {
      if (document.pointerLockElement) document.exitPointerLock();
      store.openNpcDialog();
    } else if (targetId === 'chemical_rack') {
      if (document.pointerLockElement) document.exitPointerLock();
      store.openChemicalModal();
    } else if (targetId === 'equipment_rack') {
      if (document.pointerLockElement) document.exitPointerLock();
      store.openEquipmentModal();
    } else if (targetId === 'lab_sink') {
      if (document.pointerLockElement) document.exitPointerLock();
      store.openSinkModal();
    } else if (targetId === 'computer_desk') {
      if (document.pointerLockElement) document.exitPointerLock();
      store.openDesignModal();
    } else if (typeof targetId === 'string' && targetId.startsWith('table_')) {
      if (document.pointerLockElement) document.exitPointerLock();
      store.openWorkbenchModal(targetId);
    } else if (targetId in STATIONS) {
      setSavedPlayerPosition([position.current.x, position.current.y, position.current.z]);
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      enterInspection(targetId as MachineId);
    }
  };

  // Keyboard shortcut listener (E, ESC, 1, 2, 3, 4)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if typing in an input, textarea, select, or contentEditable
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      const currentMode = useLabStore.getState().mode;
      const store = useLabStore.getState();

      // Check if any modal is currently active
      const anyModalOpen =
        store.isLandingPageOpen ||
        store.isDesignModalOpen ||
        store.isSpecimenModalOpen ||
        store.isHelpModalOpen ||
        store.isNpcDialogOpen ||
        store.isChemicalModalOpen ||
        store.isEquipmentModalOpen ||
        store.isSinkModalOpen ||
        store.isWorkbenchModalOpen ||
        store.isSettingsModalOpen;

      const requestLock = () => {
        if (useLabStore.getState().appMode !== 'sandbox') return;
        try {
          gl.domElement.requestPointerLock();
        } catch {
          // ignore
        }
      };

      // Tab: Toggle Knowledge Panel in machine inspection, or cycle nearby interactive targets when walking
      if (e.code === 'Tab') {
        const store = useLabStore.getState();
        if (store.activeStationId || currentMode === 'INSPECTING') {
          e.preventDefault();
          store.toggleKnowledgePanelCollapsed();
          return;
        }
        if (store.nearbyStations.length > 1) {
          e.preventDefault();
          store.cycleInteractiveTarget();
          return;
        }
      } else if (e.code === 'KeyQ') {
        const store = useLabStore.getState();
        if (store.nearbyStations.length > 1) {
          e.preventDefault();
          store.cycleInteractiveTarget();
          return;
        }
      }

      // Movement keys (WASD, arrows, space) control walking in Sandbox or whenever Doraemon view is active
      const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
      const isWalkControlEnabled = store.appMode === 'sandbox' || store.cameraViewMode !== 'free';
      if (isWalkControlEnabled && movementKeys.includes(e.code)) {
        if (currentMode === 'INSPECTING' || (currentMode === 'TRANSITIONING' && !store.activeStationId)) {
          exitInspection();
          store.dismissMachineDock();
          transitionProgress.current = 1.0;
        } else if (currentMode === 'WALKING') {
          store.dismissMachineDock();
        }

        if (store.appMode === 'sandbox' && !anyModalOpen && !document.pointerLockElement) {
          requestLock();
        }
      }

      if (e.code === 'KeyE') {
        const hovered = store.hoveredStationId;
        if ((store.appMode === 'sandbox' || store.cameraViewMode !== 'free') && hovered && currentMode === 'WALKING') {
          executeInteraction(hovered);
        }
      } else if (e.code === 'KeyX') {
        store.closeActiveLabUI();
      } else if (e.code === 'Escape') {
        // Auto-lock pointer upon stopping machine usage or closing panels
        if (store.isNpcDialogOpen) {
          store.closeNpcDialog();
          requestLock();
        } else if (store.isChemicalModalOpen) {
          store.closeChemicalModal();
          requestLock();
        } else if (store.isEquipmentModalOpen) {
          store.closeEquipmentModal();
          requestLock();
        } else if (store.isSinkModalOpen) {
          store.closeSinkModal();
          requestLock();
        } else if (store.isWorkbenchModalOpen) {
          store.closeWorkbenchModal();
          requestLock();
        } else if (store.isDesignModalOpen) {
          store.closeDesignModal();
          requestLock();
        } else if (store.isSpecimenModalOpen) {
          store.closeSpecimenModal();
          requestLock();
        } else if (store.isHelpModalOpen) {
          store.closeHelpModal();
          requestLock();
        } else if (currentMode === 'INSPECTING') {
          exitInspection();
          store.dismissMachineDock();
          requestLock();
        } else if (currentMode === 'WALKING') {
          // Pressing ESC dismisses machine dock and locks mouse pointer back to canvas
          store.dismissMachineDock();
          if (!document.pointerLockElement) {
            requestLock();
          }
        }
      } else if (e.code === 'Digit1') {
        if (document.pointerLockElement) document.exitPointerLock();
        enterInspection('CO2_LASER');
      } else if (e.code === 'Digit2') {
        if (document.pointerLockElement) document.exitPointerLock();
        enterInspection('UV_LASER');
      } else if (e.code === 'Digit3') {
        if (document.pointerLockElement) document.exitPointerLock();
        enterInspection('FIBER_LASER');
      } else if (e.code === 'Digit4') {
        if (document.pointerLockElement) document.exitPointerLock();
        enterInspection('SENSOR_STATION');
      } else if (e.code === 'Digit5') {
        if (document.pointerLockElement) document.exitPointerLock();
        enterInspection('COATING_STATION');
      } else if (e.code === 'Digit9') {
        if (store.appMode === 'sandbox' || store.cameraViewMode !== 'free') {
          useLabStore.getState().toggleThirdPersonView();
        }
      } else if (e.code === 'KeyV') {
        useLabStore.getState().cycleCameraViewMode();
      } else if (e.code === 'KeyP') {
        useLabStore.getState().toggleStats();
      } else if (e.code === 'KeyH') {
        useLabStore.getState().toggleHelpModal();
      } else if (e.code === 'KeyO') {
        useLabStore.getState().toggleLid();
      } else if (e.code === 'KeyC') {
        const store = useLabStore.getState();
        if (store.isCuttingJob) {
          store.stopCuttingJob();
        } else {
          store.startCuttingJob();
        }
      } else if (e.code === 'KeyM') {
        const mats = ['WOOD', 'ACRYLIC', 'STEEL', 'ALUMINUM', 'SILICON', 'GLASS'] as const;
        const currentMat = useLabStore.getState().selectedMaterial;
        const nextIdx = (mats.indexOf(currentMat as any) + 1) % mats.length;
        useLabStore.getState().setSelectedMaterial(mats[nextIdx]);
      } else if (e.code === 'KeyT') {
        if (document.pointerLockElement) document.exitPointerLock();
        useLabStore.getState().openDesignModal();
      } else if (e.code === 'KeyG') {
        if (document.pointerLockElement) document.exitPointerLock();
        useLabStore.getState().openSpecimenModal();
      } else if (e.code === 'KeyF') {
        const store = useLabStore.getState();
        if (store.isFraming) {
          store.stopFraming();
        } else {
          store.startFraming();
        }
      } else if (e.code === 'Space') {
        const store = useLabStore.getState();
        if (store.mode === 'INSPECTING' || store.isSpecimenModalOpen) {
          e.preventDefault();
          store.togglePartDetached();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enterInspection, exitInspection, setSavedPlayerPosition]);

  // Inspection & Engineering Overview Mouse Drag Orbit Events (zero PointerLock required)
  useEffect(() => {
    const dom = gl.domElement;

    const onMouseDown = (e: MouseEvent) => {
      const store = useLabStore.getState();
      const canOrbit =
        store.mode === 'INSPECTING' ||
        (store.appMode !== 'sandbox' && store.mode === 'WALKING' && !store.activeStationId);
      if (canOrbit && e.button === 0) {
        isDragging.current = true;
        prevMouseX.current = e.clientX;
        prevMouseY.current = e.clientY;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const store = useLabStore.getState();
      const deltaX = e.clientX - prevMouseX.current;
      const deltaY = e.clientY - prevMouseY.current;
      prevMouseX.current = e.clientX;
      prevMouseY.current = e.clientY;

      if (store.mode === 'INSPECTING') {
        orbitYaw.current -= deltaX * 0.006;
        orbitPitch.current = Math.max(
          0.05,
          Math.min(Math.PI / 2.3, orbitPitch.current + deltaY * 0.006)
        );
      } else if (
        store.appMode !== 'sandbox' &&
        store.mode === 'WALKING' &&
        !store.activeStationId &&
        store.cameraViewMode !== 'free'
      ) {
        // Free mouse-drag look for Doraemon 1P/3P when outside Sandbox PointerLock
        rotateCamera(-deltaX, -deltaY, 0.0042);
      } else if (store.appMode !== 'sandbox' && store.mode === 'WALKING' && !store.activeStationId) {
        overviewYaw.current -= deltaX * 0.0055;
        overviewPitch.current = Math.max(
          0.06,
          Math.min(Math.PI / 2.2, overviewPitch.current + deltaY * 0.0055)
        );
      }
    };

    const onMouseUp = () => {
      isDragging.current = false;
    };

    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [gl]);

  // Safe Camera Rotation Helper with strict NaN immunity & automatic recovery
  const rotateCamera = (dx: number, dy: number, factor: number) => {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;

    if (
      Number.isFinite(camera.quaternion.x) &&
      Number.isFinite(camera.quaternion.y) &&
      Number.isFinite(camera.quaternion.z) &&
      Number.isFinite(camera.quaternion.w)
    ) {
      _euler.setFromQuaternion(camera.quaternion);
    } else {
      // Safe recovery if camera quaternion was ever corrupted with NaN
      _euler.set(0, THREE.MathUtils.degToRad(180), 0);
    }

    _euler.y -= dx * factor;
    _euler.x -= dy * factor;
    // Clamp pitch to avoid gimbal flip (-82° to +82°)
    _euler.x = Math.max(-1.43, Math.min(1.43, _euler.x));

    camera.quaternion.setFromEuler(_euler);
  };

  // Unified Pointer, Mouse & Laptop Trackpad Look Controller
  useEffect(() => {
    let lastClientX: number | null = null;
    let lastClientY: number | null = null;

    const handlePointerMove = (e: MouseEvent | PointerEvent) => {
      const store = useLabStore.getState();
      // Only run free mouse-look in Sandbox walking mode; Engineering uses drag-orbit
      if (store.appMode !== 'sandbox' || store.mode !== 'WALKING') {
        lastClientX = null;
        lastClientY = null;
        return;
      }

      const isAnyModalCurrentlyOpen =
        store.isLandingPageOpen ||
        store.isDesignModalOpen ||
        store.isSpecimenModalOpen ||
        store.isHelpModalOpen ||
        store.isNpcDialogOpen ||
        store.isChemicalModalOpen ||
        store.isEquipmentModalOpen ||
        store.isSinkModalOpen ||
        store.isWorkbenchModalOpen ||
        store.isSettingsModalOpen;

      if (isAnyModalCurrentlyOpen) {
        lastClientX = null;
        lastClientY = null;
        return;
      }

      // If hovering over UI interactive controls when pointer is not locked, don't rotate
      if (
        !document.pointerLockElement &&
        e.target instanceof HTMLElement &&
        (e.target.closest('button') ||
          e.target.closest('input') ||
          e.target.closest('select') ||
          e.target.closest('textarea') ||
          e.target.closest('a') ||
          e.target.closest('[role="dialog"]') ||
          e.target.closest('.pointer-events-auto'))
      ) {
        lastClientX = null;
        lastClientY = null;
        return;
      }

      let dx = typeof e.movementX === 'number' && Number.isFinite(e.movementX) ? e.movementX : 0;
      let dy = typeof e.movementY === 'number' && Number.isFinite(e.movementY) ? e.movementY : 0;

      const currentX = e.clientX;
      const currentY = e.clientY;

      // On laptop trackpads or when unlocked, if movementX/Y is 0, compute delta from client coordinates
      if (!document.pointerLockElement || (dx === 0 && dy === 0)) {
        if (
          lastClientX !== null &&
          lastClientY !== null &&
          typeof currentX === 'number' &&
          typeof currentY === 'number'
        ) {
          const clientDx = currentX - lastClientX;
          const clientDy = currentY - lastClientY;
          if (dx === 0 && dy === 0) {
            dx = clientDx;
            dy = clientDy;
          }
        }
      }

      if (typeof currentX === 'number') lastClientX = currentX;
      if (typeof currentY === 'number') lastClientY = currentY;

      // Filter out large single-frame teleports (e.g. pointer lock enter/exit jump)
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120) {
        return;
      }

      if (dx !== 0 || dy !== 0) {
        rotateCamera(dx, dy, 0.0022);
      }
    };

    // Scroll wheel zoom (in Orbit / Inspect / Engineering Overview) & Sandbox trackpad swipe look
    const handleWheel = (e: WheelEvent) => {
      const store = useLabStore.getState();

      // Don't capture if user is scrolling inside a scrollable modal/dialog/overlay dock
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest('[role="dialog"]') ||
          e.target.closest('.overflow-y-auto') ||
          e.target.closest('.overflow-auto') ||
          e.target.closest('.pointer-events-auto'))
      ) {
        return;
      }

      if (store.mode === 'INSPECTING') {
        const deltaY = typeof e.deltaY === 'number' && Number.isFinite(e.deltaY) ? e.deltaY : 0;
        if (deltaY !== 0) {
          if (e.cancelable) e.preventDefault();
          orbitRadius.current = THREE.MathUtils.clamp(orbitRadius.current + deltaY * 0.0025, 1.1, 6.5);
        }
        return;
      }

      if (store.appMode !== 'sandbox' && store.mode === 'WALKING' && !store.activeStationId && store.cameraViewMode === 'free') {
        const deltaY = typeof e.deltaY === 'number' && Number.isFinite(e.deltaY) ? e.deltaY : 0;
        if (deltaY !== 0) {
          if (e.cancelable) e.preventDefault();
          overviewRadius.current = THREE.MathUtils.clamp(overviewRadius.current + deltaY * 0.008, 1.6, 18.0);
        }
        return;
      }

      if (store.appMode !== 'sandbox' || store.mode !== 'WALKING') return;

      const isAnyModalCurrentlyOpen =
        store.isLandingPageOpen ||
        store.isDesignModalOpen ||
        store.isSpecimenModalOpen ||
        store.isHelpModalOpen ||
        store.isNpcDialogOpen ||
        store.isChemicalModalOpen ||
        store.isEquipmentModalOpen ||
        store.isSinkModalOpen ||
        store.isWorkbenchModalOpen ||
        store.isSettingsModalOpen;

      if (isAnyModalCurrentlyOpen) return;

      // Don't capture if user is scrolling inside a scrollable modal/dialog
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest('[role="dialog"]') ||
          e.target.closest('.overflow-y-auto') ||
          e.target.closest('.overflow-auto'))
      ) {
        return;
      }

      let deltaX = typeof e.deltaX === 'number' && Number.isFinite(e.deltaX) ? e.deltaX : 0;
      let deltaY = typeof e.deltaY === 'number' && Number.isFinite(e.deltaY) ? e.deltaY : 0;

      // If shiftKey is held, swap axis
      if (e.shiftKey && deltaX === 0) {
        deltaX = deltaY;
        deltaY = 0;
      }

      // Normalize trackpad wheel sensitivity
      deltaX = THREE.MathUtils.clamp(deltaX, -80, 80);
      deltaY = THREE.MathUtils.clamp(deltaY, -80, 80);

      if (deltaX !== 0 || deltaY !== 0) {
        if (e.cancelable) e.preventDefault();
        rotateCamera(deltaX, deltaY, 0.0016);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [camera]);

  // Canvas click to lock pointer when in walking mode
  useEffect(() => {
    const handleCanvasClick = (e: MouseEvent) => {
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest('button') ||
          e.target.closest('input') ||
          e.target.closest('select') ||
          e.target.closest('textarea') ||
          e.target.closest('a') ||
          e.target.closest('[role="dialog"]') ||
          e.target.closest('.pointer-events-auto'))
      ) {
        return;
      }

      const store = useLabStore.getState();
      const isAnyModalCurrentlyOpen =
        store.isLandingPageOpen ||
        store.isDesignModalOpen ||
        store.isSpecimenModalOpen ||
        store.isHelpModalOpen ||
        store.isNpcDialogOpen ||
        store.isChemicalModalOpen ||
        store.isEquipmentModalOpen ||
        store.isSinkModalOpen ||
        store.isWorkbenchModalOpen ||
        store.mode === 'INSPECTING';

      if (store.appMode === 'sandbox' && store.mode === 'WALKING' && !isAnyModalCurrentlyOpen) {
        if (!document.pointerLockElement) {
          try {
            const p = gl.domElement.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {}
          return;
        }

        if (store.hoveredStationId) {
          executeInteraction(store.hoveredStationId);
          return;
        }
      }
    };

    const handleBlur = () => {
      keys.current = { forward: false, backward: false, left: false, right: false, sprint: false, jump: false };
    };

    window.addEventListener('click', handleCanvasClick);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('click', handleCanvasClick);
      window.removeEventListener('blur', handleBlur);
    };
  }, [gl]);

  // Set initial camera position
  useEffect(() => {
    camera.position.set(position.current.x, position.current.y, position.current.z);
  }, [camera]);

  // Synchronize browser pointer lock state to Zustand store
  useEffect(() => {
    const handlePointerLockChange = () => {
      const isLocked = document.pointerLockElement !== null;
      setPointerLocked(isLocked);
    };

    document.addEventListener('pointerlockchange', handlePointerLockChange);
    handlePointerLockChange();

    return () => {
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
    };
  }, [setPointerLocked]);

useFrame((_, delta) => {
  const dt = Math.min(delta, 0.1);

  // Check if any teleportation is requested (e.g. from Mobile Floor toggle or Station quick select)
  const currentTeleport = useLabStore.getState().teleportTarget;
  if (currentTeleport) {
    position.current.set(currentTeleport[0], currentTeleport[1], currentTeleport[2]);
    camera.position.set(currentTeleport[0], currentTeleport[1], currentTeleport[2]);
    velocity.current.set(0, 0, 0);
    verticalVelocity.current = 0;
    isJumping.current = false;
    useLabStore.getState().clearTeleportTarget();
  }

  // MODE 1: INSPECTION TRANSITION (LERP TO / FROM STATION)
  if (mode === 'TRANSITIONING') {
    transitionProgress.current += dt * 1.6; // ~0.65s transition
    const t = Math.min(transitionProgress.current, 1);
    // Smooth ease-in-out cubic
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    if (activeStationId) {
      // Moving TO the station
      const station = STATIONS[activeStationId];
      if (transitionProgress.current <= dt * 1.6) {
        startCameraPos.current.copy(camera.position);
        targetCameraPos.current.set(...station.inspectCameraPosition);
        targetLookAt.current.set(...station.inspectLookAt);

        // Reset orbit angles to station default
        const dx = station.inspectCameraPosition[0] - station.inspectLookAt[0];
        const dz = station.inspectCameraPosition[2] - station.inspectLookAt[2];
        orbitYaw.current = Math.atan2(dx, dz);
        orbitRadius.current = Math.sqrt(dx * dx + dz * dz);
        orbitPitch.current = Math.asin(
          (station.inspectCameraPosition[1] - station.inspectLookAt[1]) /
          Math.max(0.1, orbitRadius.current)
        );
      }

      camera.position.lerpVectors(startCameraPos.current, targetCameraPos.current, ease);
      camera.lookAt(targetLookAt.current);

      if (t >= 1) {
        transitionProgress.current = 0;
        setMode('INSPECTING');
      }
    } else {
      // Returning BACK to player's walking position
      if (transitionProgress.current <= dt * 1.6) {
        startCameraPos.current.copy(camera.position);
        targetCameraPos.current.set(savedPlayerPosition[0], EYE_HEIGHT, savedPlayerPosition[2]);
      }

      camera.position.lerpVectors(startCameraPos.current, targetCameraPos.current, ease);

      if (t >= 1) {
        transitionProgress.current = 0;
        position.current.set(savedPlayerPosition[0], EYE_HEIGHT, savedPlayerPosition[2]);
        camera.position.copy(position.current);
        setMode('WALKING');
      }
    }
    return;
  }

  // MODE 2: INSPECTING MODE (Supports interactive mouse drag orbit around machine)
  if (mode === 'INSPECTING') {
    if (activeStationId) {
      const station = STATIONS[activeStationId];
      const lookAt = station.inspectLookAt;
      const r = orbitRadius.current;

      // Spherical to Cartesian relative to machine center
      const x = lookAt[0] + r * Math.cos(orbitPitch.current) * Math.sin(orbitYaw.current);
      const y = Math.max(0.2, lookAt[1] + r * Math.sin(orbitPitch.current));
      const z = lookAt[2] + r * Math.cos(orbitPitch.current) * Math.cos(orbitYaw.current);

      // Frame offset: Shift focal target rightwards so the machine is centered in the visible left 60% of screen (avoiding KnowledgePanel occlusion)
      _forward.set(lookAt[0] - x, 0, lookAt[2] - z).normalize();
      _right.crossVectors(_forward, _up).normalize();
      _adjustedLookAt.set(lookAt[0], lookAt[1], lookAt[2]).addScaledVector(_right, 0.32 * r);

      _tempPos.set(x, y, z);
      camera.position.lerp(_tempPos, 0.15);
      camera.lookAt(_adjustedLookAt.x, _adjustedLookAt.y, _adjustedLookAt.z);
    }
    return;
  }

  // MODE 3: ENGINEERING ORBIT OVERVIEW OR SANDBOX / UNIFIED DORAEMON WALKING
  if (mode === 'WALKING') {
    const storeStateLoop = useLabStore.getState();
    const currentCameraViewMode = storeStateLoop.cameraViewMode;

    // Detect camera view transitions and activate smooth THREE.MathUtils.damp blend
    if (prevCameraViewMode.current !== currentCameraViewMode) {
      const wasOverviewFree =
        prevCameraViewMode.current === 'free' && storeStateLoop.appMode !== 'sandbox';
      prevCameraViewMode.current = currentCameraViewMode;
      viewBlendRemaining.current = 0.75;

      // Align downward-pitched overview angle cleanly to level horizon when entering Doraemon view
      if (wasOverviewFree && currentCameraViewMode !== 'free') {
        _euler.setFromQuaternion(camera.quaternion, 'YXZ');
        _euler.x = THREE.MathUtils.clamp(_euler.x, -0.35, 0.35);
        _euler.z = 0;
        camera.quaternion.setFromEuler(_euler);
      }
    }

    if (viewBlendRemaining.current > 0) {
      viewBlendRemaining.current = Math.max(0, viewBlendRemaining.current - dt);
    }

    // Engineering / Training SOP free-orbit camera without Pointer Lock FPS
    if (storeStateLoop.appMode !== 'sandbox' && currentCameraViewMode === 'free' && !activeStationId) {
      const target = storeStateLoop.engineeringCameraTarget;
      if (target) {
        overviewLookAt.current.set(...target.lookAt);
        const dx = target.position[0] - target.lookAt[0];
        const dy = target.position[1] - target.lookAt[1];
        const dz = target.position[2] - target.lookAt[2];
        const dist = Math.max(0.8, Math.hypot(dx, dy, dz));
        overviewRadius.current = dist;
        overviewYaw.current = Math.atan2(dx, dz);
        overviewPitch.current = Math.max(
          0.06,
          Math.min(Math.PI / 2.2, Math.asin(Math.max(-0.98, Math.min(0.98, dy / dist))))
        );
        storeStateLoop.setEngineeringCameraTarget(null);
      }

      const r = overviewRadius.current;
      const x = overviewLookAt.current.x + r * Math.cos(overviewPitch.current) * Math.sin(overviewYaw.current);
      const y = Math.max(0.4, overviewLookAt.current.y + r * Math.sin(overviewPitch.current));
      const z = overviewLookAt.current.z + r * Math.cos(overviewPitch.current) * Math.cos(overviewYaw.current);

      _tempPos.set(
        THREE.MathUtils.clamp(x, -9.2, 9.2),
        THREE.MathUtils.clamp(y, 0.4, 7.6),
        THREE.MathUtils.clamp(z, -15.0, 11.4)
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _tempPos.x, 8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _tempPos.y, 8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _tempPos.z, 8, dt);
      camera.lookAt(overviewLookAt.current);

      camera.getWorldDirection(_viewDir);
      const heading = Math.round(((Math.atan2(_viewDir.x, -_viewDir.z) * 180) / Math.PI + 360) % 360);
      setCameraHeading(heading);
      return;
    }

    _moveDirection.set(0, 0, 0);
    const isSprinting = keys.current.sprint;
    const currentSpeed = isSprinting ? SPRINT_SPEED : WALK_SPEED;

    // Extract forward and right vectors from camera (ignoring vertical pitch)
    camera.getWorldDirection(_forward);
    _forward.y = 0;
    _forward.normalize();

    _right.crossVectors(camera.up, _forward).normalize().negate();

    if (keys.current.forward) _moveDirection.add(_forward);
    if (keys.current.backward) _moveDirection.sub(_forward);
    if (keys.current.right) _moveDirection.add(_right);
    if (keys.current.left) _moveDirection.sub(_right);

    if (_moveDirection.lengthSq() > 0) {
      _moveDirection.normalize();
      velocity.current.x = _moveDirection.x * currentSpeed;
      velocity.current.z = _moveDirection.z * currentSpeed;
    } else {
      velocity.current.x *= Math.max(0, 1 - dt * 12);
      velocity.current.z *= Math.max(0, 1 - dt * 12);
    }

    // Resolve AABB collisions with wall sliding (radius 0.32m for smooth passage)
    const intendedPos: [number, number, number] = [
      position.current.x + velocity.current.x * dt,
      position.current.y,
      position.current.z + velocity.current.z * dt,
    ];

    const npcDungPos = useLabStore.getState().npcDungPosition;
    const resolvedPos = resolveMovementWithCollisions(
      [position.current.x, position.current.y, position.current.z],
      intendedPos,
      0.32,
      true,
      npcDungPos ? { x: npcDungPos[0], y: npcDungPos[1], z: npcDungPos[2], radius: 0.35, isEyeHeight: false } : null
    );

    position.current.set(resolvedPos[0], resolvedPos[1], resolvedPos[2]);

    // Calculate ground height & stair elevation under player (height-aware)
    const currentFootY = position.current.y - EYE_HEIGHT;
    const targetGround = getGroundHeightAt(position.current.x, position.current.z, currentFootY);
    setPlayerElevation(targetGround);
    const targetEyeY = targetGround + EYE_HEIGHT;

    // Calculate 3D Compass Heading (0 - 360°)
    camera.getWorldDirection(_viewDir);
    // In Three.js: -Z is North (0°), +X is East (90°), +Z is South (180°), -X is West (270°)
    const heading = Math.round(((Math.atan2(_viewDir.x, -_viewDir.z) * 180 / Math.PI) + 360) % 360);
    setCameraHeading(heading);

    // Jump & gravity physics (only when walking freely and modals not open)
    const isModalOpen = useLabStore.getState().isSpecimenModalOpen;
    if (keys.current.jump && !isJumping.current && !isModalOpen) {
      isJumping.current = true;
      verticalVelocity.current = 4.2;
    }

    if (isJumping.current) {
      verticalVelocity.current -= 14 * dt;
      position.current.y += verticalVelocity.current * dt;
      if (position.current.y <= targetEyeY) {
        position.current.y = targetEyeY;
        isJumping.current = false;
        verticalVelocity.current = 0;
      }
    } else {
      // Step up or down stairs smoothly and responsive to player motion
      if (targetEyeY > position.current.y) {
        position.current.y = Math.min(targetEyeY, position.current.y + dt * 18.0);
      } else {
        position.current.y = THREE.MathUtils.lerp(
          position.current.y,
          targetEyeY,
          Math.min(1, dt * 18)
        );
      }
    }

    const isMoving =
      velocity.current.x * velocity.current.x + velocity.current.z * velocity.current.z > 0.05;
    playerWorldState.x = position.current.x;
    playerWorldState.y = position.current.y;
    playerWorldState.z = position.current.z;
    playerWorldState.isMoving = isMoving;

    const camYaw = Math.atan2(_viewDir.x, _viewDir.z);
    playerWorldState.yaw = camYaw;

    if (isMoving) {
      playerWorldState.moveAngle = Math.atan2(velocity.current.x, velocity.current.z);
    }
    // When stopped, Doraemon retains his orientation so player can orbit camera around him to view his face and body!

    const footGroundY = position.current.y - EYE_HEIGHT;
    const isBlendingView = viewBlendRemaining.current > 0;

    if (currentCameraViewMode === 'doraemon_tpv') {
      // Smooth third-person over-shoulder camera behind Doraemon with wall/obstacle collision avoidance
      const horizLen = Math.hypot(_viewDir.x, _viewDir.z) || 1;
      const fwdX = _viewDir.x / horizLen;
      const fwdZ = _viewDir.z / horizLen;
      const rightX = -fwdZ;
      const rightZ = fwdX;

      const rawTpvX = position.current.x - fwdX * TPV_BACK_DISTANCE + rightX * TPV_SHOULDER_OFFSET;
      const rawTpvY = footGroundY + TPV_CAM_HEIGHT - _viewDir.y * 0.45;
      const rawTpvZ = position.current.z - fwdZ * TPV_BACK_DISTANCE + rightZ * TPV_SHOULDER_OFFSET;

      resolveTpvCameraCollision(
        position.current.x,
        position.current.z,
        rawTpvX,
        rawTpvY,
        rawTpvZ,
        _thirdPersonPos
      );

      const followLambda = isBlendingView ? 10 : 16;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _thirdPersonPos.x, followLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _thirdPersonPos.y, followLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _thirdPersonPos.z, followLambda, dt);
    } else if (currentCameraViewMode === 'doraemon_fpv') {
      // Doraemon eye-level view (~1.18m calibrated to FullBodyDoraemon proportions)
      _desiredCamPos.set(position.current.x, footGroundY + DORAEMON_EYE_HEIGHT, position.current.z);
      if (isBlendingView) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 12, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 12, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 12, dt);
      } else {
        camera.position.copy(_desiredCamPos);
      }
    } else {
      // Free FPS eye height (1.7m)
      if (isBlendingView) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, position.current.x, 12, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, position.current.y, 12, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, position.current.z, 12, dt);
      } else {
        camera.position.copy(position.current);
      }
    }

    // Multi-Target Proximity Detection: Collect all interactive stations in range
    const nearbyCandidates: { id: StationId; dist: number; dot: number }[] = [];

    camera.getWorldDirection(_aimDir);
    _aimDir.y = 0;
    _aimDir.normalize();

    // Ground floor stations
    for (const st of Object.values(STATIONS)) {
      const dx = st.position[0] - position.current.x;
      const dz = st.position[2] - position.current.z;
      const dy = Math.abs(position.current.y - (st.position[1] + EYE_HEIGHT));
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < INTERACTION_DISTANCE && dy < 1.5) {
        const dot = (dx * _aimDir.x + dz * _aimDir.z) / (dist || 1);
        const isFacing = dist < 2.4 ? dot > 0.1 : dot > 0.35;
        if (isFacing) {
          nearbyCandidates.push({ id: st.id, dist, dot });
        }
      }
    }

    // Ground floor Wall Switches (Aptomat CB-01 & CB-02 on North Wall)
    if (position.current.y < 2.5) {
      for (const sw of Object.values(WALL_SWITCHES)) {
        const dx = sw.position[0] - position.current.x;
        const dz = sw.position[2] - position.current.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < 4.2) {
          const dot = (dx * _aimDir.x + dz * _aimDir.z) / (dist || 1);
          // Facing check: player must be looking towards the switch
          if (dot > 0.2) {
            nearbyCandidates.push({ id: sw.id, dist, dot });
          }
        }
      }
    }

    // Floor 2 stations
    if (position.current.y > 2.0) {
      const npcPos = useLabStore.getState().npcDungPosition || SECOND_FLOOR_STATIONS.NPC_DUNG.position;
      for (const st of Object.values(SECOND_FLOOR_STATIONS)) {
        const targetPos = st.id === 'npc_dung' ? npcPos : st.position;
        const dx = targetPos[0] - position.current.x;
        const dz = targetPos[2] - position.current.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        const maxDist = st.id === 'chemical_rack' ? 3.8 : 3.0;

        if (dist < maxDist) {
          const dot = (dx * _aimDir.x + dz * _aimDir.z) / (dist || 1);
          const isFacing = dist < 1.8 ? dot > -0.2 : dot > 0.2;
          if (isFacing) {
            nearbyCandidates.push({ id: st.id, dist, dot });
          }
        }
      }

      // Check proximity to all 10 Lab Workbenches
      for (const tb of LAB_TABLES) {
        const dx = tb.position[0] - position.current.x;
        const dz = tb.position[2] - position.current.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 2.4) {
          const dot = (dx * _aimDir.x + dz * _aimDir.z) / (dist || 1);
          if (dot > 0.2) {
            nearbyCandidates.push({ id: tb.id as StationId, dist, dot });
          }
        }
      }
    }

    // Helper: Obtain 3D interaction anchor point for any station
    const getTargetWorldPos = (id: StationId): THREE.Vector3 | null => {
      if (id in STATIONS) {
        const s = STATIONS[id as MachineId];
        return _targetWorldPos.set(s.position[0], s.position[1] + 0.9, s.position[2]);
      }
      if (id === 'aptomat_tube_lights') {
        return _targetWorldPos.set(WALL_SWITCHES.aptomat_tube_lights.position[0], 1.55, WALL_SWITCHES.aptomat_tube_lights.position[2]);
      }
      if (id === 'aptomat_ceiling_lamps') {
        return _targetWorldPos.set(WALL_SWITCHES.aptomat_ceiling_lamps.position[0], 1.55, WALL_SWITCHES.aptomat_ceiling_lamps.position[2]);
      }
      if (id === 'npc_dung') {
        const pos = useLabStore.getState().npcDungPosition || SECOND_FLOOR_STATIONS.NPC_DUNG.position;
        return _targetWorldPos.set(pos[0], pos[1] + 1.2, pos[2]);
      }
      if (id === 'chemical_rack') {
        const pos = SECOND_FLOOR_STATIONS.CHEMICAL_RACK.position;
        return _targetWorldPos.set(pos[0], MEZZANINE_CONFIG.floorY + 1.1, pos[2]);
      }
      if (id === 'equipment_rack') {
        return _targetWorldPos.set(7.5, MEZZANINE_CONFIG.floorY + 1.1, 9.8);
      }
      if (id === 'lab_sink') {
        return _targetWorldPos.set(0.0, MEZZANINE_CONFIG.floorY + 1.0, 9.8);
      }
      if (id === 'computer_desk') {
        return _targetWorldPos.set(-6.0, MEZZANINE_CONFIG.floorY + 0.9, 9.8);
      }
      if (typeof id === 'string' && id.startsWith('table_')) {
        const tb = LAB_TABLES.find((t) => t.id === id);
        if (tb) return _targetWorldPos.set(tb.position[0], tb.position[1] + 0.85, tb.position[2]);
      }
      return null;
    };

    // Project candidates to screen coordinates to compute secondary auto-aim radius
    const enrichedCandidates: {
      id: StationId;
      dist: number;
      dot: number;
      screenX?: number;
      screenY?: number;
      screenDist?: number;
    }[] = nearbyCandidates.map((cand) => {
      const worldPos = getTargetWorldPos(cand.id);
      if (!worldPos) return cand;
      _tempPos.copy(worldPos).project(camera);
      if (_tempPos.z < 1.0) {
        const screenDist = Math.hypot(_tempPos.x, _tempPos.y);
        return {
          ...cand,
          screenX: _tempPos.x,
          screenY: _tempPos.y,
          screenDist,
        };
      }
      return cand;
    });

    // Prioritize candidates closest to screen center (within auto-aim cone) to prevent rapid flickering
    enrichedCandidates.sort((a, b) => {
      if (a.screenDist !== undefined && b.screenDist !== undefined) {
        if (a.screenDist < 0.28 && b.screenDist < 0.28) {
          return a.screenDist - b.screenDist;
        }
      }
      const scoreA = a.dot * 3.5 - a.dist * 0.8;
      const scoreB = b.dot * 3.5 - b.dist * 0.8;
      return scoreB - scoreA;
    });

    // Magnetism target calculation for center reticle pointer
    const bestScreenCand = enrichedCandidates.find(
      (c) => c.screenDist !== undefined && c.screenDist < 0.26
    );
    let targetPixelX = 0;
    let targetPixelY = 0;

    if (
      bestScreenCand &&
      bestScreenCand.screenX !== undefined &&
      bestScreenCand.screenY !== undefined
    ) {
      const maxPull = 40; // Max auto-aim magnetic pull offset in pixels
      targetPixelX = THREE.MathUtils.clamp(
        bestScreenCand.screenX * (gl.domElement.clientWidth * 0.35),
        -maxPull,
        maxPull
      );
      targetPixelY = THREE.MathUtils.clamp(
        -bestScreenCand.screenY * (gl.domElement.clientHeight * 0.35),
        -maxPull,
        maxPull
      );
    }

    // Smoothly interpolate reticle offset toward target (damp back to 0,0 when looking away)
    reticleOffset.current.x = THREE.MathUtils.damp(
      reticleOffset.current.x,
      targetPixelX,
      16,
      dt
    );
    reticleOffset.current.y = THREE.MathUtils.damp(
      reticleOffset.current.y,
      targetPixelY,
      16,
      dt
    );

    // Apply hardware-accelerated transform directly to DOM element (0 React re-renders)
    const reticleEl = document.getElementById('hud-center-reticle');
    if (reticleEl) {
      const rx = reticleOffset.current.x;
      const ry = reticleOffset.current.y;
      reticleEl.style.transform = `translate(calc(-50% + ${rx.toFixed(1)}px), calc(-50% + ${ry.toFixed(1)}px))`;
    }

    const nearbyIds = enrichedCandidates.map((c) => c.id);

    const storeState = useLabStore.getState();

    // Performance optimization: Only sync nearbyStations when array contents change
    const prevNearby = storeState.nearbyStations;
    const isNearbyEqual =
      prevNearby.length === nearbyIds.length &&
      prevNearby.every((id, idx) => id === nearbyIds[idx]);
    if (!isNearbyEqual) {
      useLabStore.getState().setNearbyStations(nearbyIds);
    }

    const activeIdx = Math.min(storeState.activeTargetIndex, Math.max(0, enrichedCandidates.length - 1));
    const activeCandidate = enrichedCandidates[activeIdx] || null;
    const closestStation: StationId | null = activeCandidate ? activeCandidate.id : null;
    const activeDistance: number | null =
      activeCandidate && activeCandidate.dist !== null ? Number(activeCandidate.dist.toFixed(1)) : null;

    // Performance optimization: Only update hovered station when hovered target or 0.1m rounded distance changes
    if (
      storeState.hoveredStationId !== closestStation ||
      storeState.hoveredDistance !== activeDistance
    ) {
      setHoveredStation(closestStation, activeDistance);
    }
    }
  });

  return null;
}
