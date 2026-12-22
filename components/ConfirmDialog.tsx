"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

export type ConfirmField = {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
};

export type ConfirmDialogOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  children?: ReactNode;
  fields?: ConfirmField[];
};

type DialogState = ConfirmDialogOptions & {
  resolve: (value: boolean | Record<string, string> | null) => void;
  mode: "confirm" | "prompt";
};

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hasAttribute("disabled") && el.tabIndex !== -1);
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  busy = false,
  children,
  fields,
  values,
  onFieldChange,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  children?: ReactNode;
  fields?: ConfirmField[];
  values?: Record<string, string>;
  onFieldChange?: (name: string, value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  const busyRef = useRef(busy);
  onCancelRef.current = onCancel;
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const focusable = panel ? getFocusable(panel) : [];
    const initial = fields?.length ? focusable.find((el) => el.tagName === "INPUT") : focusable.find((el) => el.dataset.confirmPrimary === "true");
    (initial ?? focusable[0])?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busyRef.current) {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = getFocusable(panel);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused.current?.focus();
    };
  }, [open, fields]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss dialog"
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-5 text-[#111827] shadow-2xl sm:p-6"
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#16A34A]">
          Bandit Wire
        </p>
        <h2 id={titleId} className="mt-1 text-xl font-black text-[#111827]">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-[#4B5563]">
            {description}
          </p>
        ) : null}
        {children ? <div className="mt-4">{children}</div> : null}
        {fields?.length ? (
          <div className="mt-4 space-y-3">
            {fields.map((field) => (
              <label key={field.name} className="block text-sm font-semibold">
                {field.label}
                <input
                  className="mt-1 w-full rounded-md border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#16A34A] focus:outline-none focus:ring-1 focus:ring-[#16A34A]"
                  value={values?.[field.name] ?? ""}
                  placeholder={field.placeholder}
                  onChange={(event) => onFieldChange?.(field.name, event.target.value)}
                />
              </label>
            ))}
          </div>
        ) : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-semibold text-[#111827] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-confirm-primary="true"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-black text-[#FFFFFF] disabled:opacity-50"
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useConfirmDialog() {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});

  const close = useCallback((result: boolean | Record<string, string> | null) => {
    setDialog((current) => {
      current?.resolve(result);
      return null;
    });
    setBusy(false);
    setValues({});
  }, []);

  const confirm = useCallback((options: ConfirmDialogOptions) => {
    return new Promise<boolean>((resolve) => {
      setBusy(false);
      setValues({});
      setDialog({
        ...options,
        mode: "confirm",
        resolve: (value) => resolve(value === true),
      });
    });
  }, []);

  const prompt = useCallback((options: ConfirmDialogOptions & { fields: ConfirmField[] }) => {
    return new Promise<Record<string, string> | null>((resolve) => {
      const initial = Object.fromEntries(options.fields.map((field) => [field.name, field.defaultValue ?? ""]));
      setBusy(false);
      setValues(initial);
      setDialog({
        ...options,
        mode: "prompt",
        resolve: (value) => resolve(value && typeof value === "object" ? value : null),
      });
    });
  }, []);

  const node = (
    <ConfirmDialog
      open={Boolean(dialog)}
      title={dialog?.title ?? ""}
      description={dialog?.description}
      confirmLabel={dialog?.confirmLabel}
      cancelLabel={dialog?.cancelLabel}
      busy={busy}
      fields={dialog?.fields}
      values={values}
      onFieldChange={(name, value) => setValues((prev) => ({ ...prev, [name]: value }))}
      onCancel={() => close(dialog?.mode === "prompt" ? null : false)}
      onConfirm={() => {
        if (!dialog) return;
        if (dialog.mode === "prompt") close(values);
        else close(true);
      }}
    >
      {dialog?.children}
    </ConfirmDialog>
  );

  return { confirm, prompt, dialog: node, setConfirmBusy: setBusy };
}
