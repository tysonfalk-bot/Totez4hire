import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { BRAND } from "@/lib/brand";
import {
  FlowShell, Question, ChipGrid, Chip, Pill, FlowInput, PrimaryButton, GhostButton, TownPicker, useStepAnnouncer,
} from "@/components/flow/Flow";

/**
 * Tap-through driver signup. Asks only what matching needs (home town, how you drive, vehicle, what you'll carry, phone).
 * ID photos, payout handles and extra vehicles come after, on the driver dashboard, before the first accepted tote.
 */

const PATTERNS = [
  { id: "regular_routes", icon: "🔁", label: "I drive the same routes", sub: "Commute, weekly town run" },
  { id: "flexible_frequent", icon: "🧭", label: "I'm out driving a lot", sub: "Different places most weeks" },
  { id: "random_long_distance", icon: "🛣️", label: "Long trips now and then", sub: "Across the state or out of state" },
  { id: "interested_future", icon: "👀", label: "Just checking it out", sub: "I'll see what comes up" },
];

const SCOPES = [
  { id: "local", icon: "🏘️", label: "Around my town", sub: "Under 30 miles" },
  { id: "regional", icon: "🏔️", label: "Across the region", sub: "Town to town, 30 to 200 miles" },
  { id: "interstate", icon: "🗺️", label: "Out of state too", sub: "Long hauls" },
];

const VEHICLES = [
  { id: "sedan", icon: "🚗", label: "Car" },
  { id: "suv", icon: "🚙", label: "SUV" },
  { id: "pickup", icon: "🛻", label: "Pickup" },
  { id: "van", icon: "🚐", label: "Van" },
  { id: "truck_trailer", icon: "🚚", label: "Truck + trailer" },
  { id: "other", icon: "🚘", label: "Other" },
];

const BEDS = [
  { id: "short", label: "Short bed" },
  { id: "standard", label: "Standard bed" },
  { id: "long", label: "Long bed" },
];

const CARRY = [
  { id: "Groceries", icon: "🛒" },
  { id: "Personal Items", icon: "📦" },
  { id: "Medicine", icon: "💊" },
  { id: "Documents", icon: "📄" },
  { id: "Hardware/Tools", icon: "🔧" },
  { id: "Pet Supplies", icon: "🐾" },
  { id: "Small Furniture", icon: "🛋️" },
  { id: "Other", icon: "✨" },
];

const ROUTE_TOWNS = ["Las Vegas", "Reno", "Carson City", "Elko", "Fallon", "Pahrump", "Winnemucca", "Ely", "Tonopah"];

type Draft = {
  firstName: string;
  email: string;
  password: string;
  homeTown: string;
  pattern: string;
  scope: string;
  routes: string[];
  routeText: string;
  vehicleType: string;
  make: string;
  model: string;
  year: string;
  bed: string;
  carry: string[];
  shop: boolean;
  phone: string;
  agree: boolean;
};

const EMPTY: Draft = {
  firstName: "", email: "", password: "", homeTown: "", pattern: "", scope: "", routes: [], routeText: "",
  vehicleType: "", make: "", model: "", year: "", bed: "", carry: [], shop: false, phone: "", agree: false,
};

type StepId = "account" | "home" | "pattern" | "scope" | "routes" | "vehicle" | "vehicleDetails" | "carry" | "finish";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const DRAFT_KEY = "t4h-driver-draft";

export default function DriverFlow() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [, setLocation] = useLocation();
  const [d, setD] = useState<Draft>(() => {
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      return saved ? { ...EMPTY, ...JSON.parse(saved), password: "" } : EMPTY;
    } catch {
      return EMPTY;
    }
  });
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const { data: existing } = useQuery({ queryKey: [`/api/driver/profile/${user?.id}`], enabled: !!user?.id && !done, retry: false });
  useEffect(() => {
    if (existing && !done) setLocation("/driver/dashboard");
  }, [existing, done, setLocation]);

  useEffect(() => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, password: "" })); } catch { /* private mode */ }
  }, [d]);

  // The account screen is only for people who aren't signed in when they start.
  const [needsAccount, setNeedsAccount] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isLoading && needsAccount === null) setNeedsAccount(!isAuthenticated);
  }, [isLoading, isAuthenticated, needsAccount]);

  const steps: StepId[] = useMemo(() => {
    const s: StepId[] = [];
    if (needsAccount) s.push("account");
    s.push("home", "pattern", "scope");
    if (d.pattern === "regular_routes" || d.pattern === "flexible_frequent") s.push("routes");
    s.push("vehicle", "vehicleDetails", "carry", "finish");
    return s;
  }, [needsAccount, d.pattern]);
  const step = steps[Math.min(i, steps.length - 1)];
  const announcer = useStepAnnouncer(`Step ${i + 1} of ${steps.length}`);

  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }));
  const next = () => { setError(""); setI((x) => Math.min(x + 1, steps.length - 1)); };
  const back = () => { setError(""); setI((x) => Math.max(x - 1, 0)); };
  const pickAndGo = (patch: Partial<Draft>) => { set(patch); setTimeout(next, 220); };

  async function createAccount() {
    setBusy(true);
    setError("");
    try {
      await apiRequest("POST", "/api/auth/signup", { email: d.email.trim(), password: d.password, firstName: d.firstName.trim() });
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/session"] });
      next();
    } catch (e: any) {
      setError(/already/i.test(e.message) ? "That email already has an account. Log in and come back here." : e.message);
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError("");
    const town = d.homeTown.trim();
    const vehicleLabel = [d.year, d.make.trim(), d.model.trim()].filter(Boolean).join(" ");
    try {
      await apiRequest("POST", "/api/terms/accept", { userType: "driver", context: "registration", termsVersion: "v1.0" }).catch(() => undefined);
      await apiRequest("POST", "/api/driver/onboarding", {
        profile: {
          vehicleInfo: vehicleLabel || VEHICLES.find((v) => v.id === d.vehicleType)?.label || "Vehicle",
          phoneNumber: d.phone.trim(),
          insuranceAcknowledged: true,
          notificationRadius: d.scope === "local" ? 25 : d.scope === "interstate" ? 100 : 50,
          homeCity: town,
          routePatternType: d.pattern,
          geographicScope: d.scope,
          regularRoutes: d.routes.length ? d.routes : null,
          deliveryPreferences: d.carry,
          willingToShop: d.shop,
        },
        vehicles: [{
          make: d.make.trim(),
          model: d.model.trim(),
          year: parseInt(d.year, 10),
          vehicleType: d.vehicleType,
          hasPickupBed: d.vehicleType === "pickup" || d.vehicleType === "truck_trailer",
          bedSize: d.vehicleType === "pickup" ? d.bed || "standard" : null,
          hasTrailer: d.vehicleType === "truck_trailer",
          trailerType: d.vehicleType === "truck_trailer" ? "utility" : null,
          hasTowHitch: d.vehicleType === "truck_trailer",
          isPrimary: true,
        }],
      });
      setDone(true);
      sessionStorage.removeItem(DRAFT_KEY);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/session"] });
      queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
    } catch (e: any) {
      setError(e.message || "Couldn't finish signup. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const close = () => setLocation("/");

  if (done) {
    return (
      <FlowShell step={0} total={1} onClose={() => setLocation("/driver/dashboard")} stepKey="done"
        footer={<PrimaryButton onClick={() => setLocation("/driver/dashboard")} testId="button-go-dashboard">Do my ID check now</PrimaryButton>}>
        <div className="text-center pt-4">
          <div className="mx-auto mb-3 h-16 w-16 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-slate-900">
            <Sparkles className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="text-[1.7rem] font-extrabold">You're a {BRAND.short} driver{d.firstName || user?.firstName ? `, ${d.firstName || user?.firstName}` : ""}!</h1>
          <p className="text-white/70 mt-2">You can already see requests along your way.</p>
        </div>
        <div className="flow-card p-4 mt-6 flex gap-3">
          <ShieldCheck className="h-6 w-6 text-amber-300 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">One last thing before your first {BRAND.item}</p>
            <p className="text-sm text-white/70">Snap your license and a quick selfie. It takes about 2 minutes and keeps everyone safe.</p>
          </div>
        </div>
      </FlowShell>
    );
  }

  let body: React.ReactNode = null;
  let footer: React.ReactNode = null;
  const homeShort = d.homeTown.replace(/,\s*NV$/i, "").trim();

  switch (step) {
    case "account": {
      const ok = d.firstName.trim().length > 0 && EMAIL_RE.test(d.email.trim()) && PASSWORD_RE.test(d.password);
      body = (
        <>
          <Question eyebrow={`Drive with ${BRAND.short}`} title="Get paid for trips you're already taking" hint="About 3 minutes. Let's start with you." />
          <div className="space-y-3">
            <FlowInput label="First name" autoComplete="given-name" value={d.firstName} onChange={(e) => set({ firstName: e.target.value })} data-testid="input-first-name" />
            <FlowInput label="Email" type="email" inputMode="email" autoComplete="email" value={d.email} onChange={(e) => set({ email: e.target.value })} data-testid="input-email" />
            <FlowInput label="Password (8+ with a number)" type="password" autoComplete="new-password" value={d.password} onChange={(e) => set({ password: e.target.value })} data-testid="input-password" />
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
          <p className="mt-4 text-sm text-white/60">Have an account? <a href="/login?next=/driver/register" className="underline font-semibold text-white">Log in</a></p>
        </>
      );
      footer = <PrimaryButton onClick={createAccount} busy={busy} disabled={!ok} testId="flow-next">Continue</PrimaryButton>;
      break;
    }
    case "home":
      body = (
        <>
          <Question eyebrow={!needsAccount ? `Drive with ${BRAND.short}` : undefined} title="Where's home base?" hint="Only used to match you. Customers just see your town." />
          <TownPicker label="Home town" value={d.homeTown} onChange={(v) => set({ homeTown: v })} testId="input-home-town" />
        </>
      );
      footer = <PrimaryButton onClick={next} disabled={d.homeTown.trim().length < 2} testId="flow-next">Continue</PrimaryButton>;
      break;
    case "pattern":
      body = (
        <>
          <Question title="How do you usually drive?" />
          <ChipGrid cols={1} label="How you drive">
            {PATTERNS.map((o) => (
              <Chip key={o.id} icon={o.icon} label={o.label} sub={o.sub} selected={d.pattern === o.id} onClick={() => pickAndGo({ pattern: o.id })} testId={`pattern-${o.id}`} />
            ))}
          </ChipGrid>
        </>
      );
      break;
    case "scope":
      body = (
        <>
          <Question title="How far will you take things?" />
          <ChipGrid cols={1} label="How far">
            {SCOPES.map((o) => (
              <Chip key={o.id} icon={o.icon} label={o.label} sub={o.sub} selected={d.scope === o.id} onClick={() => pickAndGo({ scope: o.id })} testId={`scope-${o.id}`} />
            ))}
          </ChipGrid>
        </>
      );
      break;
    case "routes": {
      const from = homeShort || "Home";
      const quick = ROUTE_TOWNS.filter((t) => t.toLowerCase() !== homeShort.toLowerCase()).slice(0, 8).map((t) => `${from} to ${t}`);
      const toggle = (r: string) => set({ routes: d.routes.includes(r) ? d.routes.filter((x) => x !== r) : [...d.routes, r] });
      const custom = d.routes.filter((r) => !quick.includes(r));
      const addTyped = () => {
        const t = d.routeText.trim();
        if (!t) return;
        const r = /\bto\b|→/i.test(t) ? t : `${from} to ${t}`;
        if (!d.routes.includes(r)) set({ routes: [...d.routes, r], routeText: "" });
        else set({ routeText: "" });
      };
      body = (
        <>
          <Question title="Where do you often drive?" hint="Tap your usual trips. We'll send requests along them." />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Usual trips">
            {quick.map((r) => (
              <Pill key={r} selected={d.routes.includes(r)} onClick={() => toggle(r)} testId={`route-${r.split(" to ")[1].toLowerCase().replace(/\s+/g, "-")}`}>
                → {r.split(" to ")[1]}
              </Pill>
            ))}
            {custom.map((r) => (
              <Pill key={r} selected onClick={() => toggle(r)}>{r}</Pill>
            ))}
          </div>
          <div className="mt-4 flex gap-2 items-end">
            <div className="flex-1">
              <FlowInput label="Somewhere else?" placeholder="e.g. Lovelock" value={d.routeText} onChange={(e) => set({ routeText: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } }} data-testid="input-route" />
            </div>
            <button type="button" className="flow-pill h-[50px] px-4" onClick={addTyped} disabled={!d.routeText.trim()}>Add</button>
          </div>
        </>
      );
      footer = (
        <>
          <PrimaryButton onClick={next} disabled={d.routes.length === 0} testId="flow-next">Continue</PrimaryButton>
          {d.routes.length === 0 && <GhostButton onClick={next} testId="flow-skip">Skip for now</GhostButton>}
        </>
      );
      break;
    }
    case "vehicle":
      body = (
        <>
          <Question title="What do you drive?" hint="So you only get things that fit." />
          <ChipGrid label="Vehicle type">
            {VEHICLES.map((o) => (
              <Chip key={o.id} icon={o.icon} label={o.label} selected={d.vehicleType === o.id} onClick={() => pickAndGo({ vehicleType: o.id })} testId={`vehicle-${o.id}`} />
            ))}
          </ChipGrid>
        </>
      );
      break;
    case "vehicleDetails": {
      const yearNum = parseInt(d.year, 10);
      const thisYear = new Date().getFullYear();
      const ok = d.make.trim() && d.model.trim() && yearNum >= 1950 && yearNum <= thisYear + 1;
      body = (
        <>
          <Question title="Which one?" hint="Customers see this when you accept, so they know who to look for." />
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <FlowInput label="Make" placeholder="Ford" value={d.make} onChange={(e) => set({ make: e.target.value })} data-testid="input-make" />
              <FlowInput label="Model" placeholder="F-150" value={d.model} onChange={(e) => set({ model: e.target.value })} data-testid="input-model" />
            </div>
            <FlowInput label="Year" placeholder={String(thisYear - 6)} inputMode="numeric" maxLength={4} value={d.year} onChange={(e) => set({ year: e.target.value.replace(/\D/g, "") })} data-testid="input-year" />
            {d.vehicleType === "pickup" && (
              <div>
                <p className="text-xs font-semibold text-white/70 mb-1.5">Bed size</p>
                <div className="flex gap-2 flex-wrap">
                  {BEDS.map((b) => (
                    <Pill key={b.id} selected={(d.bed || "standard") === b.id} onClick={() => set({ bed: b.id })}>{b.label}</Pill>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      );
      footer = <PrimaryButton onClick={next} disabled={!ok} testId="flow-next">Continue</PrimaryButton>;
      break;
    }
    case "carry": {
      const toggle = (id: string) => set({ carry: d.carry.includes(id) ? d.carry.filter((x) => x !== id) : [...d.carry, id] });
      const all = d.carry.length === CARRY.length;
      body = (
        <>
          <Question title="What will you carry?" hint="Tap all that you're OK with." />
          <ChipGrid label="What you'll carry">
            {CARRY.map((o) => (
              <Chip key={o.id} compact multi icon={o.icon} label={o.id.replace("/", " & ")} selected={d.carry.includes(o.id)} onClick={() => toggle(o.id)} testId={`carry-${o.id.split(/\W/)[0].toLowerCase()}`} />
            ))}
          </ChipGrid>
          <div className="flex gap-2 flex-wrap mt-3">
            <Pill selected={all} onClick={() => set({ carry: all ? [] : CARRY.map((c) => c.id) })} testId="carry-all">Anything</Pill>
            <Pill selected={d.shop} onClick={() => set({ shop: !d.shop })} testId="carry-shop">🛍️ I can shop for people</Pill>
          </div>
        </>
      );
      footer = <PrimaryButton onClick={next} disabled={d.carry.length === 0} testId="flow-next">Continue</PrimaryButton>;
      break;
    }
    case "finish": {
      const ok = d.phone.replace(/\D/g, "").length >= 10 && d.agree;
      body = (
        <>
          <Question title="Last step: your phone" hint="Customers can reach you only after you accept their request." />
          <FlowInput label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="(775) 555-0123" value={d.phone} onChange={(e) => set({ phone: e.target.value })} data-testid="input-phone" />
          <label className="flow-card mt-4 p-3.5 flex gap-3 items-start cursor-pointer">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-orange-500 shrink-0" checked={d.agree} onChange={(e) => set({ agree: e.target.checked })} data-testid="checkbox-agree" />
            <span className="text-sm text-white/80">
              I have a valid license and car insurance, and I agree to the <a href="/policies" target="_blank" rel="noreferrer" className="underline font-semibold text-white">terms</a>.
            </span>
          </label>
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        </>
      );
      footer = <PrimaryButton onClick={finish} busy={busy} disabled={!ok} testId="button-finish-driver">Start driving</PrimaryButton>;
      break;
    }
  }

  if (needsAccount === null) {
    return <FlowShell step={0} total={steps.length} onClose={close} stepKey="loading"><p role="status" className="text-white/70">Loading…</p></FlowShell>;
  }

  return (
    <FlowShell step={i} total={steps.length} onBack={i > 0 && step !== "home" ? back : undefined} onClose={close} footer={footer} stepKey={step}>
      {announcer}
      {body}
    </FlowShell>
  );
}
