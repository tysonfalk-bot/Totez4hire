import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Navbar } from "@/components/Navbar";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminMatchesPanel } from "@/components/AdminMatchesPanel";
import { SimulationCard } from "@/components/AdminFeedbackPanel";
import { AdminFeedbackPanel } from "@/components/AdminFeedbackPanel";
import { MessageCircleHeart, Route } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link } from "wouter";
import {
  Shield, Package, Truck, AlertTriangle, Search, Filter,
  MapPin, Clock, DollarSign, User, FileText, ChevronRight
} from "lucide-react";
import type { DeliveryRequest, Dispute, User as UserType } from "@shared/schema";
import { format } from "date-fns";

export default function AdminDashboard() {
  const { isChecking, session } = useAdminAuth();
  const [requestsStatusFilter, setRequestsStatusFilter] = useState("all");
  const [scheduledStatusFilter, setScheduledStatusFilter] = useState("all");
  const [requestsSearch, setRequestsSearch] = useState("");
  const [scheduledSearch, setScheduledSearch] = useState("");
  const [disputeSearch, setDisputeSearch] = useState("");

  // Fetch all totes without filters - we'll filter client-side
  // Only enable when authenticated to prevent leaking requests before redirect
  const { data: allTotes = [], isLoading: totesLoading } = useQuery<DeliveryRequest[]>({
    queryKey: ["/api/admin/totes"],
    enabled: session?.isAuthenticated === true,
    queryFn: async () => {
      const response = await fetch("/api/admin/totes", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch totes");
      return response.json();
    },
  });

  // Fetch all disputes
  // Only enable when authenticated to prevent leaking requests before redirect
  const { data: disputes = [], isLoading: disputesLoading } = useQuery<Dispute[]>({
    queryKey: ["/api/admin/disputes"],
    enabled: session?.isAuthenticated === true,
    queryFn: async () => {
      const response = await fetch("/api/admin/disputes", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch disputes");
      return response.json();
    },
  });

  // Filter totes for "Tote Requests" (pending/requested) - separate filters
  const requestedTotes = allTotes.filter(t => {
    const matchesDriver = !t.driverId;
    const matchesStatus = requestsStatusFilter === "all" || t.status === requestsStatusFilter;
    const matchesSearch = requestsSearch === "" || 
      (t.itemDescription ?? "").toLowerCase().includes(requestsSearch.toLowerCase()) ||
      (t.pickupLocation ?? "").toLowerCase().includes(requestsSearch.toLowerCase()) ||
      (t.dropoffLocation ?? "").toLowerCase().includes(requestsSearch.toLowerCase());
    return matchesDriver && matchesStatus && matchesSearch;
  });

  // Filter totes for "Scheduled Deliveries" (has driver assigned) - separate filters
  const scheduledTotes = allTotes.filter(t => {
    const matchesDriver = !!t.driverId;
    const matchesStatus = scheduledStatusFilter === "all" || t.status === scheduledStatusFilter;
    const matchesSearch = scheduledSearch === "" || 
      (t.itemDescription ?? "").toLowerCase().includes(scheduledSearch.toLowerCase()) ||
      (t.pickupLocation ?? "").toLowerCase().includes(scheduledSearch.toLowerCase()) ||
      (t.dropoffLocation ?? "").toLowerCase().includes(scheduledSearch.toLowerCase());
    return matchesDriver && matchesStatus && matchesSearch;
  });

  // Filter disputes
  const filteredDisputes = disputes.filter(d =>
    disputeSearch === "" ||
    d.reason.toLowerCase().includes(disputeSearch.toLowerCase()) ||
    d.toteId.toLowerCase().includes(disputeSearch.toLowerCase())
  );

  const getStatusBadge = (status: string | null) => {
    if (!status) return <Badge variant="secondary">Pending</Badge>;
    
    const statusMap: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
      posted: { variant: "secondary", label: "Posted" },
      accepted: { variant: "default", label: "Accepted" },
      in_transit: { variant: "default", label: "In Transit" },
      delivered: { variant: "outline", label: "Delivered" },
      cancelled: { variant: "destructive", label: "Cancelled" }
    };

    const config = statusMap[status] || { variant: "secondary" as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  const getDisputeStatusBadge = (status: string) => {
    const statusMap: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
      open: { variant: "destructive", label: "Open" },
      investigating: { variant: "default", label: "Investigating" },
      resolved_requester_favor: { variant: "outline", label: "Resolved (Requester)" },
      resolved_driver_favor: { variant: "outline", label: "Resolved (Driver)" },
      closed_no_action: { variant: "secondary", label: "Closed" }
    };

    const config = statusMap[status] || { variant: "secondary" as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  // Show nothing while checking authentication (will redirect to login if not authenticated)
  if (isChecking) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Shield className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold" data-testid="heading-admin-dashboard">Admin Dashboard</h1>
          </div>
          <p className="text-muted-foreground">Manage delivery requests, scheduled deliveries, and disputes</p>
        </div>

        <div className="mb-6">
          <SimulationCard />
        </div>

        <Tabs defaultValue="requests" className="space-y-6">
          <TabsList className="grid w-full grid-cols-2 md:grid-cols-5 h-auto">
            <TabsTrigger value="requests" data-testid="tab-tote-requests">
              <Package className="h-4 w-4 mr-2" />
              Tote Requests ({requestedTotes.length})
            </TabsTrigger>
            <TabsTrigger value="scheduled" data-testid="tab-scheduled-deliveries">
              <Truck className="h-4 w-4 mr-2" />
              Scheduled ({scheduledTotes.length})
            </TabsTrigger>
            <TabsTrigger value="disputes" data-testid="tab-disputes">
              <AlertTriangle className="h-4 w-4 mr-2" />
              Disputes ({filteredDisputes.length})
            </TabsTrigger>
            <TabsTrigger value="matches" data-testid="tab-matches">
              <Route className="h-4 w-4 mr-2" aria-hidden="true" />
              Matches
            </TabsTrigger>
            <TabsTrigger value="feedback" data-testid="tab-feedback">
              <MessageCircleHeart className="h-4 w-4 mr-2" aria-hidden="true" />
              Beta feedback
            </TabsTrigger>
          </TabsList>

          <TabsContent value="matches" className="space-y-4">
            <AdminMatchesPanel />
          </TabsContent>

          {/* Tote Requests Tab */}
          <TabsContent value="requests" className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by item, pickup, or dropoff location..."
                  value={requestsSearch}
                  onChange={(e) => setRequestsSearch(e.target.value)}
                  className="pl-10"
                  data-testid="input-requests-search"
                />
              </div>
              <Select value={requestsStatusFilter} onValueChange={setRequestsStatusFilter}>
                <SelectTrigger className="w-full sm:w-48" data-testid="select-requests-filter">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="posted">Posted</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="in_transit">In Transit</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {totesLoading ? (
              <p className="text-muted-foreground">Loading totes...</p>
            ) : requestedTotes.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground">No tote requests found</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {requestedTotes.map((tote) => (
                  <Card key={tote.id} className="hover-elevate" data-testid={`card-tote-${tote.id}`}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <CardTitle className="text-lg mb-2">{tote.itemDescription}</CardTitle>
                          <CardDescription className="space-y-1">
                            <div className="flex items-center gap-2">
                              <MapPin className="h-4 w-4" />
                              <span>{tote.pickupLocation} → {tote.dropoffLocation}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4" />
                              <span>{tote.requesterName || tote.requesterEmail || "Anonymous"}</span>
                            </div>
                          </CardDescription>
                        </div>
                        {getStatusBadge(tote.status)}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground mb-1">Size</p>
                          <Badge variant="outline">{tote.itemSize}</Badge>
                        </div>
                        <div>
                          <p className="text-muted-foreground mb-1">Urgency</p>
                          <Badge variant={tote.urgency === "urgent" ? "destructive" : "secondary"}>
                            {tote.urgency}
                          </Badge>
                        </div>
                        <div>
                          <p className="text-muted-foreground mb-1">Payment</p>
                          <p className="font-medium">
                            {tote.paymentAmount ? `$${tote.paymentAmount}` : "Negotiable"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground mb-1">Created</p>
                          <p className="font-medium">
                            {tote.createdAt ? format(new Date(tote.createdAt), "MMM d, yyyy") : "N/A"}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Link href={`/admin/b3x/totes/${tote.id}`}>
                        <Button variant="outline" size="sm" data-testid={`button-view-details-${tote.id}`}>
                          View Details
                          <ChevronRight className="h-4 w-4 ml-2" />
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Scheduled Deliveries Tab */}
          <TabsContent value="scheduled" className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search scheduled deliveries..."
                  value={scheduledSearch}
                  onChange={(e) => setScheduledSearch(e.target.value)}
                  className="pl-10"
                  data-testid="input-scheduled-search"
                />
              </div>
              <Select value={scheduledStatusFilter} onValueChange={setScheduledStatusFilter}>
                <SelectTrigger className="w-full sm:w-48" data-testid="select-scheduled-filter">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="in_transit">In Transit</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {totesLoading ? (
              <p className="text-muted-foreground">Loading scheduled deliveries...</p>
            ) : scheduledTotes.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground">No scheduled deliveries found</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {scheduledTotes.map((tote) => (
                  <Card key={tote.id} className="hover-elevate" data-testid={`card-scheduled-${tote.id}`}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <CardTitle className="text-lg mb-2">{tote.itemDescription}</CardTitle>
                          <CardDescription className="space-y-1">
                            <div className="flex items-center gap-2">
                              <MapPin className="h-4 w-4" />
                              <span>{tote.pickupLocation} → {tote.dropoffLocation}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Truck className="h-4 w-4" />
                              <span>Driver ID: {tote.driverId}</span>
                            </div>
                          </CardDescription>
                        </div>
                        {getStatusBadge(tote.status)}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground mb-1">Requester</p>
                          <p className="font-medium">{tote.requesterName || "Anonymous"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground mb-1">Payment</p>
                          <p className="font-medium">
                            {tote.paymentAmount ? `$${tote.paymentAmount}` : "Negotiable"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground mb-1">Urgency</p>
                          <Badge variant={tote.urgency === "urgent" ? "destructive" : "secondary"}>
                            {tote.urgency}
                          </Badge>
                        </div>
                        <div>
                          <p className="text-muted-foreground mb-1">Created</p>
                          <p className="font-medium">
                            {tote.createdAt ? format(new Date(tote.createdAt), "MMM d, yyyy") : "N/A"}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Link href={`/admin/b3x/totes/${tote.id}`}>
                        <Button variant="outline" size="sm" data-testid={`button-view-details-${tote.id}`}>
                          View Details
                          <ChevronRight className="h-4 w-4 ml-2" />
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Disputes Tab */}
          <TabsContent value="disputes" className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search disputes by reason or tote ID..."
                value={disputeSearch}
                onChange={(e) => setDisputeSearch(e.target.value)}
                className="pl-10"
                data-testid="input-dispute-search"
              />
            </div>

            {disputesLoading ? (
              <p className="text-muted-foreground">Loading disputes...</p>
            ) : filteredDisputes.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground">No disputes found</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {filteredDisputes.map((dispute) => (
                  <Card key={dispute.id} className="hover-elevate" data-testid={`card-dispute-${dispute.id}`}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <CardTitle className="text-lg mb-2">Dispute #{dispute.id.substring(0, 8)}</CardTitle>
                          <CardDescription className="space-y-1">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4" />
                              <span>Tote ID: {dispute.toteId}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4" />
                              <span>Reported by: {dispute.reportedBy}</span>
                            </div>
                          </CardDescription>
                        </div>
                        {getDisputeStatusBadge(dispute.status)}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div>
                          <p className="text-sm font-medium mb-1">Reason:</p>
                          <p className="text-sm text-muted-foreground">{dispute.reason}</p>
                        </div>
                        {dispute.resolution && (
                          <div>
                            <p className="text-sm font-medium mb-1">Resolution:</p>
                            <p className="text-sm text-muted-foreground">{dispute.resolution}</p>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-4 text-sm pt-2 border-t">
                          <div>
                            <p className="text-muted-foreground mb-1">Created</p>
                            <p className="font-medium">
                              {format(new Date(dispute.createdAt), "MMM d, yyyy")}
                            </p>
                          </div>
                          {dispute.resolvedAt && (
                            <div>
                              <p className="text-muted-foreground mb-1">Resolved</p>
                              <p className="font-medium">
                                {format(new Date(dispute.resolvedAt), "MMM d, yyyy")}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Link href={`/admin/totes/${dispute.toteId}`}>
                        <Button variant="outline" size="sm" data-testid={`button-view-tote-${dispute.id}`}>
                          View Tote Details
                          <ChevronRight className="h-4 w-4 ml-2" />
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="feedback" className="space-y-4">
            <AdminFeedbackPanel />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

