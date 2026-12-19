"use client";

import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { ResourceName, WorkspaceData } from "@/lib/types";
import { ResourceForm, type FormState } from "./resource-form";

export type AnyRecord = { id: string; [key: string]: unknown };
type Toast = { id: number; message: string; tone: "success" | "error" };

type WorkspaceContextValue = {
  data: WorkspaceData;
  setData: React.Dispatch<React.SetStateAction<WorkspaceData>>;
  save: (resource: ResourceName, values: Record<string, unknown>, id?: string) => Promise<AnyRecord>;
  remove: (resource: ResourceName, id: string) => Promise<void>;
  refresh: (resource: ResourceName) => Promise<void>;
  formState: FormState | null;
  openForm: (resource: ResourceName, record?: AnyRecord, preset?: Record<string, unknown>) => void;
  closeForm: () => void;
  notify: (message: string, tone?: "success" | "error") => void;
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return context;
}

export function WorkspaceProvider({ initialData, children }: { initialData: WorkspaceData; children: ReactNode }) {
  const [data, setData] = useState(initialData);
  const [formState, setFormState] = useState<FormState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const notify = useCallback((message: string, tone: "success" | "error" = "success") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 3800);
  }, []);

  const save = useCallback(async (resource: ResourceName, values: Record<string, unknown>, id?: string) => {
    const previous = data[resource];
    const temporaryId = id || `temp-${Date.now()}`;
    const existing = id ? previous.find((item) => item.id === id) : undefined;
    const optimistic = { ...existing, ...values, id: temporaryId, companyId: data.company.id, createdAt: existing?.createdAt || new Date(), updatedAt: new Date() } as AnyRecord;
    setData((current) => ({
      ...current,
      [resource]: id ? current[resource].map((item) => item.id === id ? optimistic : item) : [optimistic, ...current[resource]],
    }));
    try {
      const response = await fetch(id ? `/api/resources/${resource}/${id}` : `/api/resources/${resource}`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر حفظ التغييرات");
      const record = result.record as AnyRecord;
      setData((current) => ({ ...current, [resource]: current[resource].map((item) => item.id === temporaryId ? record : item) }));
      notify(id ? "تم حفظ التعديلات" : "تمت الإضافة بنجاح");
      return record;
    } catch (error) {
      setData((current) => ({ ...current, [resource]: previous }));
      notify(error instanceof Error ? error.message : "تعذر حفظ التغييرات", "error");
      throw error;
    }
  }, [data, notify]);

  const remove = useCallback(async (resource: ResourceName, id: string) => {
    const previous = data[resource];
    setData((current) => ({ ...current, [resource]: current[resource].filter((item) => item.id !== id) }));
    try {
      const response = await fetch(`/api/resources/${resource}/${id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر الحذف");
      if (resource === "conversations") setData((current) => ({ ...current, messages: current.messages.filter((message) => message.conversationId !== id) }));
      notify("تم حذف السجل");
    } catch (error) {
      setData((current) => ({ ...current, [resource]: previous }));
      notify(error instanceof Error ? error.message : "تعذر الحذف", "error");
      throw error;
    }
  }, [data, notify]);

  const refresh = useCallback(async (resource: ResourceName) => {
    try {
      const response = await fetch(`/api/resources/${resource}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData((current) => ({ ...current, [resource]: result.records }));
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تحديث البيانات", "error");
    }
  }, [notify]);

  const value = useMemo<WorkspaceContextValue>(() => ({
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
  }), [data, save, remove, refresh, formState, notify, assistantOpen]);

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
      <ResourceForm />
      <div className="pointer-events-none fixed bottom-5 left-5 z-[110] flex w-[calc(100%-40px)] max-w-sm flex-col gap-2">
        <AnimatePresence>
          {toasts.map((toast) => <motion.div key={toast.id} initial={{ opacity: 0, y: 18, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: -20 }} className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-xl ${toast.tone === "success" ? "border-[#cfe2d4] bg-[#f4fff5] text-[#286344]" : "border-[#efd0c8] bg-[#fff7f4] text-[#a44635]"}`}>{toast.tone === "success" ? <CheckCircle2 size={18} /> : <XCircle size={18} />}{toast.message}</motion.div>)}
        </AnimatePresence>
      </div>
    </WorkspaceContext.Provider>
  );
}
