import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RouteMap } from "./RouteMap";
import { Package, Clock, DollarSign } from "lucide-react";

interface DeliveryRequestDetailProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pickupLocation: string;
  dropoffLocation: string;
  itemDescription: string;
  size: string;
  weight: string;
  timeframe: string;
  priceRange?: string;
  status: "posted" | "matched" | "in-transit" | "completed";
  addedMiles?: number;
  addedTime?: number;
}

const statusColors = {
  posted: "bg-chart-3 text-white",
  matched: "bg-chart-1 text-white",
  "in-transit": "bg-chart-2 text-white",
  completed: "bg-muted text-muted-foreground",
};

export function DeliveryRequestDetail({
  open,
  onOpenChange,
  pickupLocation,
  dropoffLocation,
  itemDescription,
  size,
  weight,
  timeframe,
  priceRange,
  status,
  addedMiles = 10,
  addedTime = 15,
}: DeliveryRequestDetailProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Delivery Request Details</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <Badge className={statusColors[status]}>
              {status.replace("-", " ")}
            </Badge>
          </div>

          <RouteMap
            pickupLocation={pickupLocation}
            dropoffLocation={dropoffLocation}
            addedMiles={addedMiles}
            addedTime={addedTime}
            showCalculation={true}
          />

          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <Package className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Item Details</p>
                <p className="font-semibold">{itemDescription}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {size} • {weight}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Timeframe</p>
                <p className="font-semibold">{timeframe}</p>
              </div>
            </div>

            {priceRange && (
              <div className="flex items-start gap-3">
                <DollarSign className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">Price Range</p>
                  <p className="font-semibold">{priceRange}</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-4">
            <Button className="flex-1" data-testid="button-accept-request">
              Accept Request
            </Button>
            <Button variant="outline" className="flex-1" data-testid="button-contact-sender">
              Contact Sender
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

