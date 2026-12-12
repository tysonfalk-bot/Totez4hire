import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Camera, MapPin, Package, Clock, PartyPopper } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ObjectUploader } from "@/components/ObjectUploader";
import { BRAND } from "@/lib/brand";
import {
  FlowShell, Question, ChipGrid, Chip, Pill, FlowInput, PrimaryButton, GhostButton, TownPicker, useStepAnnouncer,
} from "@/components/flow/Flow";

/**
 * Tap-through delivery request: one short question per screen.
 * Only what a driver needs to say yes is asked up front; photos, contacts and an account come after it's posted.
 */

const INTENTS = [
  { id: "pickup", icon: "🛍️", label: "Pick something up for me", sub: "From a store, person or business" },
  { id: "send", icon: "📦", label: "Send something I have", sub: "From me to someone else" },
] as const;

const WHAT = [
  { id: "Groceries", icon: "🛒" },
  { id: "Package or box", icon: "📦" },
  { id: "Documents", icon: "📄" },
  { id: "Medicine", icon: "💊" },
  { id: "Parts or tools", icon: "🔧" },
  { id: "Feed or farm supplies", icon: "🌾" },
  { id: "Furniture", icon: "🛋️" },
  { id: "Something else", icon: "✨" },
];

const SIZES = [
  { id: "small", icon: "👜", label: "Small", sub: "Fits in a bag" },
  { id: "medium", icon: "📦", label: "Medium", sub: "Fits on a seat" },
  { id: "large", icon: "🛻", label: "Large", sub: "Needs a back seat or truck bed" },
  { id: "bulky", icon: "🚚", label: "Bulky", sub: "Needs a truck or trailer" },
];

const PLACE_TYPES = [
  { id: "business", icon: "🏪", label: "Business" },
  { id: "residence", icon: "🏠", label: "Home" },
  { id: "other", icon: "📍", label: "Other" },
] as const;

const WHEN = [
  { id: "same-day", icon: "⚡", label: "Today", sub: "As soon as a driver can", range: "Today, as soon as possible" },
  { id: "urgent", icon: "📅", label: "In the next 2 or 3 days", sub: "Soon, but not rushed", range: "Within 2-3 days" },
  { id: "standard", icon: "🌄", label: "Whenever someone's heading that way", sub: "Usually the cheapest", range: "Flexible, whenever a driver is going that way" },
];

const SPECIAL = [
  { id: "fragile", icon: "🥚", label: "Fragile" },
  { id: "cold", icon: "🧊", label: "Keep it cold" },
  { id: "heavy", icon: "🏋️", label: "Heavy, needs help lifting" },
  { id: "id", icon: "🪪", label: "ID needed at pickup" },
  { id: "handoff", icon: "🤝", label: "Hand it to a person" },
  { id: "leave", icon: "🚪", label: "OK to leave at the door" },
];

type Place = { town: string; address: string; type: string };

type Draft = {
  intent: string;
  what: string;
  whatNote: string;
  size: string;
  pickup: Place;
  dropoff: Place;
  when: string;
  special: string[];
  note: string;
  name: string;
  email: string;
  phone: string;
  price: number | null;
};

const EMPTY: Draft = {
  intent: "",
  what: "",
  whatNote: "",
  size: "",
  pickup: { town: "", address: "", type: "" },
  dropoff: { town: "", address: "", type: "" },
  when: "",
  special: [],
  note: "",
  name: "",
  email: "",
  phone: "",
  price: null,
};

const DRAFT_KEY = "t4h-request-draft";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type StepId = "intent" | "what" | "size" | "pickup" | "dropoff" | "when" | "special" | "contact" | "review";

export default function RequestFlow() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const [, setLocation] = useLocation();
  const [d, setD] = useState<Draft>(() => {
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      return saved ? { ...EMPTY, ...JSON.parse(saved) } : EMPTY;
    } catch {
      return EMPTY;
    }
  });
  const [i, setI] = useState(0);
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState<any>(null);

  useEffect(() => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* private mode */ }
  }, [d]);

  const steps: StepId[] = useMemo(() => {
    const s: StepId[] = ["intent", "what", "size", "pickup", "dropoff", "when", "special"];
    if (!isAuthenticated) s.push("contact");
    s.push("review");
    return s;
  }, [isAuthenticated]);
  const step = steps[Math.min(i, steps.length - 1)];

  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }));
  const next = () => { setError(""); setI((x) => Math.min(x + 1, steps.length - 1)); };
  const back = () => { setError(""); setI((x) => Math.max(x - 1, 0)); };
  /** Single-choice taps move on by themselves after a short beat, so the choice is visible. */
  const pickAndGo = (patch: Partial<Draft>) => { set(patch); setTimeout(next, 220); };

  const pickupWord = d.intent === "send" ? "Where are we picking it up?" : "Where is it being picked up?";
  const announcer = useStepAnnouncer(`Step ${i + 1} of ${steps.length}`);

  const { data: estimate } = useQuery<{ low: number; high: number; suggested: number; miles: number | null }>({
    queryKey: [`/api/price-estimate?from=${encodeURIComponent(d.pickup.town)}&to=${encodeURIComponent(d.dropoff.town)}&size=${d.size || "medium"}`],
    enabled: step === "review",
  });
  useEffect(() => {
    if (estimate && d.price == null) set({ price: estimate.suggested });
  }, [estimate]); // eslint-disable-line react-hooks/exhaustive-deps

  async function post() {
    setError("");
    setPosting(true);
    const sp = new Set(d.special);
    const whenOpt = WHEN.find((w) => w.id === d.when);
    const description = [d.whatNote.trim(), d.what && d.what !== "Something else" ? `(${d.what})` : ""].filter(Boolean).join(" ") || d.what;
    const handling = [sp.has("heavy") ? "Heavy, needs help lifting" : "", d.note.trim()].filter(Boolean).join(". ");
    const body: Record<string, any> = {
      requesterName: isAuthenticated ? undefined : d.name.trim(),
      requesterEmail: isAuthenticated ? undefined : d.email.trim(),
      requesterPhone: isAuthenticated ? undefined : d.phone.trim() || undefined,
      itemDescription: description,
      itemSize: d.size,
      urgency: d.when,
      pickupCity: d.pickup.town.trim(),
      pickupAddress: d.pickup.address.trim() || d.pickup.town.trim(),
      pickupLocationType: d.pickup.type || undefined,
      dropoffCity: d.dropoff.town.trim(),
      dropoffAddress: d.dropoff.address.trim() || d.dropoff.town.trim(),
      dropoffExactAddress: d.dropoff.address.trim() || undefined,
      deliveryLocationType: d.dropoff.type || undefined,
      pickupTimeRange: whenOpt?.range,
      isFragile: sp.has("fragile"),
      isPerishable: sp.has("cold"),
      isTempSensitive: sp.has("cold"),
      requiresIdAtPickup: sp.has("id"),
      deliveryMethod: sp.has("handoff") ? "person_handoff" : sp.has("leave") ? "unattended_dropoff" : undefined,
      deliveryType: sp.has("leave") ? "drop-off" : "person-to-person",
      specialHandling: handling || undefined,
      paymentAmount: d.price ?? estimate?.suggested ?? undefined,
      dropoffPrivacyRadiusMiles: 3,
    };
    try {
      const res = await apiRequest("POST", "/api/delivery/request", body);
      const tote = await res.json();
      await queryClient.invalidateQueries({ queryKey: ["/api/delivery/requests/open"] });
      sessionStorage.removeItem(DRAFT_KEY);
      setPosted(tote);
    } catch (e: any) {
      setError(e.message || "Couldn't post your request. Please try again.");
    } finally {
      setPosting(false);
    }
  }

  if (posted) return <AfterPost tote={posted} email={d.email} name={d.name} onDone={(to) => setLocation(to)} signedIn={isAuthenticated} userName={user?.firstName || ""} />;

  const close = () => setLocation("/");
  let body: React.ReactNode = null;
  let footer: React.ReactNode = null;

  switch (step) {
    case "intent":
      body = (
        <>
          <Question eyebrow={`Welcome to ${BRAND.short}`} title="What do you need?" hint="Neighbors already driving your way carry it for you." />
          <ChipGrid cols={1} label="What do you need">
            {INTENTS.map((o) => (
              <Chip key={o.id} icon={o.icon} label={o.label} sub={o.sub} selected={d.intent === o.id} onClick={() => pickAndGo({ intent: o.id })} testId={`intent-${o.id}`} />
            ))}
          </ChipGrid>
          {!isAuthenticated && !isLoading && (
            <p className="mt-6 text-sm text-white/60">
              No account needed to post. <a href="/login?next=/request" className="underline font-semibold text-white">Log in</a> if you have one.
            </p>
          )}
        </>
      );
      break;
    case "what":
      body = (
        <>
          <Question title="What is it?" hint="Tap one, add a few words if it helps." />
          <ChipGrid label="What is it">
            {WHAT.map((o) => (
              <Chip key={o.id} compact icon={o.icon} label={o.id} selected={d.what === o.id} onClick={() => set({ what: o.id })} testId={`what-${o.id.split(" ")[0].toLowerCase()}`} />
            ))}
          </ChipGrid>
          <div className="mt-4">
            <FlowInput
              label={d.what === "Something else" ? "What is it?" : "A few words (optional)"}
              placeholder="e.g. 2 bags of dog food"
              value={d.whatNote}
              maxLength={120}
              onChange={(e) => set({ whatNote: e.target.value })}
              data-testid="input-what-note"
            />
          </div>
        </>
      );
      footer = <PrimaryButton onClick={next} disabled={!d.what || (d.what === "Something else" && !d.whatNote.trim())} testId="flow-next">Continue</PrimaryButton>;
      break;
    case "size":
      body = (
        <>
          <Question title="How big is it?" hint="So we only show it to drivers with room." />
          <ChipGrid cols={1} label="Size">
            {SIZES.map((o) => (
              <Chip key={o.id} icon={o.icon} label={o.label} sub={o.sub} selected={d.size === o.id} onClick={() => pickAndGo({ size: o.id, price: null })} testId={`size-${o.id}`} />
            ))}
          </ChipGrid>
        </>
      );
      break;
    case "pickup":
    case "dropoff": {
      const key = step;
      const place = d[key];
      const setPlace = (p: Partial<Place>) => set({ [key]: { ...place, ...p } } as any);
      body = (
        <>
          <Question title={key === "pickup" ? pickupWord : "Where is it going?"} />
          <div className="space-y-3">
            <TownPicker
              label="Town"
              value={place.town}
              onChange={(v) => setPlace({ town: v })}
              exclude={key === "dropoff" ? d.pickup.town : undefined}
              testId={`input-${key}-town`}
            />
            <FlowInput
              label="Street, business or landmark (optional)"
              placeholder={key === "pickup" ? "e.g. Walmart on Main St" : "e.g. 123 Ranch Rd"}
              value={place.address}
              maxLength={160}
              autoComplete="street-address"
              onChange={(e) => setPlace({ address: e.target.value })}
              data-testid={`input-${key}-address`}
            />
            <div>
              <p className="text-xs font-semibold text-white/70 mb-1.5">Is it a business or a home?</p>
              <ChipGrid cols={3} label="Place type">
                {PLACE_TYPES.map((o) => (
                  <Chip key={o.id} compact icon={o.icon} label={o.label} selected={place.type === o.id} onClick={() => setPlace({ type: o.id })} testId={`${key}-type-${o.id}`} />
                ))}
              </ChipGrid>
            </div>
            {key === "dropoff" && <p className="text-xs text-white/50">Drivers only see the town until they accept.</p>}
          </div>
        </>
      );
      footer = <PrimaryButton onClick={next} disabled={place.town.trim().length < 2 || !place.type} testId="flow-next">Continue</PrimaryButton>;
      break;
    }
    case "when":
      body = (
        <>
          <Question title="When do you need it?" />
          <ChipGrid cols={1} label="When">
            {WHEN.map((o) => (
              <Chip key={o.id} icon={o.icon} label={o.label} sub={o.sub} selected={d.when === o.id} onClick={() => pickAndGo({ when: o.id })} testId={`when-${o.id}`} />
            ))}
          </ChipGrid>
        </>
      );
      break;
    case "special": {
      const toggle = (id: string) => {
        let s = d.special.includes(id) ? d.special.filter((x) => x !== id) : [...d.special, id];
        if (id === "handoff" && s.includes("handoff")) s = s.filter((x) => x !== "leave");
        if (id === "leave" && s.includes("leave")) s = s.filter((x) => x !== "handoff");
        set({ special: s });
      };
      body = (
        <>
          <Question title="Anything special?" hint="Tap any that apply, or skip." />
          <ChipGrid label="Special handling">
            {SPECIAL.map((o) => (
              <Chip key={o.id} compact multi icon={o.icon} label={o.label} selected={d.special.includes(o.id)} onClick={() => toggle(o.id)} testId={`special-${o.id}`} />
            ))}
          </ChipGrid>
          <div className="mt-4">
            <FlowInput label="Note for the driver (optional)" placeholder="e.g. gate code 1234, ask for Sam" value={d.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} data-testid="input-note" />
          </div>
        </>
      );
      footer = <PrimaryButton onClick={next} testId="flow-next">{d.special.length || d.note.trim() ? "Continue" : "Nothing special, continue"}</PrimaryButton>;
      break;
    }
    case "contact": {
      const ok = d.name.trim().length > 1 && EMAIL_RE.test(d.email.trim());
      body = (
        <>
          <Question title="How do we reach you?" hint="So your driver can send updates. We never show your email." />
          <div className="space-y-3">
            <FlowInput label="Your name" autoComplete="name" value={d.name} onChange={(e) => set({ name: e.target.value })} data-testid="input-requester-name" />
            <FlowInput label="Email" type="email" inputMode="email" autoComplete="email" value={d.email} onChange={(e) => set({ email: e.target.value })} data-testid="input-requester-email" />
            <FlowInput label="Phone (optional)" type="tel" inputMode="tel" autoComplete="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value })} data-testid="input-requester-phone" />
          </div>
        </>
      );
      footer = <PrimaryButton onClick={next} disabled={!ok} testId="flow-next">Continue</PrimaryButton>;
      break;
    }
    case "review": {
      const whenOpt = WHEN.find((w) => w.id === d.when);
      const prices = estimate ? Array.from(new Set([estimate.low, estimate.suggested, estimate.high])) : [];
      body = (
        <>
          <Question title="Offer a price and post it" hint={estimate?.miles ? `About ${estimate.miles} miles. Drivers see this up front.` : "Drivers see this up front."} />
          <div className="flow-card p-4 space-y-2.5 text-sm mb-5">
            <Row icon={<Package className="h-4 w-4" />} text={`${d.whatNote.trim() || d.what} · ${SIZES.find((s) => s.id === d.size)?.label ?? ""}`} />
            <Row icon={<MapPin className="h-4 w-4" />} text={`${d.pickup.town.replace(", NV", "")} → ${d.dropoff.town.replace(", NV", "")}`} />
            <Row icon={<Clock className="h-4 w-4" />} text={whenOpt?.label ?? ""} />
          </div>
          <p className="text-xs font-semibold text-white/70 mb-2">Your offer</p>
          <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Price">
            {prices.map((p) => (
              <Pill key={p} selected={d.price === p} onClick={() => set({ price: p })} testId={`price-${p}`}>
                ${p}{p === estimate?.suggested ? " · suggested" : ""}
              </Pill>
            ))}
            {!estimate && <span className="text-sm text-white/60">Working out a fair price…</span>}
          </div>
          {d.price != null && (
            <div className="flex items-center gap-3 mt-4">
              <button type="button" className="flow-icon-btn text-xl" aria-label="Lower offer by $5" onClick={() => set({ price: Math.max(5, (d.price ?? 0) - 5) })}>−</button>
              <span className="text-4xl font-extrabold tabular-nums" aria-live="polite" data-testid="text-price">${d.price}</span>
              <button type="button" className="flow-icon-btn text-xl" aria-label="Raise offer by $5" onClick={() => set({ price: (d.price ?? 0) + 5 })}>+</button>
            </div>
          )}
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
        </>
      );
      footer = <PrimaryButton onClick={post} busy={posting} disabled={d.price == null} testId="button-post-request">Post my request</PrimaryButton>;
      break;
    }
  }

  return (
    <FlowShell step={i} total={steps.length} onBack={i > 0 ? back : undefined} onClose={close} footer={footer} stepKey={step}>
      {announcer}
      {body}
    </FlowShell>
  );
}

function Row({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-amber-300" aria-hidden="true">{icon}</span>
      <span className="font-medium">{text}</span>
    </div>
  );
}

/** After posting: celebrate, then offer the optional extras (account, photo) instead of asking them up front. */
function AfterPost({ tote, email, name, signedIn, userName, onDone }: { tote: any; email: string; name: string; signedIn: boolean; userName: string; onDone: (to: string) => void }) {
  const [hasAccount, setHasAccount] = useState(signedIn);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);

  async function createAccount() {
    setSaving(true);
    setMsg("");
    try {
      const [firstName, ...rest] = name.trim().split(/\s+/);
      await apiRequest("POST", "/api/auth/signup", { email: email.trim(), password, firstName, lastName: rest.join(" ") || undefined });
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/session"] });
      setHasAccount(true);
    } catch (e: any) {
      setMsg(/already/i.test(e.message) ? "That email already has an account. Log in to see this request." : e.message);
    } finally {
      setSaving(false);
    }
  }

  async function addPhotos(urls: string[]) {
    const all = [...photos, ...urls].slice(0, 5);
    setPhotos(all);
    try {
      await apiRequest("PATCH", `/api/delivery/request/${tote.id}`, { requesterPhotoUrls: all });
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  return (
    <FlowShell step={0} total={1} onClose={() => onDone(hasAccount ? "/my-totes" : "/")} stepKey="done"
      footer={<PrimaryButton onClick={() => onDone(hasAccount ? "/my-totes" : "/requests")} testId="button-done">{hasAccount ? "See my request" : "Done"}</PrimaryButton>}>
      <div className="text-center pt-2 pb-5">
        <div className="mx-auto mb-3 h-16 w-16 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-slate-900">
          <PartyPopper className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="text-[1.7rem] font-extrabold">You're live{userName ? `, ${userName}` : ""}!</h1>
        <p className="text-white/70 mt-1">Drivers heading your way can see it now. Want a faster yes? Add a little more.</p>
      </div>
      <div className="space-y-3">
        {!hasAccount ? (
          <div className="flow-card p-4">
            <p className="font-semibold">Track it and chat with your driver</p>
            <p className="text-xs text-white/60 mb-3">Pick a password for {email}. That's it.</p>
            <div className="flex gap-2">
              <input type="password" autoComplete="new-password" placeholder="8+ letters and numbers" className="flow-input flex-1" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" data-testid="input-after-password" />
              <button type="button" className="flow-pill flow-pill-on px-4" disabled={saving || password.length < 8} onClick={createAccount} data-testid="button-after-signup">{saving ? "…" : "Save"}</button>
            </div>
          </div>
        ) : (
          <div className="flow-card p-4 flex items-center gap-3">
            <Camera className="h-6 w-6 text-amber-300 shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold">Add a photo</p>
              <p className="text-xs text-white/60">{photos.length ? `${photos.length} added. Drivers see it before they accept.` : "Helps drivers know it fits."}</p>
            </div>
            {photos.length < 5 && (
              <ObjectUploader maxNumberOfFiles={5 - photos.length} onUploaded={addPhotos} onError={setMsg} buttonVariant="secondary">
                {photos.length ? "More" : "Add"}
              </ObjectUploader>
            )}
          </div>
        )}
        {msg && <p role="alert" className="text-sm text-red-300">{msg} {/log in/i.test(msg) && <a className="underline" href="/login?next=/my-totes">Log in</a>}</p>}
      </div>
    </FlowShell>
  );
}
