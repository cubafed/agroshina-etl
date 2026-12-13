import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { EndpointsScreen } from "@/components/endpoints/EndpointsScreen";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { CreateTransferModal } from "@/components/transfers/CreateTransferModal";
import { DiagnosticsModal } from "@/components/layout/DiagnosticsModal";
import { LiveTailBar } from "@/components/layout/LiveTailBar";
import { MchdModal } from "@/components/layout/MchdModal";
import { ShortcutsModal } from "@/components/layout/ShortcutsModal";
import { SideNav } from "@/components/layout/SideNav";
import { SilkAmbientBackdrop } from "@/components/layout/SilkAmbientBackdrop";
import { ToastStack } from "@/components/layout/ToastStack";
import { TopHeader } from "@/components/layout/TopHeader";
import { RegistryScreen } from "@/components/screen3/RegistryScreen";
import { MappingScreen } from "@/components/screen2/MappingScreen";
import { TransfersScreen } from "@/components/transfers/TransfersScreen";
import { TRANSITIONS } from "@/lib/motion";
import { AgroProvider, useAgro } from "@/store/AgroContext";

function AppShell() {
  const { screen } = useAgro();
  const [navCollapsed, setNavCollapsed] = useState(false);

  return (
    <div className="relative min-h-screen w-full overflow-x-clip text-[#141A17]">
      {/* Анимированный Шёлковый градиент (Apple) с GPU-композицией */}
      <SilkAmbientBackdrop />

      {/* Встроенный левый Quiet Rail (64px ↔ 224px) */}
      <SideNav
        collapsed={navCollapsed}
        onToggleCollapse={() => setNavCollapsed((v) => !v)}
      />

      {/* Основная рабочая область с плавной синхронизацией отступа под Rail */}
      <motion.div
        initial={false}
        animate={{ marginLeft: navCollapsed ? 64 : 224 }}
        transition={TRANSITIONS.railWidth}
        className="relative z-10 min-h-screen px-5 pb-6 pt-2 lg:px-7"
      >
        <div className="mx-auto max-w-[1360px]">
          <TopHeader />

          <main className="mt-1">
            <AnimatePresence mode="wait">
              {screen === "transfers" && <TransfersScreen key="transfers" />}
              {screen === "endpoints" && <EndpointsScreen key="endpoints" />}
              {screen === "schemas" && <MappingScreen key="schemas" />}
              {screen === "registry" && <RegistryScreen key="registry" />}
            </AnimatePresence>
          </main>
        </div>
      </motion.div>

      {/* Выдвижной Журнал событий (только при открытии, не перекрывает экран) */}
      <LiveTailBar />

      {/* Глобальные диалоги */}
      <CommandPalette />
      <DiagnosticsModal />
      <CreateTransferModal />
      <MchdModal />
      <ShortcutsModal />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AgroProvider>
        <AppShell />
      </AgroProvider>
    </MotionConfig>
  );
}
