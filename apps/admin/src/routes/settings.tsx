import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@lux/ui/api";
import { STATE_NAMES, type StoreSettings } from "@lux/core/store";
import { Button } from "../components/ui/button";
import { Checkbox, controlClass, Field, textareaClass } from "../components/ui/field";
import { ErrorState, PageHeader, Panel, Skeleton } from "../components/ui/page";
import { toast } from "../components/ui/toast";
import { qk } from "../lib";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Panel title={title}>
      {hint ? <p className="px-4 pt-3 text-sm text-muted sm:px-5">{hint}</p> : null}
      <div className="grid grid-cols-1 gap-x-4 p-4 pb-2 sm:grid-cols-2 sm:p-5 sm:pb-3">{children}</div>
    </Panel>
  );
}

const wide = "sm:col-span-2";
const NUMBER_KEYS = ["shippingFee", "freeShipThreshold", "codMaxAmount", "codRtoBlockAfter", "lowStockAt", "criticalStockAt"] as const;

/** FormData → the JSON shape the API validates (numbers and the checkbox typed). */
function toSettings(form: FormData): StoreSettings {
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  return {
    ...(raw as unknown as StoreSettings),
    ...Object.fromEntries(NUMBER_KEYS.map((k) => [k, Number(raw[k] || 0)])),
    codEnabled: form.get("codEnabled") === "on",
  };
}

function SettingsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      {[6, 4, 4].map((n, s) => (
        <div key={s} className="rounded-xl border border-line bg-white p-5">
          <Skeleton className="h-4 w-32" />
          <div className="mt-5 grid gap-x-4 gap-y-6 sm:grid-cols-2">
            {Array.from({ length: n }, (_, i) => (
              <div key={i}>
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="mt-2 h-11" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SettingsForm({ s }: { s: StoreSettings }) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: (body: StoreSettings) => api<{ settings: StoreSettings }>("/admin/settings", { method: "POST", body: { ...body } }),
    onSuccess: (data) => {
      setErrors({});
      queryClient.setQueryData(qk.settings, data);
      toast("Settings saved. The store shows them within a minute.");
    },
    onError: (err) => {
      setErrors(err instanceof ApiError ? err.fieldErrors : {});
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(toSettings(new FormData(e.currentTarget)));
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4">
      <Section title="Business and tax" hint="Printed on invoices and shown in the store footer, as the E-Commerce Rules require.">
        <Field label="Legal business name" required error={errors.legalName} hint="As on your GST registration">
          {(a) => <input {...a} name="legalName" defaultValue={s.legalName} maxLength={120} placeholder="e.g. Luxeris Enterprises" className={controlClass} />}
        </Field>
        <Field label="GSTIN" error={errors.gstin} hint="Leave empty if not registered: invoices print as a Bill of Supply">
          {(a) => <input {...a} name="gstin" defaultValue={s.gstin} maxLength={15} placeholder="e.g. 24ABCDE1234F1Z5" className={`${controlClass} uppercase`} />}
        </Field>
        <Field label="Address" error={errors.address} className={wide}>
          {(a) => <textarea {...a} name="address" defaultValue={s.address} rows={2} maxLength={300} placeholder="e.g. 12, Shanti Nagar, Waghawadi Road" className={textareaClass} />}
        </Field>
        <Field label="City" required error={errors.city}>
          {(a) => <input {...a} name="city" defaultValue={s.city} maxLength={80} placeholder="e.g. Bhavnagar" className={controlClass} />}
        </Field>
        <Field label="State" required error={errors.state} hint="Same-state buyers pay CGST + SGST, others IGST">
          {(a) => (
            <select {...a} name="state" defaultValue={s.state} className={controlClass}>
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Pincode" error={errors.pincode}>
          {(a) => <input {...a} name="pincode" defaultValue={s.pincode} inputMode="numeric" maxLength={6} placeholder="e.g. 364001" className={controlClass} />}
        </Field>
        <Field label="Invoice prefix" required error={errors.invoicePrefix} hint="Invoices are numbered PREFIX/26-27/0001">
          {(a) => <input {...a} name="invoicePrefix" defaultValue={s.invoicePrefix} maxLength={6} placeholder="e.g. LUX" className={`${controlClass} uppercase`} />}
        </Field>
      </Section>

      <Section title="Contact">
        <Field label="Support email" error={errors.email} hint="Leave empty to hide it">
          {(a) => <input {...a} name="email" type="email" defaultValue={s.email} placeholder="e.g. care@luxeris.in" className={controlClass} />}
        </Field>
        <Field label="WhatsApp number" error={errors.whatsapp} hint="With 91 in front. Used for the store's WhatsApp buttons">
          {(a) => <input {...a} name="whatsapp" defaultValue={s.whatsapp} inputMode="tel" maxLength={16} placeholder="e.g. 919876543210" className={controlClass} />}
        </Field>
      </Section>

      <Section title="Grievance officer" hint="Required by the Consumer Protection (E-Commerce) Rules, 2020. Shown in the footer and on the Contact page.">
        <Field label="Name" error={errors.grievanceName}>
          {(a) => <input {...a} name="grievanceName" defaultValue={s.grievanceName} maxLength={80} placeholder="e.g. Jenil Patel" className={controlClass} />}
        </Field>
        <Field label="Email" error={errors.grievanceEmail}>
          {(a) => <input {...a} name="grievanceEmail" type="email" defaultValue={s.grievanceEmail} placeholder="e.g. grievance@luxeris.in" className={controlClass} />}
        </Field>
        <Field label="Phone" error={errors.grievancePhone}>
          {(a) => <input {...a} name="grievancePhone" defaultValue={s.grievancePhone} inputMode="tel" maxLength={20} placeholder="e.g. +91 98765 43210" className={controlClass} />}
        </Field>
      </Section>

      <Section title="Shipping">
        <Field label="Shipping fee (₹)" required error={errors.shippingFee} hint="Charged below the free-shipping amount">
          {(a) => <input {...a} name="shippingFee" type="number" min={0} defaultValue={s.shippingFee} inputMode="numeric" placeholder="e.g. 50" className={controlClass} />}
        </Field>
        <Field label="Free shipping from (₹)" required error={errors.freeShipThreshold}>
          {(a) => <input {...a} name="freeShipThreshold" type="number" min={0} defaultValue={s.freeShipThreshold} inputMode="numeric" placeholder="e.g. 600" className={controlClass} />}
        </Field>
      </Section>

      <Section title="Cash on delivery">
        <div className={`${wide} pb-4`}>
          <Checkbox name="codEnabled" label="Offer cash on delivery" hint="Switch off to take online payments only" defaultChecked={s.codEnabled} />
        </div>
        <Field label="Largest COD order (₹)" required error={errors.codMaxAmount} hint="0 = no limit">
          {(a) => <input {...a} name="codMaxAmount" type="number" min={0} defaultValue={s.codMaxAmount} inputMode="numeric" placeholder="e.g. 5000" className={controlClass} />}
        </Field>
        <Field label="Block COD after returned parcels" required error={errors.codRtoBlockAfter} hint="A customer whose parcels come back this many times pays online only. 0 = never">
          {(a) => <input {...a} name="codRtoBlockAfter" type="number" min={0} max={20} defaultValue={s.codRtoBlockAfter} inputMode="numeric" placeholder="e.g. 2" className={controlClass} />}
        </Field>
      </Section>

      <Section title="Stock alerts">
        <Field label="Low stock at" required error={errors.lowStockAt} hint="Units left; shows a warning">
          {(a) => <input {...a} name="lowStockAt" type="number" min={0} defaultValue={s.lowStockAt} inputMode="numeric" placeholder="e.g. 10" className={controlClass} />}
        </Field>
        <Field label="Critical stock at" required error={errors.criticalStockAt} hint="Units left; time to reorder">
          {(a) => <input {...a} name="criticalStockAt" type="number" min={0} defaultValue={s.criticalStockAt} inputMode="numeric" placeholder="e.g. 5" className={controlClass} />}
        </Field>
      </Section>

      <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-line bg-cream/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Button type="submit" variant="primary" loading={save.isPending}>
          Save settings
        </Button>
      </div>
    </form>
  );
}

export default function Settings() {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: qk.settings,
    queryFn: () => api<{ settings: StoreSettings }>("/admin/settings"),
  });
  return (
    <>
      <PageHeader title="Settings" subtitle="Business details, shipping, cash on delivery and stock alerts." />
      {isPending ? <SettingsSkeleton /> : error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <SettingsForm s={data.settings} />}
    </>
  );
}
