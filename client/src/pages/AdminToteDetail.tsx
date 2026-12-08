import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation, Link } from "wouter";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Navbar } from "@/components/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Package, MapPin, DollarSign, Clock, User, Phone, Mail,
  AlertTriangle, CheckCircle, XCircle, ArrowLeft, FileText
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { DeliveryRequest as Tote, User as UserType, DriverProfile } from "@shared/schema";

export default function AdminToteDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isChecking, session } = useAdminAuth();
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  // Fetch tote details
  // Only enable when authenticated to prevent leaking requests before redirect
  const { data: tote, isLoading: toteLoading } = useQuery<Tote>({
    queryKey: [`/api/admin/totes/${id}`],
    enabled: session?.isAuthenticated === true,
    queryFn: async () => {
      const response = await fetch(`/api/admin/totes/${id}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch tote details");
      return response.json();
    },
  });

  // Fetch driver details if assigned
  // Only enable when both authenticated and tote has driver assigned
  const { data: driver } = useQuery<DriverProfile>({
    queryKey: [`/api/admin/driver/${tote?.driverId}`],
    enabled: session?.isAuthenticated === true && !!tote?.driverId,
    queryFn: async () => {
      const response = await fetch(`/api/admin/driver/${tote?.driverId}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch driver details");
      return response.json();
    },
  });

  // Cancel tote mutation
  const cancelToteMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('PATCH', `/api/admin/totes/${id}`, { status: 'cancelled' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/admin/totes/${id}`] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/totes'] });
      toast({
        title: "Delivery cancelled",
        description: "The delivery has been cancelled successfully.",
      });
      setCancelDialogOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getStatusBadge = (status: string | null) => {
    const statusMap: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
      posted: { variant: "secondary", label: "Posted" },
      accepted: { variant: "default", label: "Accepted" },
      in_transit: { variant: "default", label: "In Transit" },
      delivered: { variant: "default", label: "Delivered" },
      cancelled: { variant: "destructive", label: "Cancelled" },
    };
    const config = statusMap[status || 'posted'] || { variant: "secondary" as const, label: status || 'Unknown' };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  // Show nothing while checking authentication (will redirect to login if not authenticated)
  if (isChecking) {
    return null;
  }

  if (toteLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-5xl mx-auto px-4 py-8">
          <p className="text-muted-foreground">Loading tote details...</p>
        </div>
      </div>
    );
  }

  if (!tote) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-5xl mx-auto px-4 py-8">
          <p className="text-muted-foreground">Tote not found</p>
          <Link href="/admin/b3x">
            <Button variant="outline" className="mt-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Admin Dashboard
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="max-w-5xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-6">
          <Link href="/admin/b3x">
            <Button variant="outline" size="sm" className="mb-4" data-testid="button-back-admin">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Admin
            </Button>
          </Link>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-3xl font-bold">Delivery Details</h1>
              <p className="text-muted-foreground">ID: {tote.id}</p>
            </div>
            <div className="flex items-center gap-2">
              {getStatusBadge(tote.status)}
            </div>
          </div>
        </div>

        <div className="grid gap-6">
          {/* Item Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Item Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">Description</p>
                <p className="font-medium">{tote.itemDescription}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Size</p>
                  <p className="font-medium capitalize">{tote.itemSize}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Urgency</p>
                  <Badge variant="outline" className="capitalize">{tote.urgency}</Badge>
                </div>
              </div>
              {tote.specialHandling && (
                <div>
                  <p className="text-sm text-muted-foreground">Special Handling</p>
                  <p className="font-medium">{tote.specialHandling}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Location Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-5 w-5" />
                Locations
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">Pickup</p>
                <p className="font-medium">{tote.pickupLocation}</p>
                <p className="text-xs text-muted-foreground">
                  {tote.pickupLat?.toFixed(4) ?? "—"}, {tote.pickupLng?.toFixed(4) ?? "—"}
                </p>
              </div>
              <Separator />
              <div>
                <p className="text-sm text-muted-foreground">Dropoff</p>
                <p className="font-medium">{tote.dropoffLocation}</p>
                <p className="text-xs text-muted-foreground">
                  {tote.dropoffLat?.toFixed(4) ?? "—"}, {tote.dropoffLng?.toFixed(4) ?? "—"}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Requester Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Requester Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {tote.requesterName && (
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{tote.requesterName}</span>
                </div>
              )}
              {tote.requesterEmail && (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{tote.requesterEmail}</span>
                </div>
              )}
              {tote.requesterPhone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{tote.requesterPhone}</span>
                </div>
              )}
              {tote.requesterId && (
                <div>
                  <p className="text-xs text-muted-foreground">User ID: {tote.requesterId}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Driver Information (if assigned) */}
          {tote.driverId && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Driver Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {driver ? (
                  <>
                    <div>
                      <p className="text-sm text-muted-foreground">Name</p>
                      <p className="font-medium">{driver.userId}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Driver ID</p>
                      <p className="text-sm">{driver.id}</p>
                    </div>
                    {driver.phoneNumber && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">{driver.phoneNumber}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Loading driver information...</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Payment & Timeline */}
          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5" />
                  Payment
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {tote.paymentAmount ? `$${tote.paymentAmount.toFixed(2)}` : 'Not specified'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Timeline
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div>
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className="font-medium">
                    {tote.createdAt ? format(new Date(tote.createdAt), 'MMM d, yyyy h:mm a') : 'N/A'}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Admin Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Admin Actions
              </CardTitle>
              <CardDescription>Manage this delivery request</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-3">
              {tote.status !== 'cancelled' && tote.status !== 'delivered' && (
                <Button
                  variant="destructive"
                  onClick={() => setCancelDialogOpen(true)}
                  data-testid="button-cancel-tote"
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  Cancel Delivery
                </Button>
              )}
              {tote.status === 'cancelled' && (
                <p className="text-sm text-muted-foreground">
                  This delivery has been cancelled and cannot be modified.
                </p>
              )}
              {tote.status === 'delivered' && (
                <p className="text-sm text-muted-foreground">
                  This delivery has been completed.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Cancel Confirmation Dialog */}
      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent data-testid="dialog-cancel-confirmation">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Delivery</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel this delivery? This action cannot be undone.
              {tote.driverId && " The driver will be notified of the cancellation."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-dialog-cancel">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => cancelToteMutation.mutate()}
              disabled={cancelToteMutation.isPending}
              data-testid="button-confirm-cancel"
              className="bg-destructive hover:bg-destructive/90"
            >
              {cancelToteMutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

