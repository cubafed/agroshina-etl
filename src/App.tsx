import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { EndpointsScreen } from "@/components/endpoints/EndpointsScreen";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { DiagnosticsModal } from "@/components/layout/DiagnosticsModal";
import { LiveTailBar } from "@/components/layout/LiveTailBar";
import { MchdModal } from "@/components/layout/MchdModal";
import { ShortcutsModal } from "@/components/layout/ShortcutsModal";
import { SideNav } from "@/components/layout/SideNav";
import { SilkAmbientBackdrop } from "@/components/layout/SilkAmbientBackdrop";
import { ToastStack } from "@/components/layout/ToastStack";
import { TopHeader } from "@/components/layout/TopHeader";
import { MappingScreen } from "@/components/screen2/MappingScreen";
import { RegistryScreen } from "@/components/screen3/RegistryScreen";
import { CreateTransferModal } from "@/components/transfers/CreateTransferModal";
import { TransfersScreen } from "@/components/transfers/TransfersScreen";
import { SPRINGS } from "@/lib/motion";
import { AgroProvider, useAgro } from "@/store/AgroContext";

function AgroShell() {
  const { screen } = useAgro();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className="relative min-h-screen pb-14">
      {/* Apple Mesh Silk Animated Backdrop */}
      <SilkAmbientBackdrop />

      {/* Collapsible Dark Liquid Glass Sidebar */}
      <SideNav
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      {/* Fluid Workspace */}
      <motion.div
        initial={false}
        animate={{ paddingLeft: sidebarCollapsed ? 92 : 268 }}
        transition={SPRINGS.liquid}
        className="relative z-10 pr-4 pt-3"
      >
        <div className="mx-auto w-full max-w-[1320px]">
          <TopHeader />

          <main>
            <AnimatePresence mode="wait">
              {screen === "transfers" && <TransfersScreen key="screen-transfers" />}
              {screen === "endpoints" && <EndpointsScreen key="screen-endpoints" />}
              {screen === "schemas" && <MappingScreen key="screen-schemas" />}
              {screen === "registry" && <RegistryScreen key="screen-registry" />}
            </AnimatePresence>
          </main>
        </div>
      </motion.div>

      <LiveTailBar sidebarCollapsed={sidebarCollapsed} />
      <CommandPalette />
      <CreateTransferModal />
      <MchdModal />
      <ShortcutsModal />
      <DiagnosticsModal />
      <ToastStack />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AgroProvider>
        <AgroShell />
      </AgroProvider>
    </MotionConfig>
  );
}

export default App;
