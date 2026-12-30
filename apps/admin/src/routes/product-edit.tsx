import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import ProductForm from "../components/admin/product-form";
import StockPanel from "../components/admin/stock-panel";
import { Button, buttonClass } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/confirm-dialog";
import { ExternalIcon } from "../components/ui/icons";
import { ErrorState, isNotFound, NotFound, PageHeader, Skeleton } from "../components/ui/page";
import { ProductState } from "../components/ui/status-badge";
import { toast } from "../components/ui/toast";
import { qk, storeUrl } from "../lib";
import type { ProductDetail } from "../types";

const BACK = { to: "/products", label: "Products" };

function FormSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="mb-3 h-4 w-20" />
      <Skeleton className="h-8 w-64" />
      {[6, 5, 2].map((n, s) => (
        <div key={s} className="mt-4 rounded-xl border border-line bg-white p-5">
          <Skeleton className="h-4 w-28" />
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

function EditProduct({ id }: { id: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"delete" | "restore" | null>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: qk.product(id),
    queryFn: () => api<ProductDetail>(`/admin/products/${id}`),
  });

  const action = useMutation({
    mutationFn: (kind: "delete" | "restore") =>
      kind === "delete"
        ? api(`/admin/products/${id}`, { method: "DELETE" })
        : api(`/admin/products/${id}/restore`, { method: "POST" }),
    onSuccess: async (_d, kind) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.lists("products") }),
        queryClient.invalidateQueries({ queryKey: qk.stats }),
      ]);
      if (kind === "delete") {
        queryClient.removeQueries({ queryKey: qk.product(id) });
        toast("Product deleted. Find it under Visibility → Deleted to restore it.");
        navigate("/products", { replace: true });
      } else {
        await queryClient.invalidateQueries({ queryKey: qk.product(id) });
        toast("Product restored. It's inactive until you switch it on.");
      }
    },
    onSettled: () => setConfirm(null),
  });

  if (isPending) return <FormSkeleton />;
  if (error) {
    return isNotFound(error) ? (
      <NotFound backTo={BACK.to} backLabel="All products" />
    ) : (
      <>
        <PageHeader back={BACK} title="Product" />
        <ErrorState error={error} onRetry={() => void refetch()} />
      </>
    );
  }

  const p = data.product;
  const deleted = !!p.deletedAt;
  return (
    <>
      <PageHeader
        back={BACK}
        title={p.name}
        badge={<ProductState active={p.active} deleted={deleted} />}
        subtitle={<span className="font-mono text-xs">{p.slug}</span>}
        actions={
          deleted ? (
            <Button variant="primary" onClick={() => setConfirm("restore")}>
              Restore
            </Button>
          ) : (
            <>
              {p.active ? (
                <a href={storeUrl(`/products/${p.slug}`)} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost")}>
                  <ExternalIcon size={16} />
                  View in store
                </a>
              ) : null}
              <Button variant="danger" onClick={() => setConfirm("delete")}>
                Delete
              </Button>
            </>
          )
        }
      />
      {deleted ? (
        <p role="status" className="mb-4 rounded-lg border border-berry/20 bg-berry/5 px-4 py-3 text-sm text-ink">
          This product is deleted, so it's hidden from the store and the product list. Restore it to bring it back (as inactive).
        </p>
      ) : null}
      {deleted ? null : (
        <div className="mb-4">
          <StockPanel productId={id} />
        </div>
      )}
      <ProductForm key={p.id} detail={data} />
      <ConfirmDialog
        open={confirm !== null}
        tone={confirm === "delete" ? "danger" : "primary"}
        title={confirm === "delete" ? `Delete “${p.name}”?` : `Restore “${p.name}”?`}
        description={
          confirm === "delete"
            ? "It disappears from the store straight away. Past orders keep their details, and you can restore it later from Products → Visibility → Deleted."
            : "It comes back inactive, so it won't appear in the store until you switch Active on and save."
        }
        confirmLabel={confirm === "delete" ? "Delete product" : "Restore product"}
        busy={action.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && action.mutate(confirm)}
      />
    </>
  );
}

export default function ProductEdit() {
  const { id } = useParams();
  if (!id) {
    return (
      <>
        <PageHeader back={BACK} title="New product" subtitle="Fill in the basics and pricing; everything else can come later." />
        <ProductForm />
      </>
    );
  }
  return <EditProduct key={id} id={id} />;
}
