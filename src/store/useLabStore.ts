import { create } from 'zustand';
import type {
  CameraViewMode,
  ChillerStatus,
  EngineeringCameraTarget,
  GraphicsQuality,
  LabWorkspaceMode,
  MachineId,
  OperatorPPE,
  ProcessMode,
  StationId,
  TargetFps,
} from '../types/lab';
import {
  type ActionToast,
  type HeldItemType,
  playerWorldState,
} from './initialState';
import { createMachineSlice, type MachineSlice } from './slices/machineSlice';
import { createPhysicsSlice, type PhysicsSlice } from './slices/physicsSlice';
import { createChemistrySlice, type ChemistrySlice } from './slices/chemistrySlice';
import { createSpecimenSlice, type SpecimenSlice } from './slices/specimenSlice';
import { createPlayerAndUiSlice, type PlayerAndUiSlice } from './slices/playerAndUiSlice';
import { createSopSlice, type SopSlice } from './slices/sopSlice';

export type {
  StationId,
  MachineId,
  CameraViewMode,
  GraphicsQuality,
  LabWorkspaceMode,
  EngineeringCameraTarget,
  TargetFps,
  ProcessMode,
  OperatorPPE,
  ChillerStatus,
  ActionToast,
  HeldItemType,
  MachineSlice,
  PhysicsSlice,
  ChemistrySlice,
  SpecimenSlice,
  PlayerAndUiSlice,
  SopSlice,
};

export { playerWorldState };

/** Unified global Zustand state composed from domain slices. */
export type LabState = MachineSlice &
  PhysicsSlice &
  ChemistrySlice &
  SpecimenSlice &
  PlayerAndUiSlice &
  SopSlice;

/**
 * Primary simulation store combining machine hardware, physics/material models,
 * wet chemistry & spray coating, specimen inspection, player/UI state, and SOP training.
 */
export const useLabStore = create<LabState>()((...a) => ({
  ...createMachineSlice(...a),
  ...createPhysicsSlice(...a),
  ...createChemistrySlice(...a),
  ...createSpecimenSlice(...a),
  ...createPlayerAndUiSlice(...a),
  ...createSopSlice(...a),
}));
