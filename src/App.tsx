import { useEffect, useLayoutEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { OrionLoader } from "./components/OrionLoader";

import { Toaster } from "@/components/ui/sonner";
import { NotificationToasts } from "./components/NotificationToasts";
import { TooltipProvider } from "@/components/ui/tooltip";

import Index from "./pages/index";
import { ThemeModeProvider } from "./ThemeMode";
import NotFound from "./pages/NotFound";
import { AuthPage } from "./pages/AuthPages";
import { ForgotPasswordPage, InitialPasswordPage, NewPasswordPage, PasswordResetDonePage, VerifyResetCodePage } from "./pages/PasswordResetPages";
import "./password-reset.css";
import { OrionProvider, useOrion } from "./OrionContext";
import { NotificationsProvider } from "./NotificationsContext";
import { getMyStores } from "./lib/store-service";
import {
  CartPage,
  AboutPage,
  HomePage,
  MarketplacePage,
  OpportunityDetailPage,
  OpportunitiesPage,
  ProductPage,
  ProfileSelectionPage,
  PurchasesPage,
  PublicLayout,
  StoreSelectionPage,
  StorefrontPage,
} from "./pages/PublicPages";
import { CheckoutPage } from "./pages/CheckoutPage";
import { ConditionsPage, HelpPage } from "./pages/SupportPages";

const queryClient = new QueryClient();

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (hash) {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  return null;
}

function DashboardGate() {
  const { session, activeStoreId } = useOrion();
  const location = useLocation();
  const [ownedStoreIds, setOwnedStoreIds] = useState<string[] | null>(null);
  const [storeLoadError, setStoreLoadError] = useState("");
  const [storeRetry, setStoreRetry] = useState(0);

  useEffect(() => {
    let isMounted = true;
    if (!session?.token || session.role !== "COMMERCANT") {
      setOwnedStoreIds(null);
      setStoreLoadError("");
      return () => { isMounted = false; };
    }
    setOwnedStoreIds(null);
    setStoreLoadError("");
    getMyStores(session.token)
      .then((stores) => {
        if (isMounted) setOwnedStoreIds(stores.map((store) => String(store.id)));
      })
      .catch((reason: unknown) => {
        if (isMounted) setStoreLoadError(reason instanceof Error ? reason.message : "Impossible de vérifier vos boutiques.");
      });
    return () => { isMounted = false; };
  }, [session?.token, session?.role, storeRetry]);

  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // Première connexion d'un gestionnaire de livraison : il choisit son mot de passe avant tout.
  if (session.mustSetPassword) return <Navigate to="/definir-mot-de-passe" replace />;
  const adminOnlyPath = /^\/dashboard\/(overview|users|reports|settings|delivery-services|store-categories|product-categories|mission-types|help)(\/|$)/.test(location.pathname);
  if (session.role === "ADMIN" && (location.pathname === "/dashboard" || location.pathname === "/dashboard/")) return <Navigate to="/dashboard/overview" replace />;
  // Comptes de livraison : uniquement leurs pages (le livreur travaille sur le site ou dans l'app).
  const deliveryPath = /^\/dashboard(\/(livraisons|livreurs|notifications|statistiques|caisse))?\/?$/.test(location.pathname);
  if (session.role === "GESTIONNAIRE_LIVRAISON" && !deliveryPath) return <Navigate to="/dashboard" replace />;
  if (session.role === "LIVREUR" && !/^\/dashboard(\/courses\/\d+)?\/?$/.test(location.pathname)) return <Navigate to="/dashboard" replace />;
  if (session.role !== "ADMIN" && adminOnlyPath) return <Navigate to="/dashboard" replace />;
  const merchantOnlyPath: boolean = /^\/dashboard\/(stores|products|marketplace|subscriptions|wallet|withdrawal-methods|analytics)(\/|$)/.test(location.pathname);
  if (merchantOnlyPath && session.role !== "COMMERCANT" && session.role !== "ADMIN") return <Navigate to="/dashboard" replace />;
  // Store management must remain reachable so a merchant can create/select their first store.
  // Ses achats personnels ne dépendent pas non plus d'une boutique.
  const needsNoStore = /^\/dashboard\/(stores|achats)(\/|$)/.test(location.pathname);
  if (session.role === "COMMERCANT" && !needsNoStore) {
    if (storeLoadError) return <div className="dashboard-gate-loading" role="alert"><p>Impossible de vérifier vos boutiques : {storeLoadError}</p><button type="button" className="button button-dark" onClick={() => setStoreRetry((current) => current + 1)}>Réessayer</button></div>;
    if (ownedStoreIds === null) return <OrionLoader fullPage label="Chargement de votre boutique…" />;
    if (!activeStoreId || !ownedStoreIds.includes(activeStoreId)) {
      return <Navigate to="/store-selection" replace state={{ from: location.pathname }} />;
    }
  }
  return <Index />;
}

const App = () => (
  <ThemeModeProvider><QueryClientProvider client={queryClient}>
    <OrionProvider><NotificationsProvider>
      <TooltipProvider>
        <Toaster />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ScrollToTop />
          <NotificationToasts />
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/a-propos" element={<AboutPage />} />
              <Route path="/aide" element={<HelpPage />} />
              <Route path="/conditions" element={<ConditionsPage />} />
              <Route path="/marketplace" element={<MarketplacePage />} />
              <Route path="/product/:id" element={<ProductPage />} />
              <Route path="/store/:id" element={<StorefrontPage />} />
              <Route path="/opportunities" element={<OpportunitiesPage />} />
              <Route path="/opportunities/:id" element={<OpportunityDetailPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/purchases" element={<PurchasesPage />} />
              <Route path="/purchases/:id" element={<PurchasesPage />} />
            </Route>
            <Route path="/login" element={<AuthPage />} />
            <Route path="/register" element={<AuthPage register />} />
            <Route path="/definir-mot-de-passe" element={<InitialPasswordPage />} />
            <Route path="/activer-mon-compte" element={<InitialPasswordPage activation />} />
            <Route path="/mot-de-passe-oublie" element={<ForgotPasswordPage />} />
            <Route path="/mot-de-passe-oublie/code" element={<VerifyResetCodePage />} />
            <Route path="/mot-de-passe-oublie/nouveau" element={<NewPasswordPage />} />
            <Route path="/mot-de-passe-oublie/termine" element={<PasswordResetDonePage />} />
            <Route path="/profile-selection" element={<ProfileSelectionPage />} />
            <Route path="/store-selection" element={<StoreSelectionPage />} />
            <Route path="/dashboard/*" element={<DashboardGate />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </NotificationsProvider></OrionProvider>
  </QueryClientProvider></ThemeModeProvider>
);

export default App;
