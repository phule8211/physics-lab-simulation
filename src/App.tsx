import React, { useEffect } from 'react';
import { useLabStore } from './store/useLabStore';
import { CanvasContainer } from './components/3d/CanvasContainer';
import { CrosshairHUD } from './components/ui/CrosshairHUD';
import { KnowledgePanel } from './components/ui/KnowledgePanel';
import { MachineControlOverlay } from './components/ui/MachineControlOverlay';
import { VectorDesignModal } from './components/ui/VectorDesignModal';
import { SpecimenInspectionModal } from './components/ui/SpecimenInspectionModal';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { PerformanceStatsHUD } from './components/ui/PerformanceStatsHUD';
import { HelpGuideModal } from './components/ui/HelpGuideModal';
import { SettingsModal } from './components/ui/SettingsModal';
import { CustomMaterialManagerModal } from './components/ui/CustomMaterialManagerModal';
import { MachineCalibrationModal } from './components/ui/MachineCalibrationModal';
import { MaterialTestGridModal } from './components/ui/MaterialTestGridModal';
import { SopChecklistHUD } from './components/ui/SopChecklistHUD';
import { NpcDialogModal } from './components/ui/NpcDialogModal';
import { ChemicalDispenserModal } from './components/ui/ChemicalDispenserModal';
import { LabEquipmentRackModal } from './components/ui/LabEquipmentRackModal';
import { WaterSinkModal } from './components/ui/WaterSinkModal';
import { LabWorkbenchModal } from './components/ui/LabWorkbenchModal';
import { PhanulabLandingPage } from './components/ui/PhanulabLandingPage';
import { QuickStationBar } from './components/ui/QuickStationBar';
import { CameraModeSwitcher } from './components/ui/CameraModeSwitcher';

export function App() {
  // Global quick-close shortcut: pressing 'X' closes any active tab, modal, or machine inspection view
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ignore keypress if actively typing inside an input, textarea, or editable element
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      if (e.key.toLowerCase() === 'x') {
        const closed = useLabStore.getState().closeActiveLabUI();
        if (closed) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-lab-bg font-sans select-none touch-none">
      {/* 3D WebGL Canvas Layer */}
      <CanvasContainer />

      {/* Cluster 1 & 2: Floating Top Pills & Center Target Reticle */}
      <CrosshairHUD />

      {/* Cluster 3: Unified Bottom Floating Dock (QuickStationBar | CameraModeSwitcher) */}
      <div
        data-testid="bottom-floating-dock"
        className="pointer-events-none fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96vw]"
      >
        <div className="lab-glass pointer-events-auto rounded-full px-2 py-1 flex items-center gap-1 overflow-x-auto max-w-full">
          <QuickStationBar embedded />
          <span className="h-5 w-px bg-white/[0.1] mx-1 shrink-0" aria-hidden="true" />
          <CameraModeSwitcher embedded />
        </div>
      </div>

      {/* Inspection Sidebar Knowledge Panel (Direct root mount for uninterrupted scroll & tab clicks) */}
      <KnowledgePanel />

      {/* Interactive Machine Open/Close, Material Placement & Cut/Engrave Dock */}
      <MachineControlOverlay />

      {/* Interactive Vector CAD Design Studio Modal */}
      <VectorDesignModal />

      {/* Interactive Finished Specimen 3D Inspection Modal */}
      <SpecimenInspectionModal />

      {/* Custom Material Database & Machine Calibration Modals */}
      <CustomMaterialManagerModal />
      <MachineCalibrationModal />
      <MaterialTestGridModal />
      <SopChecklistHUD />

      {/* Real-time WebGL Diagnostics & FPS Stats HUD */}
      <PerformanceStatsHUD />

      {/* Interactive Keyboard Shortcuts & Laboratory Help Modal */}
      <HelpGuideModal />

      {/* Graphics Quality & Target FPS Settings Modal */}
      <SettingsModal />

      {/* 2nd Floor Interactive Stations Modals */}
      <NpcDialogModal />
      <ChemicalDispenserModal />
      <LabEquipmentRackModal />
      <WaterSinkModal />
      <LabWorkbenchModal />

      {/* Loading Progress Screen */}
      <LoadingScreen />

      {/* Phanulab Official Landing Page / Introduction */}
      <PhanulabLandingPage />
    </main>
  );
}

export default App;
