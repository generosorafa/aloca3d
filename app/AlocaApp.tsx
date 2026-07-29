"use client";

import {
  AlertTriangle,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Box,
  Check,
  ChevronRight,
  Clock3,
  Download,
  HandCoins,
  History,
  Landmark,
  Layers3,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  Package,
  PencilLine,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Upload,
  Wallet,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  isFirebaseConfigured,
  observeAuth,
  observeLedger,
  replaceLedger,
  saveLedgerTransaction,
  signInWithGoogle,
  signOutFromGoogle,
  type FirebaseUser,
} from "../lib/firebase";

type BucketId =
  | "filament"
  | "energy"
  | "maintenance"
  | "technicalReserve"
  | "supplies"
  | "taxes"
  | "compensation"
  | "freeCash";

type AllocationMap = Record<BucketId, number>;
type ThemePreference = "system" | "light" | "dark";
type AppView = "dashboard" | "history" | "settings";
type TransactionKind = "entry" | "withdrawal";
type SyncStatus =
  | "local"
  | "auth-loading"
  | "signed-out"
  | "syncing"
  | "ready"
  | "pending-access"
  | "error";

type TransactionSnapshot = {
  kind: TransactionKind;
  date: string;
  reference: string;
  units?: number;
  note?: string;
  allocations: AllocationMap;
};

type Revision = {
  changedAt: string;
  reason: string;
  previous: TransactionSnapshot;
};

type LedgerTransaction = TransactionSnapshot & {
  id: string;
  createdAt: string;
  updatedAt: string;
  revisions: Revision[];
};

type BucketDefinition = {
  id: BucketId;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  softColor: string;
  icon: LucideIcon;
};

const BUCKETS: BucketDefinition[] = [
  {
    id: "filament",
    label: "Reposição de filamento",
    shortLabel: "Filamento",
    description: "Reposição dos materiais usados na produção.",
    color: "#24b9a8",
    softColor: "rgba(36, 185, 168, 0.14)",
    icon: Package,
  },
  {
    id: "energy",
    label: "Energia",
    shortLabel: "Energia",
    description: "Valor reservado para o consumo de energia.",
    color: "#e5a82e",
    softColor: "rgba(229, 168, 46, 0.15)",
    icon: Zap,
  },
  {
    id: "maintenance",
    label: "Manutenção e renovação",
    shortLabel: "Manutenção",
    description: "Peças, cuidados e futura renovação da impressora.",
    color: "#6f8ff7",
    softColor: "rgba(111, 143, 247, 0.14)",
    icon: Wrench,
  },
  {
    id: "technicalReserve",
    label: "Reserva técnica",
    shortLabel: "Reserva técnica",
    description: "Falhas, imprevistos, melhorias e compras emergenciais.",
    color: "#9a7cf8",
    softColor: "rgba(154, 124, 248, 0.14)",
    icon: Shield,
  },
  {
    id: "supplies",
    label: "Embalagens e insumos",
    shortLabel: "Insumos",
    description: "Saquinhos, argolas, etiquetas e materiais auxiliares.",
    color: "#df7e55",
    softColor: "rgba(223, 126, 85, 0.14)",
    icon: Box,
  },
  {
    id: "taxes",
    label: "Impostos e taxas",
    shortLabel: "Impostos",
    description: "Obrigações e taxas futuras do negócio.",
    color: "#50a2da",
    softColor: "rgba(80, 162, 218, 0.14)",
    icon: Landmark,
  },
  {
    id: "compensation",
    label: "Remuneração do titular",
    shortLabel: "Remuneração",
    description: "Valor reservado para o seu próprio trabalho.",
    color: "#52b672",
    softColor: "rgba(82, 182, 114, 0.14)",
    icon: HandCoins,
  },
  {
    id: "freeCash",
    label: "Caixa livre",
    shortLabel: "Caixa livre",
    description: "Recurso disponível sem destino obrigatório.",
    color: "#ecb64f",
    softColor: "rgba(236, 182, 79, 0.15)",
    icon: Sparkles,
  },
];

const EMPTY_ALLOCATIONS: AllocationMap = {
  filament: 0,
  energy: 0,
  maintenance: 0,
  technicalReserve: 0,
  supplies: 0,
  taxes: 0,
  compensation: 0,
  freeCash: 0,
};

const STORAGE_KEY = "aloca3d:ledger:v1";
const SESSION_KEY = "aloca3d:local-session";
const THEME_KEY = "aloca3d:theme";
const BACKUP_KEY = "aloca3d:last-backup";

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(cents: number) {
  return currencyFormatter.format(cents / 100);
}

function formatInputCurrency(cents: number) {
  if (!cents) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

function parseCurrencyInput(value: string) {
  const cleaned = value.replace(/[^\d,.-]/g, "");
  if (!cleaned) return 0;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100)) : 0;
}

function todayValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function getTransactionTotal(transaction: LedgerTransaction) {
  return Object.values(transaction.allocations).reduce(
    (total, amount) => total + amount,
    0,
  );
}

function snapshotTransaction(
  transaction: LedgerTransaction,
): TransactionSnapshot {
  return {
    kind: transaction.kind,
    date: transaction.date,
    reference: transaction.reference,
    units: transaction.units,
    note: transaction.note,
    allocations: { ...transaction.allocations },
  };
}

function isLedgerTransaction(value: unknown): value is LedgerTransaction {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<LedgerTransaction>;
  if (
    typeof candidate.id !== "string" ||
    (candidate.kind !== "entry" && candidate.kind !== "withdrawal") ||
    typeof candidate.date !== "string" ||
    typeof candidate.reference !== "string" ||
    !candidate.allocations ||
    typeof candidate.allocations !== "object"
  ) {
    return false;
  }

  return BUCKETS.every(
    (bucket) =>
      typeof candidate.allocations?.[bucket.id] === "number" &&
      Number.isFinite(candidate.allocations[bucket.id]),
  );
}

function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>("system");

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      // A preferência precisa ser hidratada do armazenamento do navegador.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreference(saved);
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const effective =
        preference === "system"
          ? media.matches
            ? "dark"
            : "light"
          : preference;
      document.documentElement.dataset.theme = effective;
      document.documentElement.style.colorScheme = effective;
    };

    applyTheme();
    media.addEventListener("change", applyTheme);
    window.localStorage.setItem(THEME_KEY, preference);
    return () => media.removeEventListener("change", applyTheme);
  }, [preference]);

  return { preference, setPreference };
}

function useIosInputZoomGuard() {
  useEffect(() => {
    const isIOS =
      /iPad|iPhone|iPod/.test(window.navigator.userAgent) ||
      (window.navigator.platform === "MacIntel" &&
        window.navigator.maxTouchPoints > 1);

    if (!isIOS) return;

    const viewport = document.querySelector<HTMLMetaElement>(
      'meta[name="viewport"]',
    );
    if (!viewport) return;

    const originalContent = viewport.content;
    const withoutMaximumScale = originalContent
      .split(",")
      .map((part) => part.trim())
      .filter((part) => !part.startsWith("maximum-scale"))
      .join(", ");

    // O WebKit do iOS usa este limite para não ampliar campos ao receber foco.
    // Desde o iOS 10, gestos de pinça continuam disponíveis ao usuário.
    viewport.content = `${withoutMaximumScale}, maximum-scale=1`;

    return () => {
      viewport.content = originalContent;
    };
  }, []);
}

export default function AlocaApp() {
  useIosInputZoomGuard();
  const reduceMotion = useReducedMotion();
  const { preference, setPreference } = useTheme();
  const [hydrated, setHydrated] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isFirebaseConfigured ? "auth-loading" : "local",
  );
  const [authError, setAuthError] = useState("");
  const [view, setView] = useState<AppView>("dashboard");
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const localSeed = useRef<LedgerTransaction[]>([]);
  const [migrationAvailable, setMigrationAvailable] = useState(false);
  const [migrationCount, setMigrationCount] = useState(0);
  const [migrationDismissed, setMigrationDismissed] = useState(false);
  const [migrationRunning, setMigrationRunning] = useState(false);
  const [modal, setModal] = useState<
    | { kind: "entry"; editingId?: string }
    | { kind: "withdrawal"; editingId?: string }
    | null
  >(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          localSeed.current = parsed.filter(isLedgerTransaction);
          if (!isFirebaseConfigured) {
            // O livro-caixa local só existe depois que o navegador hidrata.
            setTransactions(localSeed.current);
          }
        }
      }
      setLastBackup(window.localStorage.getItem(BACKUP_KEY));

      if (!isFirebaseConfigured) {
        setSignedIn(window.localStorage.getItem(SESSION_KEY) === "active");
        setHydrated(true);
      }
    } catch {
      setTransactions([]);
      if (!isFirebaseConfigured) setHydrated(true);
    }

    if (!isFirebaseConfigured) return;

    return observeAuth(
      (user) => {
        setAuthUser(user);
        setSignedIn(Boolean(user));
        setSyncStatus(user ? "syncing" : "signed-out");
        setAuthError("");
        setHydrated(true);
      },
      () => {
        setSyncStatus("error");
        setAuthError(
          "Não foi possível validar a sessão do Google. Tente novamente.",
        );
        setHydrated(true);
      },
    );
  }, []);

  useEffect(() => {
    if (!hydrated || isFirebaseConfigured) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  }, [hydrated, transactions]);

  useEffect(() => {
    if (!isFirebaseConfigured || !authUser) return;

    return observeLedger(
      authUser.uid,
      (storedTransactions) => {
        const validTransactions =
          storedTransactions.filter(isLedgerTransaction);
        setTransactions(validTransactions);
        setMigrationAvailable(
          validTransactions.length === 0 && localSeed.current.length > 0,
        );
        setMigrationCount(localSeed.current.length);
        setSyncStatus("ready");
        setAuthError("");
      },
      (error) => {
        if (error.code?.includes("permission-denied")) {
          setSyncStatus("pending-access");
          setAuthError("");
          return;
        }
        setSyncStatus("error");
        setAuthError(
          "A sincronização está indisponível no momento. Seus dados não foram alterados.",
        );
      },
    );
  }, [authUser]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const balances = useMemo(() => {
    const result = { ...EMPTY_ALLOCATIONS };
    for (const transaction of transactions) {
      for (const bucket of BUCKETS) {
        result[bucket.id] += transaction.allocations[bucket.id];
      }
    }
    return result;
  }, [transactions]);

  const sortedTransactions = useMemo(
    () =>
      [...transactions].sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        return byDate || b.createdAt.localeCompare(a.createdAt);
      }),
    [transactions],
  );

  const showToast = (message: string) => setToast(message);

  const handleLogin = async () => {
    setAuthError("");
    if (!isFirebaseConfigured) {
      window.localStorage.setItem(SESSION_KEY, "active");
      setSignedIn(true);
      return;
    }

    try {
      await signInWithGoogle();
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "";
      if (code.includes("popup-closed-by-user")) return;
      setAuthError(
        code.includes("unauthorized-domain")
          ? "Este endereço ainda não foi autorizado no Firebase."
          : "Não foi possível entrar com o Google. Tente novamente.",
      );
    }
  };

  const handleSignOut = async () => {
    if (isFirebaseConfigured) {
      await signOutFromGoogle();
    } else {
      window.localStorage.removeItem(SESSION_KEY);
      setSignedIn(false);
    }
    setTransactions([]);
    setView("dashboard");
  };

  const persistTransaction = (
    transaction: LedgerTransaction,
    successMessage: string,
  ) => {
    if (isFirebaseConfigured) {
      if (!authUser || syncStatus !== "ready") {
        showToast("Aguarde a sincronização antes de registrar.");
        return;
      }
      void saveLedgerTransaction(
        authUser.uid,
        transaction as LedgerTransaction & Record<string, unknown>,
      )
        .then(() => {
          setModal(null);
          showToast(successMessage);
        })
        .catch(() =>
          showToast("Não foi possível salvar. Verifique sua conexão."),
        );
      return;
    }

    setTransactions((current) => {
      const exists = current.some((item) => item.id === transaction.id);
      return exists
        ? current.map((item) =>
            item.id === transaction.id ? transaction : item,
          )
        : [...current, transaction];
    });
    setModal(null);
    showToast(successMessage);
  };

  const saveEntry = (
    values: Omit<TransactionSnapshot, "kind">,
    editingId?: string,
    reason?: string,
  ) => {
    const now = new Date().toISOString();
    if (editingId) {
      const current = transactions.find(
        (transaction) => transaction.id === editingId,
      );
      if (!current) {
        showToast("Não foi possível localizar esta entrada.");
        return;
      }
      persistTransaction(
        {
          ...current,
          ...values,
          kind: "entry",
          updatedAt: now,
          revisions: [
            ...current.revisions,
            {
              changedAt: now,
              reason: reason || "Correção do lançamento",
              previous: snapshotTransaction(current),
            },
          ],
        },
        "Entrada corrigida e registrada no histórico.",
      );
      return;
    }

    persistTransaction(
      {
        id: uid(),
        kind: "entry",
        ...values,
        createdAt: now,
        updatedAt: now,
        revisions: [],
      },
      "Entrada distribuída entre os caixas.",
    );
  };

  const saveWithdrawal = (
    values: Omit<TransactionSnapshot, "kind" | "units">,
    editingId?: string,
    reason?: string,
  ) => {
    const now = new Date().toISOString();
    if (editingId) {
      const current = transactions.find(
        (transaction) => transaction.id === editingId,
      );
      if (!current) {
        showToast("Não foi possível localizar esta retirada.");
        return;
      }
      persistTransaction(
        {
          ...current,
          ...values,
          kind: "withdrawal",
          units: undefined,
          updatedAt: now,
          revisions: [
            ...current.revisions,
            {
              changedAt: now,
              reason: reason || "Correção da retirada",
              previous: snapshotTransaction(current),
            },
          ],
        },
        "Retirada corrigida e registrada no histórico.",
      );
      return;
    }

    persistTransaction(
      {
        id: uid(),
        kind: "withdrawal",
        ...values,
        createdAt: now,
        updatedAt: now,
        revisions: [],
      },
      "Retirada registrada com sucesso.",
    );
  };

  const exportBackup = () => {
    const payload = {
      app: "Aloca3D",
      version: 1,
      exportedAt: new Date().toISOString(),
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aloca3d-backup-${todayValue()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    const timestamp = new Date().toISOString();
    window.localStorage.setItem(BACKUP_KEY, timestamp);
    setLastBackup(timestamp);
    showToast("Backup exportado. Guarde o arquivo em local seguro.");
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const payload = JSON.parse(await file.text());
      const imported = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.transactions)
          ? payload.transactions
          : null;
      if (!imported || !imported.every(isLedgerTransaction)) {
        throw new Error("invalid-backup");
      }
      if (isFirebaseConfigured) {
        if (!authUser || syncStatus !== "ready") {
          throw new Error("cloud-not-ready");
        }
        await replaceLedger(
          authUser.uid,
          imported as Array<LedgerTransaction & Record<string, unknown>>,
        );
      } else {
        setTransactions(imported);
      }
      showToast("Backup restaurado e conferido.");
    } catch {
      showToast("Não foi possível restaurar este backup.");
    }
  };

  const migrateLocalData = async () => {
    if (!authUser || !localSeed.current.length) return;
    setMigrationRunning(true);
    try {
      await replaceLedger(
        authUser.uid,
        localSeed.current as Array<
          LedgerTransaction & Record<string, unknown>
        >,
      );
      window.localStorage.removeItem(STORAGE_KEY);
      localSeed.current = [];
      setMigrationAvailable(false);
      setMigrationCount(0);
      showToast("Dados locais enviados para sua conta com segurança.");
    } catch {
      showToast("Não foi possível migrar agora. O backup local foi preservado.");
    } finally {
      setMigrationRunning(false);
    }
  };

  if (
    !hydrated ||
    syncStatus === "auth-loading" ||
    (signedIn && syncStatus === "syncing")
  ) {
    return (
      <main className="app-loading" aria-label="Carregando Aloca3D">
        <BrandMark />
        <span className="loading-line" />
      </main>
    );
  }

  if (!signedIn) {
    return (
      <LoginExperience
        onLogin={handleLogin}
        reduceMotion={Boolean(reduceMotion)}
        cloudEnabled={isFirebaseConfigured}
        error={authError}
      />
    );
  }

  if (isFirebaseConfigured && authUser && syncStatus === "pending-access") {
    return (
      <AccessPending
        user={authUser}
        onSignOut={handleSignOut}
        onCopy={() => showToast("UID copiado para a área de transferência.")}
      />
    );
  }

  if (isFirebaseConfigured && syncStatus === "error") {
    return (
      <AccessError
        message={authError}
        onRetry={() => window.location.reload()}
        onSignOut={handleSignOut}
      />
    );
  }

  const editingTransaction = modal?.editingId
    ? transactions.find((item) => item.id === modal.editingId)
    : undefined;

  return (
    <div className="app-shell">
      <Sidebar
        view={view}
        setView={setView}
        onSignOut={handleSignOut}
        onEntry={() => setModal({ kind: "entry" })}
      />

      <main className="app-main">
        <AppHeader
          view={view}
          onEntry={() => setModal({ kind: "entry" })}
          onWithdrawal={() => setModal({ kind: "withdrawal" })}
          onSettings={() => setView("settings")}
        />

        {migrationAvailable && !migrationDismissed && (
          <MigrationNotice
            count={migrationCount}
            running={migrationRunning}
            onMigrate={migrateLocalData}
            onDismiss={() => setMigrationDismissed(true)}
          />
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            className="view-stage"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
          >
            {view === "dashboard" && (
              <Dashboard
                balances={balances}
                transactions={sortedTransactions}
                onEntry={() => setModal({ kind: "entry" })}
                onWithdrawal={() => setModal({ kind: "withdrawal" })}
                onHistory={() => setView("history")}
              />
            )}
            {view === "history" && (
              <HistoryView
                transactions={sortedTransactions}
                onCorrect={(transaction) =>
                  setModal({
                    kind:
                      transaction.kind === "entry" ? "entry" : "withdrawal",
                    editingId: transaction.id,
                  })
                }
              />
            )}
            {view === "settings" && (
              <SettingsView
                preference={preference}
                setPreference={setPreference}
                lastBackup={lastBackup}
                transactionCount={transactions.length}
                onExport={exportBackup}
                onImport={importBackup}
                user={authUser}
                cloudEnabled={isFirebaseConfigured}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <MobileNavigation view={view} setView={setView} />

      <AnimatePresence>
        {modal?.kind === "entry" && (
          <EntryModal
            key={`entry-${modal.editingId || "new"}`}
            transaction={
              editingTransaction?.kind === "entry"
                ? editingTransaction
                : undefined
            }
            onClose={() => setModal(null)}
            onSave={saveEntry}
          />
        )}
        {modal?.kind === "withdrawal" && (
          <WithdrawalModal
            key={`withdrawal-${modal.editingId || "new"}`}
            transaction={
              editingTransaction?.kind === "withdrawal"
                ? editingTransaction
                : undefined
            }
            balances={balances}
            onClose={() => setModal(null)}
            onSave={saveWithdrawal}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            role="status"
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
          >
            <span className="toast-check">
              <Check size={16} aria-hidden="true" />
            </span>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-mark ${compact ? "brand-mark-compact" : ""}`}>
      <span className="brand-symbol" aria-hidden="true">
        <Layers3 size={compact ? 18 : 22} strokeWidth={2.2} />
      </span>
      <span>
        Aloca<span>3D</span>
      </span>
    </div>
  );
}

function LoginExperience({
  onLogin,
  reduceMotion,
  cloudEnabled,
  error,
}: {
  onLogin: () => void | Promise<void>;
  reduceMotion: boolean;
  cloudEnabled: boolean;
  error: string;
}) {
  return (
    <main className="login-page">
      <div className="login-ambient login-ambient-one" />
      <div className="login-ambient login-ambient-two" />
      <section className="login-copy">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <BrandMark />
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            Controle financeiro para produção 3D
          </div>
          <h1>
            Cada real da sua produção, <em>no lugar certo.</em>
          </h1>
          <p className="login-lead">
            Organize entradas, reservas e retiradas em caixas claros. Saiba o
            que está disponível para produzir hoje e crescer amanhã.
          </p>

          <ul className="benefit-list">
            <li>
              <Check size={16} aria-hidden="true" />
              Todos os seus caixas em um único painel
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              Valores disponíveis e a recompor, sem confusão
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              Histórico de entradas, retiradas e correções
            </li>
          </ul>

          <button
            className="google-button"
            type="button"
            onClick={onLogin}
            data-testid="local-login"
          >
            <span className="google-g" aria-hidden="true">
              G
            </span>
            {cloudEnabled ? "Continuar com Google" : "Entrar na prévia local"}
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <p className="local-preview-note">
            {cloudEnabled ? (
              <>
                <span>Acesso privado</span> — somente contas autorizadas podem
                consultar os registros.
              </>
            ) : (
              <>
                <span>Prévia local</span> — configure o Firebase para ativar o
                acesso real com Google.
              </>
            )}
          </p>
          {error && (
            <div className="login-error" role="alert">
              <AlertTriangle size={17} aria-hidden="true" />
              {error}
            </div>
          )}

          <div className="trust-note">
            <Shield size={17} aria-hidden="true" />
            <p>
              O Aloca3D não acessa sua conta bancária nem movimenta dinheiro.
              Seus registros ficam sob seu controle.
            </p>
          </div>
        </motion.div>
      </section>

      <section className="login-visual" aria-label="Prévia do painel Aloca3D">
        <LayerComposition reduceMotion={reduceMotion} />
        <div className="login-quote">
          <span>Controle em camadas</span>
          <p>“Clareza para decidir sem misturar o que já tem destino.”</p>
        </div>
      </section>

      <p className="login-footer">
        Aloca3D · Controle simples para quem transforma ideias em camadas
      </p>
    </main>
  );
}

function AccessPending({
  user,
  onSignOut,
  onCopy,
}: {
  user: FirebaseUser;
  onSignOut: () => void | Promise<void>;
  onCopy: () => void;
}) {
  const copyUid = async () => {
    await navigator.clipboard.writeText(user.uid);
    onCopy();
  };

  return (
    <main className="access-page">
      <section className="access-card">
        <BrandMark />
        <span className="access-icon">
          <Shield size={28} aria-hidden="true" />
        </span>
        <p className="page-eyebrow">Proteção ativa</p>
        <h1>Conta autenticada. Acesso aos dados ainda bloqueado.</h1>
        <p>
          O Google confirmou <strong>{user.email}</strong>, mas esta conta
          ainda não foi incluída nas regras privadas do Aloca3D. Nenhum registro
          financeiro foi exposto.
        </p>
        <div className="uid-panel">
          <span>UID da conta proprietária</span>
          <code>{user.uid}</code>
          <button className="button secondary" type="button" onClick={copyUid}>
            Copiar UID
          </button>
        </div>
        <p className="access-helper">
          Este código não é uma senha. Ele será usado para autorizar somente a
          sua conta no banco de dados.
        </p>
        <button className="button ghost" type="button" onClick={onSignOut}>
          <LogOut size={17} aria-hidden="true" />
          Sair desta conta
        </button>
      </section>
    </main>
  );
}

function AccessError({
  message,
  onRetry,
  onSignOut,
}: {
  message: string;
  onRetry: () => void;
  onSignOut: () => void | Promise<void>;
}) {
  return (
    <main className="access-page">
      <section className="access-card">
        <BrandMark />
        <span className="access-icon warning">
          <AlertTriangle size={28} aria-hidden="true" />
        </span>
        <p className="page-eyebrow">Sincronização interrompida</p>
        <h1>Seus dados não foram alterados.</h1>
        <p>
          {message ||
            "Não foi possível concluir a conexão com o banco de dados."}
        </p>
        <div className="access-actions">
          <button className="button primary" type="button" onClick={onRetry}>
            Tentar novamente
          </button>
          <button className="button ghost" type="button" onClick={onSignOut}>
            Sair
          </button>
        </div>
      </section>
    </main>
  );
}

function MigrationNotice({
  count,
  running,
  onMigrate,
  onDismiss,
}: {
  count: number;
  running: boolean;
  onMigrate: () => void | Promise<void>;
  onDismiss: () => void;
}) {
  return (
    <section className="migration-notice" aria-labelledby="migration-title">
      <span className="migration-icon">
        <ArchiveRestore size={20} aria-hidden="true" />
      </span>
      <div>
        <h2 id="migration-title">Dados da prévia local encontrados</h2>
        <p>
          {count} {count === 1 ? "movimentação pode" : "movimentações podem"} ser
          enviada{count === 1 ? "" : "s"} para sua conta. Nada será enviado sem
          sua confirmação.
        </p>
      </div>
      <div className="migration-actions">
        <button
          className="button primary"
          type="button"
          onClick={onMigrate}
          disabled={running}
        >
          {running ? "Migrando..." : "Migrar agora"}
        </button>
        <button className="button ghost" type="button" onClick={onDismiss}>
          Agora não
        </button>
      </div>
    </section>
  );
}

function LayerComposition({ reduceMotion }: { reduceMotion: boolean }) {
  const preview = [
    { label: "Filamento", value: "R$ 326,40", color: "#24b9a8" },
    { label: "Reserva técnica", value: "R$ 185,00", color: "#9a7cf8" },
    { label: "Manutenção", value: "R$ 240,80", color: "#6f8ff7" },
    { label: "Caixa livre", value: "R$ 740,25", color: "#ecb64f" },
  ];

  return (
    <div className="layer-composition">
      <div className="layer-orbit" aria-hidden="true" />
      <div className="visual-header">
        <span className="visual-status">
          <span /> Organização ativa
        </span>
        <span className="visual-month">Julho</span>
      </div>
      <div className="visual-balance">
        <span>Saldo controlado</span>
        <strong>R$ 1.492,45</strong>
        <small>100% distribuído entre seus caixas</small>
      </div>
      <div className="visual-grid">
        {preview.map((item, index) => (
          <motion.div
            className="visual-card"
            key={item.label}
            style={{ "--card-accent": item.color } as React.CSSProperties}
            initial={
              reduceMotion ? false : { opacity: 0, y: 24, rotateX: -10 }
            }
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ delay: 0.18 + index * 0.08, duration: 0.42 }}
          >
            <span className="visual-card-dot" />
            <p>{item.label}</p>
            <strong>{item.value}</strong>
          </motion.div>
        ))}
      </div>
      <div className="visual-distribution">
        <div className="distribution-heading">
          <span>Distribuição atual</span>
          <strong>8 caixas</strong>
        </div>
        <div className="distribution-bar" aria-hidden="true">
          {BUCKETS.map((bucket, index) => (
            <motion.span
              key={bucket.id}
              style={{
                backgroundColor: bucket.color,
                flex: index === 7 ? 2.2 : index % 3 === 0 ? 1.4 : 1,
              }}
              initial={reduceMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 0.45 + index * 0.04, duration: 0.35 }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Sidebar({
  view,
  setView,
  onSignOut,
  onEntry,
}: {
  view: AppView;
  setView: (view: AppView) => void;
  onSignOut: () => void;
  onEntry: () => void;
}) {
  const navItems: {
    id: AppView;
    label: string;
    icon: LucideIcon;
  }[] = [
    { id: "dashboard", label: "Visão geral", icon: LayoutDashboard },
    { id: "history", label: "Movimentações", icon: History },
    { id: "settings", label: "Configurações", icon: Settings },
  ];

  return (
    <aside className="sidebar">
      <BrandMark compact />
      <nav aria-label="Navegação principal">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.id}
              className={view === item.id ? "nav-item active" : "nav-item"}
              onClick={() => setView(item.id)}
              aria-current={view === item.id ? "page" : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <button className="sidebar-entry" type="button" onClick={onEntry}>
        <Plus size={18} aria-hidden="true" />
        Nova entrada
      </button>

      <div className="sidebar-spacer" />
      <div className="local-mode-card">
        <span className="local-mode-icon">
          <Monitor size={17} aria-hidden="true" />
        </span>
        <div>
          <strong>Modo local</strong>
          <p>Dados neste dispositivo</p>
        </div>
      </div>
      <button className="nav-item signout-item" type="button" onClick={onSignOut}>
        <LogOut size={18} aria-hidden="true" />
        Sair
      </button>
    </aside>
  );
}

function AppHeader({
  view,
  onEntry,
  onWithdrawal,
  onSettings,
}: {
  view: AppView;
  onEntry: () => void;
  onWithdrawal: () => void;
  onSettings: () => void;
}) {
  const titles: Record<AppView, { title: string; eyebrow: string }> = {
    dashboard: {
      eyebrow: "Visão geral",
      title: "Seu dinheiro, organizado por finalidade.",
    },
    history: {
      eyebrow: "Movimentações",
      title: "Tudo o que entrou e saiu, com clareza.",
    },
    settings: {
      eyebrow: "Configurações",
      title: "Preferências, segurança e backup.",
    },
  };

  return (
    <header className="app-header">
      <div>
        <span className="page-eyebrow">{titles[view].eyebrow}</span>
        <h1>{titles[view].title}</h1>
      </div>
      <div className="header-actions">
        {view !== "settings" && (
          <>
            <button
              className="button secondary"
              type="button"
              onClick={onWithdrawal}
            >
              <ArrowUpFromLine size={18} aria-hidden="true" />
              Retirada
            </button>
            <button className="button primary" type="button" onClick={onEntry}>
              <Plus size={18} aria-hidden="true" />
              Nova entrada
            </button>
          </>
        )}
        <button
          className="avatar-button"
          type="button"
          onClick={onSettings}
          aria-label="Abrir configurações"
        >
          RG
        </button>
      </div>
    </header>
  );
}

function Dashboard({
  balances,
  transactions,
  onEntry,
  onWithdrawal,
  onHistory,
}: {
  balances: AllocationMap;
  transactions: LedgerTransaction[];
  onEntry: () => void;
  onWithdrawal: () => void;
  onHistory: () => void;
}) {
  const total = Object.values(balances).reduce(
    (sum, balance) => sum + balance,
    0,
  );
  const reserved = BUCKETS.slice(0, 6).reduce(
    (sum, bucket) => sum + Math.max(0, balances[bucket.id]),
    0,
  );
  const free =
    balances.compensation +
    balances.freeCash;
  const toReplenish = Object.values(balances).reduce(
    (sum, balance) => sum + (balance < 0 ? Math.abs(balance) : 0),
    0,
  );
  const hasTransactions = transactions.length > 0;

  return (
    <div className="dashboard">
      <section className="balance-hero">
        <div className="balance-hero-copy">
          <span className="status-pill">
            <span /> Controle local ativo
          </span>
          <p>Saldo controlado</p>
          <strong className={total < 0 ? "negative-value" : ""}>
            {formatCurrency(total)}
          </strong>
          <span className="balance-caption">
            Soma dos oito caixas virtuais do Aloca3D
          </span>
        </div>
        <div className="balance-actions">
          <button className="hero-action entry" type="button" onClick={onEntry}>
            <span>
              <ArrowDownToLine size={20} aria-hidden="true" />
            </span>
            <div>
              <strong>Registrar entrada</strong>
              <small>Distribuir entre os caixas</small>
            </div>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button
            className="hero-action withdrawal"
            type="button"
            onClick={onWithdrawal}
          >
            <span>
              <ArrowUpFromLine size={20} aria-hidden="true" />
            </span>
            <div>
              <strong>Registrar retirada</strong>
              <small>Usar o saldo de um caixa</small>
            </div>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="summary-grid" aria-label="Resumo dos saldos">
        <SummaryCard
          label="Total reservado"
          value={reserved}
          helper="Custos, obrigações e reservas"
          icon={Shield}
          tone="teal"
        />
        <SummaryCard
          label="Livre para uso"
          value={free}
          helper="Remuneração + caixa livre"
          icon={Wallet}
          tone="green"
        />
        <SummaryCard
          label="A recompor"
          value={toReplenish}
          helper={
            toReplenish > 0
              ? "Caixas abaixo de zero"
              : "Nenhum caixa abaixo de zero"
          }
          icon={ArchiveRestore}
          tone={toReplenish > 0 ? "red" : "blue"}
          absolute
        />
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span>Distribuição atual</span>
            <h2>Seus oito caixas</h2>
          </div>
          <p>Valores positivos estão disponíveis; negativos precisam ser recompostos.</p>
        </div>

        <div className="bucket-grid">
          {BUCKETS.map((bucket, index) => (
            <BucketCard
              bucket={bucket}
              balance={balances[bucket.id]}
              key={bucket.id}
              index={index}
            />
          ))}
        </div>
      </section>

      <section className="recent-panel">
        <div className="section-heading compact">
          <div>
            <span>Atividade recente</span>
            <h2>Últimas movimentações</h2>
          </div>
          {hasTransactions && (
            <button className="text-button" type="button" onClick={onHistory}>
              Ver histórico
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {!hasTransactions ? (
          <EmptyState
            icon={Layers3}
            title="Seus caixas estão prontos."
            description="Registre sua primeira entrada para começar a organizar os recursos da sua produção."
            actionLabel="Registrar primeira entrada"
            onAction={onEntry}
          />
        ) : (
          <div className="transaction-list">
            {transactions.slice(0, 5).map((transaction) => (
              <TransactionRow transaction={transaction} key={transaction.id} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  helper,
  icon: Icon,
  tone,
  absolute = false,
}: {
  label: string;
  value: number;
  helper: string;
  icon: LucideIcon;
  tone: "teal" | "green" | "red" | "blue";
  absolute?: boolean;
}) {
  return (
    <article className={`summary-card summary-${tone}`}>
      <span className="summary-icon">
        <Icon size={19} aria-hidden="true" />
      </span>
      <div>
        <p>{label}</p>
        <strong>{formatCurrency(absolute ? Math.abs(value) : value)}</strong>
        <span>{helper}</span>
      </div>
    </article>
  );
}

function BucketCard({
  bucket,
  balance,
  index,
}: {
  bucket: BucketDefinition;
  balance: number;
  index: number;
}) {
  const reduceMotion = useReducedMotion();
  const Icon = bucket.icon;
  const isNegative = balance < 0;

  return (
    <motion.article
      className={`bucket-card ${isNegative ? "bucket-negative" : ""}`}
      style={
        {
          "--bucket-color": bucket.color,
          "--bucket-soft": bucket.softColor,
        } as React.CSSProperties
      }
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.035, 0.2), duration: 0.25 }}
    >
      <div className="bucket-topline">
        <span className="bucket-icon">
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={`bucket-state ${isNegative ? "negative" : ""}`}>
          {isNegative ? "A recompor" : balance > 0 ? "Disponível" : "Sem saldo"}
        </span>
      </div>
      <div className="bucket-copy">
        <h3>{bucket.shortLabel}</h3>
        <strong>
          {isNegative
            ? formatCurrency(Math.abs(balance))
            : formatCurrency(balance)}
        </strong>
        <p>{isNegative ? "faltam para recompor" : bucket.description}</p>
      </div>
      <span className="bucket-accent" aria-hidden="true" />
    </motion.article>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={25} aria-hidden="true" />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      <button className="button primary" type="button" onClick={onAction}>
        <Plus size={18} aria-hidden="true" />
        {actionLabel}
      </button>
    </div>
  );
}

function TransactionRow({
  transaction,
  action,
}: {
  transaction: LedgerTransaction;
  action?: ReactNode;
}) {
  const total = getTransactionTotal(transaction);
  const isEntry = transaction.kind === "entry";
  const affectedBuckets = BUCKETS.filter(
    (bucket) => transaction.allocations[bucket.id] !== 0,
  );

  return (
    <article className="transaction-row">
      <span
        className={`transaction-icon ${isEntry ? "entry" : "withdrawal"}`}
      >
        {isEntry ? (
          <ArrowDownToLine size={18} aria-hidden="true" />
        ) : (
          <ArrowUpFromLine size={18} aria-hidden="true" />
        )}
      </span>
      <div className="transaction-main">
        <div className="transaction-title">
          <strong>{transaction.reference}</strong>
          {transaction.revisions.length > 0 && (
            <span className="revision-badge">
              Corrigido {transaction.revisions.length}x
            </span>
          )}
        </div>
        <p>
          {formatDate(transaction.date)}
          {transaction.units
            ? ` · ${transaction.units} ${
                transaction.units === 1 ? "unidade" : "unidades"
              }`
            : ""}
          {" · "}
          {affectedBuckets.map((bucket) => bucket.shortLabel).join(", ")}
        </p>
      </div>
      <div className="transaction-value">
        <strong className={isEntry ? "positive" : "negative"}>
          {isEntry ? "+" : "−"}
          {formatCurrency(Math.abs(total))}
        </strong>
        <span>{isEntry ? "Entrada" : "Retirada"}</span>
      </div>
      {action && <div className="transaction-action">{action}</div>}
    </article>
  );
}

function HistoryView({
  transactions,
  onCorrect,
}: {
  transactions: LedgerTransaction[];
  onCorrect: (transaction: LedgerTransaction) => void;
}) {
  const [filter, setFilter] = useState<"all" | TransactionKind>("all");
  const [search, setSearch] = useState("");

  const filtered = transactions.filter((transaction) => {
    const matchesFilter = filter === "all" || transaction.kind === filter;
    const normalizedSearch = search.trim().toLocaleLowerCase("pt-BR");
    const matchesSearch =
      !normalizedSearch ||
      transaction.reference
        .toLocaleLowerCase("pt-BR")
        .includes(normalizedSearch) ||
      transaction.note?.toLocaleLowerCase("pt-BR").includes(normalizedSearch);
    return matchesFilter && matchesSearch;
  });

  return (
    <section className="history-panel">
      <div className="history-toolbar">
        <div className="segmented-control" aria-label="Filtrar movimentações">
          {[
            { id: "all", label: "Todas" },
            { id: "entry", label: "Entradas" },
            { id: "withdrawal", label: "Retiradas" },
          ].map((item) => (
            <button
              type="button"
              key={item.id}
              className={filter === item.id ? "active" : ""}
              onClick={() =>
                setFilter(item.id as "all" | TransactionKind)
              }
              aria-pressed={filter === item.id}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="search-field">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Buscar movimentação</span>
          <input
            type="search"
            value={search}
            placeholder="Buscar por descrição"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      <div className="history-summary">
        <div>
          <span>Registros encontrados</span>
          <strong>{filtered.length}</strong>
        </div>
        <p>
          Correções preservam o valor anterior, o motivo e a data da alteração.
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="history-empty">
          <Clock3 size={24} aria-hidden="true" />
          <h2>Nenhuma movimentação encontrada</h2>
          <p>Ajuste o filtro ou registre uma nova movimentação.</p>
        </div>
      ) : (
        <div className="transaction-list history-list">
          {filtered.map((transaction) => (
            <TransactionRow
              transaction={transaction}
              key={transaction.id}
              action={
                <button
                  type="button"
                  className="icon-text-button"
                  onClick={() => onCorrect(transaction)}
                >
                  <PencilLine size={16} aria-hidden="true" />
                  Corrigir
                </button>
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SettingsView({
  preference,
  setPreference,
  lastBackup,
  transactionCount,
  onExport,
  onImport,
  user,
  cloudEnabled,
}: {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  lastBackup: string | null;
  transactionCount: number;
  onExport: () => void;
  onImport: (event: ChangeEvent<HTMLInputElement>) => void;
  user: FirebaseUser | null;
  cloudEnabled: boolean;
}) {
  const themeOptions: {
    id: ThemePreference;
    label: string;
    helper: string;
    icon: LucideIcon;
  }[] = [
    {
      id: "system",
      label: "Automático",
      helper: "Segue o aparelho",
      icon: Monitor,
    },
    { id: "light", label: "Claro", helper: "Sempre claro", icon: Sun },
    { id: "dark", label: "Escuro", helper: "Sempre escuro", icon: Moon },
  ];

  return (
    <div className="settings-stack">
      <section className="settings-card">
        <div className="settings-heading">
          <span className="settings-icon">
            <Sun size={19} aria-hidden="true" />
          </span>
          <div>
            <h2>Aparência</h2>
            <p>Escolha como o Aloca3D aparece neste dispositivo.</p>
          </div>
        </div>
        <div className="theme-options">
          {themeOptions.map((option) => {
            const Icon = option.icon;
            return (
              <button
                type="button"
                key={option.id}
                className={preference === option.id ? "selected" : ""}
                onClick={() => setPreference(option.id)}
                aria-pressed={preference === option.id}
              >
                <span>
                  <Icon size={19} aria-hidden="true" />
                </span>
                <strong>{option.label}</strong>
                <small>{option.helper}</small>
                {preference === option.id && (
                  <Check className="theme-check" size={17} aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-heading">
          <span className="settings-icon backup">
            <Download size={19} aria-hidden="true" />
          </span>
          <div>
            <h2>Backup e restauração</h2>
            <p>Proteja seus registros com uma cópia completa em JSON.</p>
          </div>
        </div>
        <div className="backup-panel">
          <div>
            <span className="backup-count">{transactionCount}</span>
            <p>
              movimentações salvas {cloudEnabled ? "na sua conta" : "neste dispositivo"}
            </p>
            <small>
              {lastBackup
                ? `Último backup em ${new Date(lastBackup).toLocaleString(
                    "pt-BR",
                    { dateStyle: "short", timeStyle: "short" },
                  )}`
                : "Nenhum backup exportado ainda"}
            </small>
          </div>
          <div className="backup-actions">
            <button className="button primary" type="button" onClick={onExport}>
              <Download size={17} aria-hidden="true" />
              Exportar backup
            </button>
            <label className="button secondary file-button">
              <Upload size={17} aria-hidden="true" />
              Restaurar arquivo
              <input type="file" accept=".json,application/json" onChange={onImport} />
            </label>
          </div>
        </div>
        <div className="security-callout">
          <Shield size={18} aria-hidden="true" />
          <p>
            O arquivo contém seus registros financeiros. Guarde-o em um local
            privado e protegido.
          </p>
        </div>
      </section>

      <section className="settings-card account-card">
        <div className="settings-heading">
          <span className="account-avatar">
            {user?.displayName
              ?.split(" ")
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase() || "RG"}
          </span>
          <div>
            <h2>{user?.displayName || "Rafael · ambiente local"}</h2>
            <p>
              {user
                ? `${user.email} · dados sincronizados com segurança`
                : "Prévia local sem sincronização em nuvem."}
            </p>
          </div>
        </div>
        <span className="local-badge">
          {user ? "Google conectado" : "Prévia local"}
        </span>
      </section>
    </div>
  );
}

function ModalFrame({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        aria-describedby="modal-description"
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.99 }}
        transition={{ duration: 0.2 }}
      >
        <header className="modal-header">
          <div>
            <span className="page-eyebrow">Aloca3D</span>
            <h2 id="modal-title">{title}</h2>
            <p id="modal-description">{description}</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Fechar janela"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {children}
      </motion.section>
    </motion.div>
  );
}

function EntryModal({
  transaction,
  onClose,
  onSave,
}: {
  transaction?: LedgerTransaction;
  onClose: () => void;
  onSave: (
    values: Omit<TransactionSnapshot, "kind">,
    editingId?: string,
    reason?: string,
  ) => void;
}) {
  const [reference, setReference] = useState(transaction?.reference || "");
  const [date, setDate] = useState(transaction?.date || todayValue());
  const [units, setUnits] = useState(`${transaction?.units || 1}`);
  const [note, setNote] = useState(transaction?.note || "");
  const [reason, setReason] = useState("");
  const [amounts, setAmounts] = useState<Record<BucketId, string>>(() =>
    Object.fromEntries(
      BUCKETS.map((bucket) => [
        bucket.id,
        formatInputCurrency(transaction?.allocations[bucket.id] || 0),
      ]),
    ) as Record<BucketId, string>,
  );
  const [error, setError] = useState("");

  const allocations = useMemo(
    () =>
      Object.fromEntries(
        BUCKETS.map((bucket) => [
          bucket.id,
          parseCurrencyInput(amounts[bucket.id]),
        ]),
      ) as AllocationMap,
    [amounts],
  );
  const total = Object.values(allocations).reduce(
    (sum, amount) => sum + amount,
    0,
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsedUnits = Number.parseInt(units, 10);
    if (!reference.trim()) {
      setError("Informe uma referência para identificar esta entrada.");
      return;
    }
    if (!Number.isInteger(parsedUnits) || parsedUnits < 1) {
      setError("A quantidade deve ser um número inteiro a partir de 1.");
      return;
    }
    if (total <= 0) {
      setError("Distribua algum valor em pelo menos um caixa.");
      return;
    }
    if (transaction && !reason.trim()) {
      setError("Explique o motivo da correção para preservar o histórico.");
      return;
    }

    onSave(
      {
        date,
        reference: reference.trim(),
        units: parsedUnits,
        note: note.trim() || undefined,
        allocations,
      },
      transaction?.id,
      reason.trim() || undefined,
    );
  };

  return (
    <ModalFrame
      title={transaction ? "Corrigir entrada" : "Nova entrada"}
      description={
        transaction
          ? "A versão anterior será preservada no histórico."
          : "Distribua o valor líquido recebido entre os oito caixas."
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <div className="form-grid">
            <label className="field field-wide">
              <span>Referência da entrada</span>
              <input
                autoFocus
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Ex.: Pedido de 125 chaveiros"
                maxLength={90}
                required
              />
            </label>
            <label className="field">
              <span>Data da entrada</span>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Quantidade de unidades</span>
              <input
                type="number"
                min="1"
                step="1"
                value={units}
                onChange={(event) => setUnits(event.target.value)}
                required
              />
            </label>
          </div>

          <div className="allocation-heading">
            <div>
              <span>Distribuição</span>
              <h3>Quanto vai para cada caixa?</h3>
            </div>
            <div className="entry-total">
              <span>Total da entrada</span>
              <strong>{formatCurrency(total)}</strong>
            </div>
          </div>

          <div className="allocation-grid">
            {BUCKETS.map((bucket) => {
              const Icon = bucket.icon;
              return (
                <label
                  className="money-field"
                  key={bucket.id}
                  style={
                    {
                      "--bucket-color": bucket.color,
                      "--bucket-soft": bucket.softColor,
                    } as React.CSSProperties
                  }
                >
                  <span className="money-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="money-copy">
                    <strong>{bucket.shortLabel}</strong>
                    <small>{bucket.description}</small>
                  </span>
                  <span className="currency-control">
                    <span>R$</span>
                    <input
                      inputMode="decimal"
                      value={amounts[bucket.id]}
                      onChange={(event) =>
                        setAmounts((current) => ({
                          ...current,
                          [bucket.id]: event.target.value,
                        }))
                      }
                      placeholder="0,00"
                      aria-label={`Valor para ${bucket.label}`}
                    />
                  </span>
                </label>
              );
            })}
          </div>

          <label className="field field-wide">
            <span>Observação <small>opcional</small></span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Alguma informação útil sobre esta entrada"
              rows={2}
              maxLength={240}
            />
          </label>

          {transaction && (
            <label className="field field-wide correction-field">
              <span>Motivo da correção</span>
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ex.: valor do filamento digitado incorretamente"
                required
                maxLength={160}
              />
              <small>
                O valor anterior, a data e este motivo ficarão registrados.
              </small>
            </label>
          )}

          {error && (
            <div className="form-error" role="alert">
              <AlertTriangle size={17} aria-hidden="true" />
              {error}
            </div>
          )}
        </div>
        <footer className="modal-footer">
          <button className="button ghost" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="button primary" type="submit">
            <Check size={18} aria-hidden="true" />
            {transaction ? "Salvar correção" : "Registrar entrada"}
          </button>
        </footer>
      </form>
    </ModalFrame>
  );
}

function WithdrawalModal({
  transaction,
  balances,
  onClose,
  onSave,
}: {
  transaction?: LedgerTransaction;
  balances: AllocationMap;
  onClose: () => void;
  onSave: (
    values: Omit<TransactionSnapshot, "kind" | "units">,
    editingId?: string,
    reason?: string,
  ) => void;
}) {
  const originalBucket = transaction
    ? BUCKETS.find((bucket) => transaction.allocations[bucket.id] < 0)?.id
    : undefined;
  const originalAmount = transaction
    ? Math.abs(getTransactionTotal(transaction))
    : 0;
  const [bucketId, setBucketId] = useState<BucketId>(
    originalBucket || "filament",
  );
  const [amount, setAmount] = useState(formatInputCurrency(originalAmount));
  const [date, setDate] = useState(transaction?.date || todayValue());
  const [description, setDescription] = useState(
    transaction?.reference || "",
  );
  const [note, setNote] = useState(transaction?.note || "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const amountCents = parseCurrencyInput(amount);
  const projectedBalance = balances[bucketId] - amountCents;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!description.trim()) {
      setError("A descrição da retirada é obrigatória.");
      return;
    }
    if (amountCents <= 0) {
      setError("Informe um valor de retirada maior que zero.");
      return;
    }
    if (transaction && !reason.trim()) {
      setError("Explique o motivo da correção para preservar o histórico.");
      return;
    }

    const allocations = { ...EMPTY_ALLOCATIONS };
    allocations[bucketId] = -amountCents;
    onSave(
      {
        date,
        reference: description.trim(),
        note: note.trim() || undefined,
        allocations,
      },
      transaction?.id,
      reason.trim() || undefined,
    );
  };

  return (
    <ModalFrame
      title={transaction ? "Corrigir retirada" : "Nova retirada"}
      description={
        transaction
          ? "A versão anterior será preservada no histórico."
          : "Registre de qual caixa o valor será utilizado."
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <div className="withdrawal-layout">
            <div className="withdrawal-form">
              <label className="field">
                <span>Caixa utilizado</span>
                <select
                  value={bucketId}
                  onChange={(event) =>
                    setBucketId(event.target.value as BucketId)
                  }
                >
                  {BUCKETS.map((bucket) => (
                    <option value={bucket.id} key={bucket.id}>
                      {bucket.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Valor da retirada</span>
                <span className="large-currency-input">
                  <span>R$</span>
                  <input
                    autoFocus
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="0,00"
                    required
                  />
                </span>
              </label>
              <label className="field">
                <span>Data da retirada</span>
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>Descrição da retirada</span>
                <input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Ex.: Compra de PLA preto"
                  required
                  maxLength={100}
                />
              </label>
              <label className="field">
                <span>Observação <small>opcional</small></span>
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={240}
                  placeholder="Detalhes adicionais"
                />
              </label>
            </div>
            <aside className="balance-preview">
              <span>Saldo projetado</span>
              <strong className={projectedBalance < 0 ? "negative-value" : ""}>
                {projectedBalance < 0
                  ? formatCurrency(Math.abs(projectedBalance))
                  : formatCurrency(projectedBalance)}
              </strong>
              <p>
                {projectedBalance < 0
                  ? "ficarão a recompor neste caixa"
                  : "restarão disponíveis neste caixa"}
              </p>
              <div className="balance-equation">
                <span>{formatCurrency(balances[bucketId])}</span>
                <span>−</span>
                <span>{formatCurrency(amountCents)}</span>
              </div>
              {projectedBalance < 0 && (
                <div className="negative-notice">
                  <AlertTriangle size={17} aria-hidden="true" />
                  Saldo negativo é permitido e ficará sinalizado no dashboard.
                </div>
              )}
            </aside>
          </div>

          {transaction && (
            <label className="field field-wide correction-field">
              <span>Motivo da correção</span>
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ex.: retirada associada ao caixa incorreto"
                required
                maxLength={160}
              />
            </label>
          )}

          {error && (
            <div className="form-error" role="alert">
              <AlertTriangle size={17} aria-hidden="true" />
              {error}
            </div>
          )}
        </div>
        <footer className="modal-footer">
          <button className="button ghost" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="button primary danger-action" type="submit">
            <ArrowUpFromLine size={18} aria-hidden="true" />
            {transaction ? "Salvar correção" : "Registrar retirada"}
          </button>
        </footer>
      </form>
    </ModalFrame>
  );
}

function MobileNavigation({
  view,
  setView,
}: {
  view: AppView;
  setView: (view: AppView) => void;
}) {
  return (
    <nav className="mobile-navigation" aria-label="Navegação móvel">
      <button
        type="button"
        className={view === "dashboard" ? "active" : ""}
        onClick={() => setView("dashboard")}
      >
        <LayoutDashboard size={20} aria-hidden="true" />
        Início
      </button>
      <button
        type="button"
        className={view === "history" ? "active" : ""}
        onClick={() => setView("history")}
      >
        <History size={20} aria-hidden="true" />
        Histórico
      </button>
      <button
        type="button"
        className={view === "settings" ? "active" : ""}
        onClick={() => setView("settings")}
      >
        <Settings size={20} aria-hidden="true" />
        Ajustes
      </button>
    </nav>
  );
}
