import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Navbar } from "@/components/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChatDialog } from "@/components/ChatDialog";
import { DisputeDialog } from "@/components/DisputeDialog";
import { ToteMatches } from "@/components/ToteMatches";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { MapPin, MessageSquare, Package, AlertTriangle, CheckCircle2, XCircle, Plus, Loader2 } from "lucide-react";
import type { Tote } from "@shared/schema";

type MyTote = Tote & { driverUserId: string | null; driverName: string | null };

const STATUS_TEXT: Record<string, { label: string; help: string }> = {
  open: { label: "Waiting for a driver", help: "Drivers on your route can see this request." },
  posted: { label: "Waiting for a driver", help: "Drivers on your route can see this request." },
  accepted: { label: "Driver assigned", help: "A driver has accepted. Message them to plan pickup." },
  picked_up: { label: "Picked up", help: "Your item is on its way." },
  in_transit: { label: "On the way", help: "Your item is on its way." },
  delivered: { label: "Delivered", help: "The driver marked this delivered. Please confirm you got it." },
  confirmed: { label: "Completed", help: "You confirmed this delivery. Thanks!" },
  cancelled: { label: "Cancelled", help: "This request was cancelled." },
};

export default function MyTotes() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [chatTote, setChatTote] = useState<MyTote | null>(null);
  const [disputeTote, setDisputeTote] = useState<MyTote | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: totes = [], isLoading } = useQuery<MyTote[]>({
    queryKey: ["/api/my/totes"],
    enabled: isAuthenticated,
    refetchInterval: 30000,
  });

  if (!authLoading && !isAuthenticated) {
    setLocation("/login?next=/my-totes");
    return null;
  }

  async function changeStatus(tote: MyTote, status: "cancelled" | "confirmed", done: string) {
    setBusyId(tote.id);
    try {
      await apiRequest("PATCH", `/api/delivery/request/${tote.id}`, { status });
      await queryClient.invalidateQueries({ queryKey: ["/api/my/totes"] });
      toast({ title: done });
    } catch (e: any) {
      toast({ title: "Couldn't update this tote", description: e.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold">My Totes</h1>
            <p className="text-muted-foreground">
              {user?.firstName ? `${user.firstName}, here` : "Here"} are the deliveries you've requested.
            </p>
          </div>
          <Button asChild>
            <Link href="/request" data-testid="link-new-request">
              <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
              New request
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading your totes…
          </p>
        ) : totes.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center space-y-3">
              <Package className="h-10 w-10 mx-auto text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">You haven't requested any deliveries yet.</p>
              <Button asChild>
                <Link href="/request">Request a delivery</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ul className="space-y-4" aria-label="Your delivery requests">
            {totes.map((tote) => {
              const st = STATUS_TEXT[tote.status || "open"] || { label: tote.status || "Unknown", help: "" };
              const busy = busyId === tote.id;
              return (
                <li key={tote.id}>
                  <Card data-testid={`card-my-tote-${tote.id}`}>
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <CardTitle className="text-lg">
                          <h2>{tote.itemDescription}</h2>
                        </CardTitle>
                        <Badge variant={tote.status === "cancelled" ? "outline" : "secondary"} data-testid={`status-${tote.id}`}>
                          {st.label}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{st.help}</p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                        <div className="flex gap-2">
                          <MapPin className="h-4 w-4 mt-0.5 text-primary flex-shrink-0" aria-hidden="true" />
                          <div>
                            <dt className="text-muted-foreground">Pickup</dt>
                            <dd className="font-medium">{tote.pickupAddress}, {tote.pickupCity}</dd>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <MapPin className="h-4 w-4 mt-0.5 text-chart-2 flex-shrink-0" aria-hidden="true" />
                          <div>
                            <dt className="text-muted-foreground">Drop-off</dt>
                            <dd className="font-medium">{tote.dropoffAddress}, {tote.dropoffCity}</dd>
                          </div>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Offered</dt>
                          <dd className="font-medium">{tote.paymentAmount ? `$${Number(tote.paymentAmount).toFixed(2)}` : "Suggested price"}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Driver</dt>
                          <dd className="font-medium">{tote.driverName || "Not yet assigned"}</dd>
                        </div>
                      </dl>
                      {["open", "posted", "accepted", "picked_up", "in_transit"].includes(tote.status || "open") && (
                        <ToteMatches
                          toteId={tote.id}
                          assignedDriverId={tote.status === "open" || tote.status === "posted" ? null : tote.driverId}
                        />
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {tote.driverUserId && tote.status !== "cancelled" && (
                          <Button size="sm" variant="outline" onClick={() => setChatTote(tote)} data-testid={`button-message-driver-${tote.id}`}>
                            <MessageSquare className="h-4 w-4 mr-2" aria-hidden="true" />
                            Message {tote.driverName || "driver"}
                          </Button>
                        )}
                        {tote.status === "delivered" && (
                          <Button size="sm" disabled={busy} onClick={() => changeStatus(tote, "confirmed", "Thanks for confirming!")} data-testid={`button-confirm-${tote.id}`}>
                            <CheckCircle2 className="h-4 w-4 mr-2" aria-hidden="true" />
                            I got it
                          </Button>
                        )}
                        {(tote.status === "open" || tote.status === "posted") && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => changeStatus(tote, "cancelled", "Request cancelled")} data-testid={`button-cancel-${tote.id}`}>
                            <XCircle className="h-4 w-4 mr-2" aria-hidden="true" />
                            Cancel request
                          </Button>
                        )}
                        {tote.driverId && tote.status !== "cancelled" && (
                          <Button size="sm" variant="ghost" onClick={() => setDisputeTote(tote)} data-testid={`button-report-${tote.id}`}>
                            <AlertTriangle className="h-4 w-4 mr-2" aria-hidden="true" />
                            Report a problem
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {chatTote && chatTote.driverUserId && (
        <ChatDialog
          open
          onOpenChange={(o) => !o && setChatTote(null)}
          toteId={chatTote.id}
          recipientId={chatTote.driverUserId}
          recipientName={chatTote.driverName || "Driver"}
          toteDescription={chatTote.itemDescription}
        />
      )}
      {disputeTote && (
        <DisputeDialog
          open
          onOpenChange={(o) => !o && setDisputeTote(null)}
          toteId={disputeTote.id}
          toteDescription={disputeTote.itemDescription}
        />
      )}
    </div>
  );
}
