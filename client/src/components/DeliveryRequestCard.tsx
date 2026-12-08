import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, ArrowRight, Package, Clock } from "lucide-react";

interface DeliveryRequestCardProps {
  id: string;
  pickupLocation: string;
  dropoffLocation: string;
  itemDescription: string;
  size: string;
  weight: string;
  timeframe: string;
  priceRange?: string;
  status: "posted" | "matched" | "in-transit" | "completed";
  onViewDetails?: () => void;
}

const statusColors = {
  posted: "bg-chart-3 text-white",
  matched: "bg-chart-1 text-white",
  "in-transit": "bg-chart-2 text-white",
  completed: "bg-muted text-muted-foreground",
};

const statusBorderColors = {
  posted: "border-l-chart-3",
  matched: "border-l-chart-1",
  "in-transit": "border-l-chart-2",
  completed: "border-l-muted",
};

export function DeliveryRequestCard({
  pickupLocation,
  dropoffLocation,
  itemDescription,
  size,
  weight,
  timeframe,
  priceRange,
  status,
  onViewDetails,
}: DeliveryRequestCardProps) {
  return (
    <Card className={`border-l-4 ${statusBorderColors[status]} hover-elevate`} data-testid={`card-delivery-request`}>
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center gap-2 text-sm">
          <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          <span className="font-medium truncate">{pickupLocation}</span>
          <ArrowRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          <span className="font-medium truncate">{dropoffLocation}</span>
        </div>

        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <Package className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{itemDescription}</p>
              <p className="text-xs text-muted-foreground">
                {size} • {weight}
              </p>
            </div>
          </div>
        </div>
      </CardContent>

      <CardFooter className="p-4 pt-0 flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {timeframe}
        </Badge>
        <Badge className={statusColors[status]}>
          {status.replace("-", " ")}
        </Badge>
        {priceRange && (
          <Badge variant="outline" className="ml-auto">
            {priceRange}
          </Badge>
        )}
        <Button
          size="sm"
          variant="default"
          onClick={onViewDetails}
          className="w-full sm:w-auto"
          data-testid="button-view-details"
        >
          View Details
        </Button>
      </CardFooter>
    </Card>
  );
}

