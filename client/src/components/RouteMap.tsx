import { MapPin, Navigation } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface RouteMapProps {
  pickupLocation: string;
  dropoffLocation: string;
  addedMiles?: number;
  addedTime?: number;
  showCalculation?: boolean;
}

export function RouteMap({
  pickupLocation,
  dropoffLocation,
  addedMiles,
  addedTime,
  showCalculation = false,
}: RouteMapProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="space-y-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <Navigation className="h-5 w-5 text-primary" />
            Route Overview
          </h3>
          
          <div className="relative py-8">
            <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-border" />
            
            <div className="relative space-y-8">
              <div className="flex items-center gap-4">
                <div className="relative z-10 w-12 h-12 rounded-full bg-chart-1 flex items-center justify-center flex-shrink-0">
                  <MapPin className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">Pickup</p>
                  <p className="font-semibold">{pickupLocation}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-4">
                <div className="relative z-10 w-12 h-12 rounded-full bg-chart-2 flex items-center justify-center flex-shrink-0">
                  <MapPin className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">Dropoff</p>
                  <p className="font-semibold">{dropoffLocation}</p>
                </div>
              </div>
            </div>
          </div>

          {showCalculation && addedMiles !== undefined && addedTime !== undefined && (
            <div className="pt-4 border-t space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Route Impact</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">
                  +{addedMiles} miles added
                </Badge>
                <Badge variant="secondary">
                  +{addedTime} min added
                </Badge>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

