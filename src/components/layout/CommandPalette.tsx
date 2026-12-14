import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Keyboard, Moon, Plus, ScrollText, ShieldCheck, SlidersHorizontal, Sun } from "lucide-react";
import {
  KlDatabase,
  KlGitBranch,
  KlSearch,
  KlTable,
  KlWorkflow,
} from "@/components/icons";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";

interface CmdItem {
  id: string;
  group: string;
  label: string;
  meta: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const {
    dataMode,
    setDataMode,
    theme,
    toggleTheme,
    commandOpen,
    setCommandOpen,
    setScreen,
    setDiagnosticsOpen,
    setCreateTransferOpen,
    setMchdModalOpen,
    setShortcutsOpen,
    liveTailOpen,
    setLiveTailOpen,
    transfers,
    setActiveTransferId,
    endpoints,
    docs,
    setActiveDrawerDocId,
    navigateToRegistryFiltered,
  } = useAgro();

  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery("");
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [commandOpen]);

  const allItems = useMemo<CmdItem[]>(() => {
    const items: CmdItem[] = [
      {
        id: "act-mode-toggle",
        group: "Быстрые действия",
        label: dataMode === "demo" ? "Переключить на реальные данные" : "Переключить на демо-режим",
        meta: dataMode === "demo" ? "Рабочий режим без моков (CSV/JSON, ФЛК, экспорт XML)" : "Интерактивный демо-контур Кубань-Агро",
        icon: <ArrowLeftRight className="h-3.5 w-3.5" />,
        run: () => setDataMode(dataMode === "demo" ? "live" : "demo"),
      },
      {
        id: "act-create-transfer",
        group: "Быстрые действия",
        label: "Создать новый трансфер",
        meta: "Подключить 1С, весовую или СЕЛЭКС к 1–4 ФГИС",
        icon: <Plus className="h-3.5 w-3.5" />,
        run: () => {
          setScreen("transfers");
          setCreateTransferOpen(true);
        },
      },
      {
        id: "act-theme",
        group: "Быстрые действия",
        label: theme === "dark" ? "Переключить на светлую тему" : "Переключить на тёмную тему",
        meta: "Смена оформления интерфейса (Фарфор / Обсидиан)",
        icon: theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />,
        run: () => toggleTheme(),
      },
      {
        id: "nav-transfers",
        group: "Разделы",
        label: "Трансферы",
        meta: "Активные потоки обмена, маршрут и график",
        shortcut: "1",
        icon: <KlWorkflow size={15} />,
        run: () => setScreen("transfers"),
      },
      {
        id: "nav-endpoints",
        group: "Разделы",
        label: "Подключения",
        meta: "Источники 1С, весовые и шлюзы 4 ФГИС",
        shortcut: "2",
        icon: <KlDatabase size={15} />,
        run: () => setScreen("endpoints"),
      },
      {
        id: "nav-schemas",
        group: "Разделы",
        label: "Схемы и НСИ",
        meta: "Правила ФЛК и единый словарь справочников",
        shortcut: "3",
        icon: <KlGitBranch size={15} />,
        run: () => setScreen("schemas"),
      },
      {
        id: "nav-registry",
        group: "Разделы",
        label: "Реестр и карантин",
        meta: "Партии, СДИЗ, ВСД и экспорт пакетов ФГИС",
        shortcut: "4",
        icon: <KlTable size={15} />,
        run: () => setScreen("registry"),
      },
      {
        id: "act-live-tail",
        group: "Быстрые действия",
        label: liveTailOpen ? "Закрыть журнал событий" : "Открыть журнал событий",
        meta: "Лента обмена, проверок ФЛК, подписей и буфера",
        shortcut: "L",
        icon: <ScrollText className="h-3.5 w-3.5" />,
        run: () => setLiveTailOpen(!liveTailOpen),
      },
      {
        id: "act-mchd",
        group: "Быстрые действия",
        label: "Подпись УКЭП и доверенность МЧД 003",
        meta: dataMode === "live" ? "Загрузка XML МЧД и проверка ИНН хозяйства" : "Проверка полномочий КриптоПро DSS в реестре ФНС",
        icon: <ShieldCheck className="h-3.5 w-3.5" />,
        run: () => setMchdModalOpen(true),
      },
      ...(dataMode === "demo"
        ? [
            {
              id: "act-diag",
              group: "Быстрые действия",
              label: "Проверка отказов и нагрузочный прогон",
              meta: "Имитация сбоя 503 и пикового объёма уборочной",
              shortcut: "D",
              icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
              run: () => setDiagnosticsOpen(true),
            },
          ]
        : []),
      {
        id: "act-shortcuts",
        group: "Быстрые действия",
        label: "Горячие клавиши",
        meta: "Навигация 1–4, ↑/↓, L",
        shortcut: "?",
        icon: <Keyboard className="h-3.5 w-3.5" />,
        run: () => setShortcutsOpen(true),
      },
      {
        id: "act-flk",
        group: "Быстрые действия",
        label: "Открыть карантин ошибок ФЛК",
        meta: "Показать все перехваченные документы",
        icon: <KlTable size={15} />,
        run: () => navigateToRegistryFiltered({ status: "error" }),
      },
    ];

    transfers.forEach((tr) => {
      items.push({
        id: `tr-${tr.id}`,
        group: "Трансферы",
        label: `${tr.code} · ${tr.name}`,
        meta:
          dataMode === "live"
            ? `${tr.modeLabel} · строк: ${tr.totalTransferred}`
            : `${tr.modeLabel} · задержка ${tr.lagMs} мс`,
        icon: <KlWorkflow size={15} />,
        run: () => {
          setScreen("transfers");
          setActiveTransferId(tr.id);
        },
      });
    });

    endpoints.forEach((ep) => {
      items.push({
        id: `ep-${ep.id}`,
        group: "Подключения",
        label: ep.name,
        meta: `${ep.protocol} · ${ep.host}`,
        icon: <KlDatabase size={15} />,
        run: () => setScreen("endpoints"),
      });
    });

    docs.forEach((d) => {
      items.push({
        id: `doc-${d.id}`,
        group: "Документы",
        label: `${d.docNumber} · ${d.cultureOrProduct}`,
        meta: `${d.weightDisplay} · ТС ${d.vehiclePlate}`,
        icon: <KlTable size={15} />,
        run: () => {
          setScreen("registry");
          setActiveDrawerDocId(d.id);
        },
      });
    });

    return items;
  }, [
    dataMode,
    setDataMode,
    theme,
    toggleTheme,
    transfers,
    endpoints,
    docs,
    liveTailOpen,
    setScreen,
    setDiagnosticsOpen,
    setCreateTransferOpen,
    setMchdModalOpen,
    setShortcutsOpen,
    setLiveTailOpen,
    setActiveTransferId,
    setActiveDrawerDocId,
    navigateToRegistryFiltered,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 10);
    return allItems
      .filter((it) => `${it.label} ${it.meta} ${it.group}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!commandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCommandOpen(false);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      }
      if (e.key === "Enter" && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandOpen, filtered, selectedIdx, setCommandOpen]);

  return createPortal(
    <AnimatePresence>
      {commandOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setCommandOpen(false)}
            className="fixed inset-0 z-[80] bg-[#0F1713]/20 backdrop-blur-[4px]"
          />

          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={SPRINGS.snappy}
            className="liquid-glass-drawer fixed left-1/2 top-[13%] z-[85] w-[620px] max-w-[calc(100vw-24px)] -translate-x-1/2 overflow-hidden rounded-[14px]"
            role="dialog"
            aria-label="Командная палитра АгроШина"
          >
            {/* Input Bar */}
            <div className="flex h-[50px] items-center gap-3 border-b border-[#0F1713]/[0.09] px-4">
              <KlSearch size={16} className="text-[#5B6B63]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск трансферов, эндпоинтов, СДИЗ/ВСД или команд..."
                className="flex-1 bg-transparent text-[14.5px] text-[#0F1713] placeholder-[#86968E] outline-none"
              />
              <kbd className="rounded bg-[#0F1713]/[0.055] px-1.5 py-0.5 font-mono-num text-[10.5px] text-[#5B6B63]">
                ESC
              </kbd>
            </div>

            {/* Results List */}
            <div className="max-h-[360px] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#7A8A82]">
                  Ничего не найдено по запросу «{query}»
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const sel = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        item.run();
                        setCommandOpen(false);
                      }}
                      className={`relative flex w-full items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-left transition ${
                        sel ? "bg-[#0F1713]/[0.06] text-[#0F1713]" : "text-[#5B6B63]"
                      }`}
                    >
                      {sel && (
                        <span className="absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-full bg-[#16A23A]" />
                      )}
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={sel ? "text-[#16A23A]" : "text-[#7A8A82]"}>
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium">{item.label}</div>
                          <div className="truncate text-[11px] text-[#7A8A82]">{item.meta}</div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono-num text-[10.5px] text-[#7A8A82]">
                        {item.shortcut ?? item.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
