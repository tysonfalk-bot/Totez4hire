import { lazy, Suspense, useEffect, useRef } from "react";
import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import Landing from "@/pages/Landing";
import SignUp from "@/pages/SignUp";
import Login from "@/pages/Login";
import DriverDashboard from "@/pages/DriverDashboard";
import UnifiedMap from "@/pages/UnifiedMap";
import BrowseDriversMap from "@/pages/BrowseDriversMap";
import DriverOnboarding from "@/pages/DriverOnboarding";
import TermsAndConditions from "@/pages/TermsAndConditions";
import AdminDashboard from "@/pages/AdminDashboard";
import AdminToteDetail from "@/pages/AdminToteDetail";
import AdminLogin from "@/pages/AdminLogin";
import NotFound from "@/pages/not-found";
import { FeedbackButton } from "@/components/FeedbackButton";
import MyTotes from "@/pages/MyTotes";
import RoutesMap from "@/pages/RoutesMap";
import { ViewAsBanner } from "@/components/ViewAsBanner";

const RequestDelivery = lazy(() => import("@/pages/RequestDelivery"));
const RequestFlow = lazy(() => import("@/pages/RequestFlow"));
const DriverFlow = lazy(() => import("@/pages/DriverFlow"));

const TITLES: Record<string, string> = {
  "/": "Totes4Hire - Rural Delivery Marketplace",
  "/signup": "Sign up - Totes4Hire",
  "/login": "Log in - Totes4Hire",
  "/request": "Request a delivery - Totes4Hire",
  "/requests": "Browse requests - Totes4Hire",
  "/my-totes": "My Totes - Totes4Hire",
  "/drivers": "Browse drivers - Totes4Hire",
  "/driver/register": "Become a driver - Totes4Hire",
  "/driver/dashboard": "Driver dashboard - Totes4Hire",
  "/policies": "Terms and policies - Totes4Hire",
};

/** Updates the tab title and moves focus to the new page on client-side navigation (for screen readers). */
function RouteFocus() {
  const [location] = useLocation();
  const first = useRef(true);
  useEffect(() => {
    document.title = TITLES[location] || (location.startsWith("/admin") ? "Admin - Totes4Hire" : "Totes4Hire");
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      const main = document.getElementById("main-content");
      const h1 = main?.querySelector("h1") as HTMLElement | null;
      const target = h1 || main;
      if (target) {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: false });
      }
      window.scrollTo(0, 0);
    }, 50);
    return () => window.clearTimeout(t);
  }, [location]);
  return null;
}

function Router() {
  return (
    <Suspense fallback={<div role="status" className="flex items-center justify-center h-screen">Loading…</div>}>
      <Switch>
        <Route path="/" component={Landing} />
        <Route path="/signup" component={SignUp} />
        <Route path="/login" component={Login} />
        <Route path="/request" component={RequestFlow} />
        <Route path="/request/full" component={RequestDelivery} />
        <Route path="/requests" component={UnifiedMap} />
        <Route path="/my-totes" component={MyTotes} />
        <Route path="/routes" component={RoutesMap} />
        <Route path="/drivers" component={BrowseDriversMap} />
        <Route path="/driver/register" component={DriverFlow} />
        <Route path="/driver/register/full" component={DriverOnboarding} />
        <Route path="/driver/dashboard" component={DriverDashboard} />
        <Route path="/policies" component={TermsAndConditions} />
        <Route path="/admin/b3x/login" component={AdminLogin} />
        <Route path="/admin/b3x/totes/:id" component={AdminToteDetail} />
        <Route path="/admin/b3x" component={AdminDashboard} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <a href="#main-content" className="skip-link">Skip to main content</a>
          <ViewAsBanner />
          <RouteFocus />
          <Toaster />
          <Router />
          <FeedbackButton />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

