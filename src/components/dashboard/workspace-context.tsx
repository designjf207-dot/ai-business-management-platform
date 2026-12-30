"use client";

import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { ResourceName, WorkspaceData } from "@/lib/types";
import { ResourceForm, type FormState } from "./resource-form";

export type AnyRecord = { id: string; [key: string]: unknown };
type Toast = {
  id: number;
  message: string;
  tone: "success" | "error";
  undoLabel?: string;
  onUndo?: () => void;
};

type SaveOptions = {
  idempotencyKey?: string;
  enableUndo?: boolean;
};

type WorkspaceContextValue = {
  data: WorkspaceData;
  setData: React.Dispatch<React.SetStateAction<WorkspaceData>>;
  save: (
    resource: ResourceName,
    values: Record<string, unknown>,
    id?: string,
    options?: SaveOptions,
  ) => Promise<AnyRecord>;
  remove: (resource: ResourceName, id: string) => Promise<void>;
  refresh: (resource: ResourceName) => Promise<void>;
  formState: FormState | null;
  openForm: (resource: ResourceName, record?: AnyRecord, preset?: Record<string, unknown>) => void;
  closeForm: () => void;
  notify: (
    message: string,
    tone?: "success" | "error",
    action?: { label: string; onClick: () => void },
  ) => void;
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return context;
}

function makeIdempotencyKey(resource: ResourceName) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${resource}-${crypto.randomUUID()}`;
  }
  return `${resource}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function WorkspaceProvider({ initialData, children }: { initialData: WorkspaceData; children: ReactNode }) {
  const [data, setData] = useState(initialData);
  const [formState, setFormState] = useState<FormState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const inflightKeys = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (
      message: string,
      tone: "success" | "error" = "success",
      action?: { label: string; onClick: () => void },
    ) => {
      const id = Date.now() + Math.random();
      setToasts((current) => [
        ...current,
        { id, message, tone, undoLabel: action?.label, onUndo: action?.onClick },
      ]);
      const ttl = action ? 9000 : 3800;
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, ttl);
    },
    [],
  );

  const save = useCallback(
    async (
      resource: ResourceName,
      values: Record<string, unknown>,
      id?: string,
      options?: SaveOptions,
    ) => {
      const idemKey = !id ? options?.idempotencyKey || makeIdempotencyKey(resource) : "";
      if (idemKey && inflightKeys.current.has(idemKey)) {
        throw new Error("العملية قيد التنفيذ بالفعل، يُرجى الانتظار لحظة.");
      }
      if (idemKey) inflightKeys.current.add(idemKey);

      const previous = data[resource];
      const temporaryId = id || `temp-${Date.now()}`;
      const existing = id ? (previous.find((item) => item.id === id) as AnyRecord | undefined) : undefined;
      const optimistic = {
        ...existing,
        ...values,
        id: temporaryId,
        companyId: data.company.id,
        createdAt: existing?.createdAt || new Date(),
        updatedAt: new Date(),
      } as AnyRecord;

      setData((current) => ({
        ...current,
        [resource]: id
          ? current[resource].map((item) => (item.id === id ? optimistic : item))
          : [optimistic, ...current[resource]],
      }));

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (idemKey) headers["Idempotency-Key"] = idemKey;

        const response = await fetch(
          id ? `/api/resources/${resource}/${id}` : `/api/resources/${resource}`,
          {
            method: id ? "PATCH" : "POST",
            headers,
            body: JSON.stringify(values),
          },
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر حفظ التغييرات");
        const record = result.record as AnyRecord;
        setData((current) => ({
          ...current,
          [resource]: current[resource].map((item) => (item.id === temporaryId ? record : item)),
        }));

        // Offer 9-second Undo for safe single-field/status updates when requested
        const canUndo =
          Boolean(id && existing && options?.enableUndo !== false) &&
          resource !== "conversations" &&
          Object.keys(values).length <= 2 &&
          Object.keys(values).every((k) => ["status", "priority", "segment", "assignedTo"].includes(k));

        if (canUndo && existing && id) {
          const rollback: Record<string, unknown> = {};
          for (const key of Object.keys(values)) {
            if (existing[key] !== undefined) rollback[key] = existing[key];
          }
          if (Object.keys(rollback).length > 0) {
            notify("تم حفظ التعديلات", "success", {
              label: "تراجع",
              onClick: () => {
                void fetch(`/api/resources/${resource}/${id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(rollback),
                })
                  .then(async (res) => {
                    if (!res.ok) return;
                    const undone = await res.json();
                    setData((curr) => ({
                      ...curr,
                      [resource]: curr[resource].map((item) =>
                        item.id === id ? (undone.record as AnyRecord) : item,
                      ),
                    }));
                    notify("تم التراجع عن التعديل");
                  })
                  .catch(() => notify("تعذر التراجع", "error"));
              },
            });
          } else {
            notify("تم حفظ التعديلات");
          }
        } else {
          notify(id ? "تم حفظ التعديلات" : "تمت الإضافة بنجاح");
        }
        return record;
      } catch (error) {
        setData((current) => ({ ...current, [resource]: previous }));
        notify(error instanceof Error ? error.message : "تعذر حفظ التغييرات", "error");
        throw error;
      } finally {
        if (idemKey) inflightKeys.current.delete(idemKey);
      }
    },
    [data, notify],
  );

  const remove = useCallback(
    async (resource: ResourceName, id: string) => {
      const previous = data[resource];
      setData((current) => ({
        ...current,
        [resource]: current[resource].filter((item) => item.id !== id),
      }));
      try {
        const response = await fetch(`/api/resources/${resource}/${id}`, { method: "DELETE" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "تعذر الحذف");
        if (resource === "conversations") {
          setData((current) => ({
            ...current,
            messages: current.messages.filter((message) => message.conversationId !== id),
          }));
        }
        notify("تم حذف السجل");
      } catch (error) {
        setData((current) => ({ ...current, [resource]: previous }));
        notify(error instanceof Error ? error.message : "تعذر الحذف", "error");
        throw error;
      }
    },
    [data, notify],
  );

  const refresh = useCallback(
    async (resource: ResourceName) => {
      try {
        const response = await fetch(`/api/resources/${resource}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setData((current) => ({ ...current, [resource]: result.records }));
      } catch (error) {
        notify(error instanceof Error ? error.message : "تعذر تحديث البيانات", "error");
      }
    },
    [notify],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      setData,
      save,
      remove,
      refresh,
      formState,
      openForm: (resource, record, preset) => setFormState({ resource, record, preset }),
      closeForm: () => setFormState(null),
      notify,
      assistantOpen,
      setAssistantOpen,
    }),
    [data, save, remove, refresh, formState, notify, assistantOpen],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
      <ResourceForm />
      <div className="pointer-events-none fixed bottom-5 left-5 z-[110] flex w-[calc(100%-40px)] max-w-sm flex-col gap-2">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: -20 }}
              className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-[var(--shadow-lg)] ${
                toast.tone === "success"
                  ? "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]"
                  : "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
              }`}
            >
              {toast.tone === "success" ? <CheckCircle2 size={18} className="shrink-0" /> : <XCircle size={18} className="shrink-0" />}
              <span className="flex-1">{toast.message}</span>
              {toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onUndo?.();
                    dismissToast(toast.id);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-forest px-2.5 py-1 text-xs font-bold text-lime transition hover:opacity-90"
                >
                  <RotateCcw size={12} />
                  {toast.undoLabel || "تراجع"}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </WorkspaceContext.Provider>
  );
}
