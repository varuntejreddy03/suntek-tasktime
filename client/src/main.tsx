import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { ApiError } from "./api";
import App from "./App";
import "./index.css";

const queryClient: QueryClient = new QueryClient({
  // A 401 anywhere means the session ended: drop the user so the app shows the login screen.
  queryCache: new QueryCache({
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) queryClient.setQueryData(["me"], null);
    },
  }),
  // Every failed action surfaces as a toast, so pages don't each render their own error line.
  mutationCache: new MutationCache({
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) queryClient.setQueryData(["me"], null);
      toast.error(err.message);
    },
  }),
  defaultOptions: { queries: { retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2 } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      {/* Offset below the sticky header so toasts never cover the navigation. */}
      <Toaster theme="light" position="top-center" offset={{ top: 76 }} mobileOffset={{ top: 72 }} richColors closeButton toastOptions={{ className: "font-sans" }} />
    </QueryClientProvider>
  </StrictMode>,
);
