import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
// Arabic glyphs (unicode-range: only downloaded when Arabic text is on screen)
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/500.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/700.css";
import "react-toastify/dist/ReactToastify.css";
import "./styles/global.css";
import "./i18n";
import { PreferencesProvider } from "./preferences/PreferencesContext";
import { AppToastContainer } from "./components/AppToastContainer";
import { AuthProvider } from "./auth/AuthContext";
import App from "./App";

// Restore the path saved by public/404.html (GitHub Pages SPA fallback).
const redirect = sessionStorage.getItem("spa-redirect");
if (redirect) {
  sessionStorage.removeItem("spa-redirect");
  history.replaceState(null, "", redirect);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
        <AppToastContainer />
      </PreferencesProvider>
    </QueryClientProvider>
  </StrictMode>,
);
