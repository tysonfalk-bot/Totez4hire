import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ChatDialog } from "./ChatDialog";
import {
  Package,
  MapPin,
  Clock,
  DollarSign,
  Weight,
  Ruler,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  FileText,
  Shield,
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Polyline } from "react-leaflet";
import { LatLngExpression } from "leaflet";
import type { Tote } from "@shared/schema";
import "leaflet/dist/leaflet.css";

interface ToteDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tote: Tote | null;
  routeGeometry?: { coordinates: [number, number][] } | null;
}

const statusColors = {
  posted: "bg-blue-500",
  matched: "bg-yellow-500",
  accepted: "bg-green-500",
  in_transit: "bg-purple-500",
  delivered: "bg-gray-500",
  cancelled: "bg-red-500",
};

export function ToteDetailDialog({
  open,
  onOpenChange,
  tote,
  routeGeometry,
}: ToteDetailDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [chatOpen, setChatOpen] = useState(false);

  const acceptRequestMutation = useMutation({
    mutationFn: async () => {
      if (!tote) return;
      // This will need to be implemented in the backend
      return await apiRequest("POST", `/api/totes/${tote.id}/accept`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/totes"] });
      toast({
        title: "Request accepted!",
        description: "You've successfully accepted this delivery request",
      });
      onOpenChange(false);
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Failed to accept request",
        description: error.message || "Please try again",
      });
    },
  });

  if (!tote) return null;

  const mapCenter: LatLngExpression = tote.pickupLat && tote.pickupLng
    ? [tote.pickupLat, tote.pickupLng]
    : [39.8283, -98.5795];

  const routePositions: LatLngExpression[] | undefined = routeGeometry?.coordinates
    ? routeGeometry.coordinates.map((coord) => [coord[1], coord[0]])
    : undefined;

  const handleContactSender = () => {
    if (!user) {
      toast({
        variant: "destructive",
        title: "Login required",
        description: "Please log in to send messages",
      });
      return;
    }
    setChatOpen(true);
  };

  const canAccept = tote.toteStatus === "requested" && user?.id !== tote.requesterId;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Delivery Request Details
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6">
            {/* Status Badge */}
            <div className="flex items-center gap-2">
              <Badge className={statusColors[(tote.toteStatus || "requested") as keyof typeof statusColors] || "bg-gray-500"}>
                {(tote.toteStatus || "requested").replace(/_/g, " ").toUpperCase()}
              </Badge>
              {tote.isSensitiveInfo && (
                <Badge variant="outline" className="gap-1">
                  <Shield className="h-3 w-3" />
                  Sensitive Information
                </Badge>
              )}
            </div>

            {/* Map */}
            <div className="h-[300px] w-full rounded-lg overflow-hidden border">
              <MapContainer
                center={mapCenter}
                zoom={tote.pickupLat && tote.dropoffLat ? 8 : 5}
                style={{ height: "100%", width: "100%" }}
                scrollWheelZoom={false}
              >
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                />
                {tote.pickupLat && tote.pickupLng && (
                  <Marker position={[tote.pickupLat, tote.pickupLng]} />
                )}
                {tote.dropoffLat && tote.dropoffLng && (
                  <Marker position={[tote.dropoffLat, tote.dropoffLng]} />
                )}
                {routePositions && (
                  <>
                    <Polyline
                      positions={routePositions}
                      pathOptions={{
                        color: "#ffffff",
                        weight: 6,
                        opacity: 0.9,
                      }}
                    />
                    <Polyline
                      positions={routePositions}
                      pathOptions={{
                        color: "#00d4ff",
                        weight: 4,
                        opacity: 1,
                      }}
                    />
                  </>
                )}
              </MapContainer>
            </div>

            {/* Route Information */}
            <Card className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="text-xs text-muted-foreground">Pickup Location</div>
                      <div className="font-medium">
                        {tote.pickupAddress && <div>{tote.pickupAddress}</div>}
                        <div>{tote.pickupCity}</div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-red-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="text-xs text-muted-foreground">Dropoff Location</div>
                      <div className="font-medium">
                        {tote.dropoffAddress && <div>{tote.dropoffAddress}</div>}
                        <div>{tote.dropoffCity}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Item Details */}
            <div className="space-y-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Package className="h-4 w-4" />
                Item Details
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-muted-foreground">Description</div>
                  <div className="font-medium">{tote.itemDescription}</div>
                </div>
                {tote.packageWeight && (
                  <div className="flex items-center gap-2">
                    <Weight className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <div className="text-sm text-muted-foreground">Weight</div>
                      <div className="font-medium">{tote.packageWeight}</div>
                    </div>
                  </div>
                )}
                {tote.packageDimensions && (
                  <div className="flex items-center gap-2">
                    <Ruler className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <div className="text-sm text-muted-foreground">Dimensions</div>
                      <div className="font-medium">{tote.packageDimensions}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Photo Gallery */}
              {tote.requesterPhotoUrls && tote.requesterPhotoUrls.length > 0 && (
                <div>
                  <div className="text-sm text-muted-foreground mb-2">Item Photos</div>
                  <div className="grid grid-cols-3 gap-2">
                    {tote.requesterPhotoUrls.map((url, index) => (
                      <div
                        key={index}
                        className="aspect-square rounded-md overflow-hidden border"
                      >
                        <img
                          src={url}
                          alt={`Item photo ${index + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Sensitive Information */}
              {tote.isSensitiveInfo && (
                <div className="border-l-4 border-orange-500 bg-orange-50 dark:bg-orange-950/20 p-4 rounded">
                  <div className="flex items-start gap-2 mb-2">
                    <AlertCircle className="h-4 w-4 text-orange-600 mt-0.5" />
                    <div className="font-medium text-orange-900 dark:text-orange-200">
                      Sensitive Information - {tote.sensitiveInfoType}
                    </div>
                  </div>
                  {tote.requiresNDA && (
                    <div className="flex items-center gap-2 text-sm text-orange-800 dark:text-orange-300 mb-2">
                      <FileText className="h-3 w-3" />
                      <span>NDA Required</span>
                    </div>
                  )}
                  {tote.sensitiveInfoNotes && (
                    <div className="text-sm text-orange-800 dark:text-orange-300">
                      {tote.sensitiveInfoNotes}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Separator />

            {/* Timing & Payment */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-start gap-2">
                <Clock className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <div className="text-sm text-muted-foreground">Pickup Timing</div>
                  <div className="font-medium">
                    {tote.pickupFlexibilityType?.replace(/_/g, " ")}
                  </div>
                </div>
              </div>
              {tote.paymentAmount && (
                <div className="flex items-start gap-2">
                  <DollarSign className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <div className="text-sm text-muted-foreground">Offered Payment</div>
                    <div className="font-medium text-lg">${tote.paymentAmount}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 pt-4">
              {canAccept && (
                <Button
                  className="flex-1"
                  onClick={() => acceptRequestMutation.mutate()}
                  disabled={acceptRequestMutation.isPending}
                  data-testid="button-accept-request"
                >
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Accept Request
                </Button>
              )}
              <Button
                variant="outline"
                className="flex-1"
                onClick={handleContactSender}
                data-testid="button-contact-sender"
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                Contact Sender
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Chat Dialog */}
      {tote && (
        <ChatDialog
          open={chatOpen}
          onOpenChange={setChatOpen}
          toteId={tote.id}
          recipientId={tote.requesterId || ""}
          recipientName="Requester" // We'll need to fetch this from user data
          toteDescription={tote.itemDescription}
        />
      )}
    </>
  );
}

