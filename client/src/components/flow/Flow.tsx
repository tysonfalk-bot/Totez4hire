import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, X, Loader2 } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { BRAND } from "@/lib/brand";

/**
 * Tap-through flow kit: one question per screen, big tap targets, no scrolling.
 * Built as plain components so the same screens can move into a mobile app later.
 */

export function FlowShell({
  step,
  total,
  onBack,
  onClose,
  footer,
  children,
  stepKey,
}: {
  step: number;
  total: number;
  onBack?: () => void;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  /** Changes on every screen so the slide-in animation replays. */
  stepKey: string | number;
}) {
  const pct = Math.round(((step + 1) / total) * 100);
  return (
    <div className="flow-screen fixed inset-0 z-40 flex flex-col text-white h-[100dvh] overflow-hidden">
      <div className="flow-bg" aria-hidden="true" />
      <header className="relative flex items-center gap-3 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="flow-icon-btn" aria-label="Back" data-testid="flow-back">
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : (
          <span className="flow-icon-btn opacity-100" aria-hidden="true"><LogoMark size={28} /></span>
        )}
        <div className="flex-1">
          <div
            className="h-1.5 rounded-full bg-white/15 overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label={`Step ${step + 1} of ${total}`}
          >
            <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <button type="button" onClick={onClose} className="flow-icon-btn" aria-label={`Close and go back to ${BRAND.name}`} data-testid="flow-close">
          <X className="h-5 w-5" />
        </button>
      </header>
      <main id="main-content" tabIndex={-1} className="relative flex-1 min-h-0 overflow-y-auto px-5 pt-3 pb-4 outline-none">
        <div key={stepKey} className="mx-auto w-full max-w-md animate-in fade-in slide-in-from-right-6 duration-300">
          {children}
        </div>
      </main>
      {footer && (
        <footer className="relative px-5 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="mx-auto w-full max-w-md">{footer}</div>
        </footer>
      )}
    </div>
  );
}

export function Question({ eyebrow, title, hint }: { eyebrow?: string; title: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-5">
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300/90 mb-2">{eyebrow}</p>}
      <h1 className="text-[1.7rem] leading-tight font-extrabold tracking-tight">{title}</h1>
      {hint && <p className="mt-2 text-[0.95rem] text-white/70">{hint}</p>}
    </div>
  );
}

export function ChipGrid({ children, cols = 2, label }: { children: ReactNode; cols?: 1 | 2 | 3; label?: string }) {
  const c = cols === 1 ? "grid-cols-1" : cols === 3 ? "grid-cols-3" : "grid-cols-2";
  return (
    <div role="group" aria-label={label} className={`grid ${c} gap-2.5`}>
      {children}
    </div>
  );
}

export function Chip({
  icon,
  label,
  sub,
  selected,
  onClick,
  multi,
  compact,
  testId,
}: {
  icon?: ReactNode;
  label: string;
  sub?: string;
  selected?: boolean;
  onClick: () => void;
  multi?: boolean;
  compact?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!selected}
      data-testid={testId}
      className={`flow-chip ${selected ? "flow-chip-on" : ""} ${compact ? "py-2.5 px-3" : "py-3.5 px-3.5"} text-left`}
    >
      {icon && <span className={`${compact ? "text-lg" : "text-2xl"} leading-none shrink-0`} aria-hidden="true">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${compact ? "text-sm" : "text-[0.95rem]"} leading-snug`}>{label}</span>
        {sub && <span className="block text-xs text-white/60 leading-snug mt-0.5">{sub}</span>}
      </span>
      {multi && (
        <span className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${selected ? "bg-orange-500 border-orange-400" : "border-white/30"}`} aria-hidden="true">
          {selected && <Check className="h-3.5 w-3.5" />}
        </span>
      )}
    </button>
  );
}

/** Small pill chip for quick picks (towns, time, prices). */
export function Pill({ children, selected, onClick, testId }: { children: ReactNode; selected?: boolean; onClick: () => void; testId?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={!!selected} data-testid={testId} className={`flow-pill ${selected ? "flow-pill-on" : ""}`}>
      {children}
    </button>
  );
}

export function FlowInput({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useMemo(() => `fi-${Math.random().toString(36).slice(2, 9)}`, []);
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-white/70 mb-1.5">{label}</label>
      <input id={id} {...props} className={`flow-input ${props.className || ""}`} />
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  busy,
  type = "button",
  testId,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  type?: "button" | "submit";
  testId?: string;
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled || busy} className="flow-primary" data-testid={testId}>
      {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, testId }: { children: ReactNode; onClick: () => void; testId?: string }) {
  return (
    <button type="button" onClick={onClick} className="w-full py-3 text-sm font-semibold text-white/70 hover:text-white" data-testid={testId}>
      {children}
    </button>
  );
}

type Town = { name: string; lat: number; lng: number };
const POPULAR = ["Las Vegas, NV", "Reno, NV", "Carson City, NV", "Elko, NV", "Fallon, NV", "Pahrump, NV"];

export function useTowns() {
  return useQuery<Town[]>({ queryKey: ["/api/towns"], staleTime: Infinity });
}

/** Town field with tap-to-fill suggestions (Nevada towns first; any town can still be typed). */
export function TownPicker({
  label,
  value,
  onChange,
  autoFocus,
  exclude,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
  exclude?: string;
  testId?: string;
}) {
  const { data: towns = [] } = useTowns();
  const [focused, setFocused] = useState(false);
  const q = value.trim().toLowerCase();
  const picked = towns.some((t) => t.name.toLowerCase() === q);
  const suggestions = useMemo(() => {
    if (!q) return POPULAR.filter((t) => t !== exclude).slice(0, 5);
    if (picked) return [];
    return towns
      .map((t) => t.name)
      .filter((n) => n !== exclude && n.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)))
      .slice(0, 5);
  }, [q, towns, picked, exclude]);
  return (
    <div>
      <FlowInput
        label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        placeholder="Start typing a town"
        autoComplete="address-level2"
        autoFocus={autoFocus}
        data-testid={testId}
      />
      {(suggestions.length > 0 && (focused || !q)) && (
        <div className="flex flex-wrap gap-1.5 mt-2" aria-label="Suggested towns">
          {suggestions.map((s) => (
            <Pill key={s} onClick={() => onChange(s)} testId={`town-${s.split(",")[0].toLowerCase().replace(/\s+/g, "-")}`}>
              {s.replace(", NV", "")}
            </Pill>
          ))}
        </div>
      )}
    </div>
  );
}

/** Announces the new question to screen readers when the step changes. */
export function useStepAnnouncer(text: string) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.textContent = text;
  }, [text]);
  return <p ref={ref} className="sr-only" aria-live="polite" />;
}
