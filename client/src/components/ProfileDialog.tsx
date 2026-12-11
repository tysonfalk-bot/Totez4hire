import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Car, Truck, ShieldCheck, Star, MapPin, CalendarClock, Package } from "lucide-react";

const vehicleWord: Record<string, string> = {
  sedan: "Car",
  suv: "SUV",
  pickup: "Pickup truck",
  van: "Van",
  truck_trailer: "Truck with trailer",
  semi: "Semi",
  other: "Vehicle",
};

export function Stars({ value, size = 14 }: { value: number | null | undefined; size?: number }) {
  if (value == null) return <span className="text-muted-foreground text-sm">No reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      <Star style={{ width: size, height: size }} className="fill-amber-400 text-amber-400" aria-hidden="true" />
      <span className="font-medium">{Number(value).toFixed(1)}</span>
    </span>
  );
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { month: "short", year: "numeric" });
const fmtWhen = (d: string) =>
  new Date(d).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });

/** A driver's or customer's public profile: photo, reviews, vehicle and routes. */
export function ProfileDialog({
  kind,
  id,
  open,
  onOpenChange,
}: {
  kind: "driver" | "customer";
  id: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: p, isLoading } = useQuery<any>({
    queryKey: [`/api/profiles/${kind}/${id}`],
    enabled: open && Boolean(id),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto w-[calc(100%-1.5rem)] sm:max-w-lg">
        {isLoading || !p ? (
          <>
            <DialogHeader>
              <DialogTitle>Profile</DialogTitle>
              <DialogDescription>Loading…</DialogDescription>
            </DialogHeader>
          </>
        ) : (
          <>
            <DialogHeader>
              <div className="flex items-center gap-4">
                <img src={p.photo} alt={`Photo of ${p.name}`} className="h-20 w-20 rounded-full border object-cover" />
                <div className="text-left space-y-1">
                  <DialogTitle className="text-xl">{p.name}</DialogTitle>
                  <DialogDescription asChild>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Stars value={p.rating} />
                        <span className="text-muted-foreground">({p.reviewCount} review{p.reviewCount === 1 ? "" : "s"})</span>
                        {kind === "driver" && p.online && <Badge>Online</Badge>}
                      </div>
                      <div className="text-muted-foreground text-sm">
                        {kind === "driver" ? "Driver" : "Customer"} since {fmtDate(p.memberSince)}
                      </div>
                    </div>
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="flex flex-wrap gap-2 text-sm">
              {p.verified && (
                <Badge variant="outline" className="gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {kind === "driver" ? "License verified" : "Email verified"}
                </Badge>
              )}
              {p.homeArea && (
                <Badge variant="outline" className="gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {p.homeArea}
                </Badge>
              )}
              <Badge variant="outline" className="gap-1">
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                {kind === "driver" ? `${p.totesCompleted} totes delivered` : `${p.totesRequested} totes requested`}
              </Badge>
            </div>

            {kind === "driver" && p.vehicles?.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-semibold">Vehicle</h3>
                {p.vehicles.map((v: any, i: number) => {
                  const Icon = v.type === "pickup" || v.type === "truck_trailer" || v.type === "semi" ? Truck : Car;
                  return (
                    <div key={i} className="flex items-center gap-3 rounded-md border p-3">
                      <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                      <div>
                        <p className="font-medium">{v.label}</p>
                        <p className="text-sm text-muted-foreground">
                          {[vehicleWord[v.type] ?? v.type, v.color, ...(v.extras || [])].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {kind === "driver" && p.routes?.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-semibold">Routes they drive</h3>
                <ul className="space-y-1 text-sm">
                  {p.routes.map((r: any, i: number) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.from} to {r.to}</span>
                      <span className="text-muted-foreground inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        {r.regular ? "Regularly, next " : ""}
                        {fmtWhen(r.departureAt)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Exact addresses are shared only after a tote is accepted.
                </p>
              </section>
            )}

            <section className="space-y-2">
              <h3 className="font-semibold">Reviews</h3>
              {p.reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">No reviews yet.</p>
              ) : (
                <ul className="space-y-3">
                  {p.reviews.map((r: any, i: number) => (
                    <li key={i} className="rounded-md border p-3 space-y-1">
                      <div className="flex items-center gap-2">
                        <img src={r.reviewerPhoto} alt="" className="h-7 w-7 rounded-full border" />
                        <span className="font-medium text-sm">{r.reviewer}</span>
                        <Stars value={r.stars} size={12} />
                        <span className="text-xs text-muted-foreground ml-auto">{fmtDate(r.date)}</span>
                      </div>
                      {r.comment && <p className="text-sm">{r.comment}</p>}
                      {r.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {r.tags.map((t: string) => (
                            <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
