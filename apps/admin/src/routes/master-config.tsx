import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@lux/ui/api";
import { PlusIcon } from "@lux/ui/icons";
import { isMasterKind, MASTER_KINDS, MASTERS, type MasterDef, type MasterKind, type MasterRow } from "@lux/core/masters";
import ImageUploader from "../components/admin/image-uploader";
import { Button } from "../components/ui/button";
import { useModal } from "../components/ui/confirm-dialog";
import { Checkbox, controlClass, Field, textareaClass } from "../components/ui/field";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, Thumb } from "../components/ui/page";
import { toast } from "../components/ui/toast";
import { cx, qk } from "../lib";

/** "Night Creams & Serums" → "night-creams-serums" */
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

function Tabs({ active }: { active: MasterKind }) {
  return (
    <nav aria-label="Lists" className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {MASTER_KINDS.map((k) => (
        <Link
          key={k}
          to={`/master-config/${k}`}
          aria-current={k === active ? "page" : undefined}
          className={cx(
            "flex min-h-11 shrink-0 items-center rounded-lg px-3.5 text-sm font-medium transition-colors md:min-h-10",
            k === active ? "bg-primary/10 text-primary-dark" : "text-ink/80 hover:bg-cream-dark",
          )}
        >
          {MASTERS[k].title}
        </Link>
      ))}
    </nav>
  );
}

function extraSummary(def: MasterDef, row: MasterRow) {
  return def.fields
    .filter((f) => f.type !== "image" && row.data[f.name] !== undefined && row.data[f.name] !== "")
    .map((f) => `${f.label.replace(/ \(.*\)$/, "")}: ${row.data[f.name]}${f.name === "gstRate" ? "%" : ""}`)
    .join(" · ");
}

function EditDialog({ def, row, nextSort, onClose }: { def: MasterDef; row: MasterRow | "new"; nextSort: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const ref = useModal(true);
  const formRef = useRef<HTMLFormElement>(null);
  const existing = row === "new" ? null : row;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [keyTouched, setKeyTouched] = useState(!!existing);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<{ ok: true; id: number }>(`/admin/masters/${def.kind}`, { method: "POST", body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.masters(def.kind) });
      toast(existing ? "Changes saved." : `${def.singular[0]!.toUpperCase()}${def.singular.slice(1)} added.`);
      onClose();
    },
    onError: (err) => {
      setErrors(err instanceof ApiError ? err.fieldErrors : {});
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const data = Object.fromEntries(def.fields.map((f) => [f.name, String(form.get(`data.${f.name}`) ?? "")]));
    save.mutate({
      id: existing?.id,
      key: String(form.get("key") ?? ""),
      label: String(form.get("label") ?? ""),
      sortOrder: Number(form.get("sortOrder") || 0),
      active: form.get("active") === "on",
      data,
    });
  }

  const setFieldError = (key: string) => (msg: string | undefined) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (msg) next[key] = msg;
      else delete next[key];
      return next;
    });

  return (
    <dialog
      ref={ref}
      aria-labelledby="master-edit-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!save.isPending) onClose();
      }}
      className="sheet m-auto w-full max-w-lg rounded-2xl bg-white p-0 text-ink shadow-lift backdrop:bg-ink/40 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none"
    >
      <form ref={formRef} onSubmit={onSubmit} className="flex max-h-[90dvh] flex-col">
        <h2 id="master-edit-title" className="border-b border-line px-5 py-4 font-sans text-lg font-semibold tracking-tight">
          {existing ? `Edit ${def.singular}` : `New ${def.singular}`}
        </h2>
        <div className="grid grid-cols-1 gap-x-4 overflow-y-auto px-5 pt-4 sm:grid-cols-2">
          <Field label="Name" required error={errors.label} className="sm:col-span-2">
            {(a) => (
              <input
                {...a}
                name="label"
                defaultValue={existing?.label}
                maxLength={80}
                placeholder={def.kind === "category" ? "e.g. Skincare" : def.kind === "tax_class" ? "e.g. Cosmetics 18%" : "e.g. Ordered by mistake"}
                className={controlClass}
                onChange={(e) => {
                  if (keyTouched) return;
                  const key = formRef.current?.elements.namedItem("key");
                  if (key instanceof HTMLInputElement) key.value = slugify(e.target.value);
                }}
              />
            )}
          </Field>
          <Field label="Key" required error={errors.key} hint={existing ? "Changing it breaks links to the old key" : "Filled from the name; lowercase and hyphens"}>
            {(a) => (
              <input
                {...a}
                name="key"
                defaultValue={existing?.key}
                maxLength={60}
                placeholder="e.g. skincare"
                className={`${controlClass} font-mono`}
                onChange={() => setKeyTouched(true)}
              />
            )}
          </Field>
          <Field label="Sort order" required error={errors.sortOrder} hint="Lower shows first">
            {(a) => <input {...a} name="sortOrder" type="number" min={0} max={9999} defaultValue={existing?.sortOrder ?? nextSort} inputMode="numeric" placeholder="e.g. 10" className={controlClass} />}
          </Field>
          {def.fields.map((f) => {
            const err = errors[`data.${f.name}`];
            const value = existing?.data[f.name];
            const wideField = f.type === "textarea" || f.type === "image";
            return (
              <Field key={f.name} label={f.label} required={f.required} error={err} hint={f.hint} className={wideField ? "sm:col-span-2" : undefined}>
                {(a) =>
                  f.type === "image" ? (
                    <ImageUploader id={a.id} describedBy={a["aria-describedby"]} name={`data.${f.name}`} initial={value ? [String(value)] : []} onError={setFieldError(`data.${f.name}`)} />
                  ) : f.type === "textarea" ? (
                    <textarea {...a} name={`data.${f.name}`} defaultValue={value ?? ""} rows={2} maxLength={f.maxLength} placeholder={f.placeholder} className={textareaClass} />
                  ) : (
                    <input
                      {...a}
                      name={`data.${f.name}`}
                      type={f.type === "number" ? "number" : "text"}
                      inputMode={f.type === "number" ? "decimal" : undefined}
                      step={f.type === "number" ? "any" : undefined}
                      min={f.min}
                      max={f.max}
                      maxLength={f.maxLength}
                      defaultValue={value ?? ""}
                      placeholder={f.placeholder}
                      className={controlClass}
                    />
                  )
                }
              </Field>
            );
          })}
          <div className="pb-4 sm:col-span-2">
            <Checkbox name="active" label="Active" hint="Switched-off entries disappear from dropdowns and the store" defaultChecked={existing?.active ?? true} />
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
          <Button onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={save.isPending}>
            {existing ? "Save changes" : `Add ${def.singular}`}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function MasterList({ def }: { def: MasterDef }) {
  const [editing, setEditing] = useState<MasterRow | "new" | null>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: qk.masters(def.kind),
    queryFn: () => api<{ rows: MasterRow[] }>(`/admin/masters/${def.kind}`),
  });
  const rows = data?.rows ?? [];
  const nextSort = rows.length ? Math.max(...rows.map((r) => r.sortOrder)) + 10 : 10;
  const hasImage = def.fields.some((f) => f.type === "image");

  return (
    <Panel
      title={def.title}
      action={
        <Button size="sm" variant="primary" onClick={() => setEditing("new")}>
          <PlusIcon size={16} />
          Add
        </Button>
      }
    >
      <p className="border-b border-line px-4 py-3 text-sm text-muted sm:px-5">{def.description}</p>
      {isPending ? (
        <ul aria-hidden="true" className="divide-y divide-line">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="mt-2 h-3 w-24" />
              </div>
              <Skeleton className="h-9 w-16" />
            </li>
          ))}
        </ul>
      ) : error ? (
        <div className="p-4">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={`No ${def.title.toLowerCase()} yet.`}
          description={`Add the first ${def.singular} to use it across the store.`}
          action={
            <Button variant="primary" onClick={() => setEditing("new")}>
              Add {def.singular}
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const extra = extraSummary(def, r);
            return (
              <li key={r.id} className={cx("flex items-center gap-3 px-4 py-3 sm:px-5", !r.active && "bg-cream/60")}>
                {hasImage ? <Thumb src={String(r.data.image ?? "")} size="sm" /> : null}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium">
                    {r.label}
                    {!r.active ? <span className="rounded-full bg-cream-dark px-2 py-0.5 text-xs font-medium text-muted">Off</span> : null}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    <span className="font-mono">{r.key}</span>
                    {extra ? ` · ${extra}` : ""}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)} aria-label={`Edit ${r.label}`}>
                  Edit
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {editing ? <EditDialog def={def} row={editing} nextSort={nextSort} onClose={() => setEditing(null)} /> : null}
    </Panel>
  );
}

export default function MasterConfig() {
  const { master } = useParams();
  if (!master) return <Navigate to={`/master-config/${MASTER_KINDS[0]}`} replace />;
  if (!isMasterKind(master)) {
    return <EmptyState title="There's no list here." description="Pick a list from the tabs." action={<Link to="/master-config" className="text-sm text-primary underline">Open master config</Link>} />;
  }
  return (
    <>
      <PageHeader title="Master config" subtitle="The lists every dropdown in the store and admin reads from." />
      <Tabs active={master} />
      <MasterList key={master} def={MASTERS[master]} />
    </>
  );
}
