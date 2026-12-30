import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link } from "react-router";
import { RouterProvider } from "react-router/dom";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@lux/ui/api";
import { ErrorDialog, showError } from "@lux/ui/error-dialog";
import RequireRole from "@lux/ui/require-role";
import { Toaster } from "./components/ui/toast";
import { EmptyState } from "./components/ui/page";
import Shell, { type RouteHandle } from "./routes/layout";
import Login from "./routes/login";
import Dashboard from "./routes/dashboard";
import Orders from "./routes/orders";
import OrderDetail from "./routes/order-detail";
import Products from "./routes/products";
import ProductEdit from "./routes/product-edit";
import Customers from "./routes/customers";
import Settings from "./routes/settings";
import MasterConfig from "./routes/master-config";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 4xx won't change on retry (not found, validation, signed out).
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
  // One error surface for every failed mutation. A 400 with per-field messages
  // renders inline next to those fields instead (the form focuses the first one).
  mutationCache: new MutationCache({
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) return;
      showError(err);
    },
  }),
});

function RouteError() {
  return (
    <EmptyState
      title="Something went wrong on this page."
      description="Reload to try again. If it keeps happening, sign out and back in."
      action={<Link to="/" reloadDocument className="text-sm text-primary underline">Reload the dashboard</Link>}
    />
  );
}

const page = (title: string): { handle: RouteHandle } => ({ handle: { title } });

const router = createBrowserRouter([
  { path: "/login", element: <Login />, ...page("Sign in"), errorElement: <RouteError /> },
  {
    path: "/",
    element: (
      <RequireRole role="admin" loginPath="/login">
        <Shell />
      </RequireRole>
    ),
    errorElement: <RouteError />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Dashboard />, ...page("Dashboard") },
          { path: "orders", element: <Orders />, ...page("Orders") },
          { path: "orders/:id", element: <OrderDetail />, ...page("Order") },
          { path: "products", element: <Products />, ...page("Products") },
          { path: "products/new", element: <ProductEdit />, ...page("New product") },
          { path: "products/:id", element: <ProductEdit />, ...page("Edit product") },
          { path: "customers", element: <Customers />, ...page("Customers") },
          { path: "master-config/:master?", element: <MasterConfig />, ...page("Master config") },
          { path: "settings", element: <Settings />, ...page("Settings") },
          {
            path: "*",
            ...page("Not found"),
            element: (
              <EmptyState
                title="There's no page here."
                description="The link may be out of date. Use the menu to get where you were going."
                action={<Link to="/" className="text-sm text-primary underline">Go to the dashboard</Link>}
              />
            ),
          },
        ],
      },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
      <ErrorDialog />
    </QueryClientProvider>
  </StrictMode>,
);
