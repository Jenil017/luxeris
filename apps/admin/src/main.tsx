import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, useRouteError } from "react-router";
import { RouterProvider } from "react-router/dom";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError, humanizeError } from "@lux/ui/api";
import RequireRole from "@lux/ui/require-role";
import { toast, Toaster } from "./components/ui/toast";
import { EmptyState } from "./components/ui/page";
import Shell, { type RouteHandle } from "./routes/layout";
import Login from "./routes/login";
import Dashboard from "./routes/dashboard";
import Orders from "./routes/orders";
import OrderDetail from "./routes/order-detail";
import Products from "./routes/products";
import ProductEdit from "./routes/product-edit";
import Customers from "./routes/customers";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 4xx won't change on retry (not found, validation, signed out).
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
  // One error surface for every failed mutation; field errors render inline too.
  mutationCache: new MutationCache({ onError: (err) => toast(humanizeError(err), "error") }),
});

function RouteError() {
  const error = useRouteError();
  console.error(error);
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
    </QueryClientProvider>
  </StrictMode>,
);
