import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Star, MapPin, ArrowRight, CheckCircle2, Truck } from "lucide-react";

interface DriverCardProps {
  name: string;
  avatar?: string;
  verified: boolean;
  rating: number;
  reviewCount: number;
  vehicleInfo: string;
  routeFrom: string;
  routeTo: string;
  availability: string;
  addedMiles?: number;
  addedTime?: number;
  onMessage?: () => void;
  onRequestDelivery?: () => void;
}

export function DriverCard({
  name,
  avatar,
  verified,
  rating,
  reviewCount,
  vehicleInfo,
  routeFrom,
  routeTo,
  availability,
  addedMiles,
  addedTime,
  onMessage,
  onRequestDelivery,
}: DriverCardProps) {
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <Card className="hover-elevate" data-testid={`card-driver`}>
      <CardContent className="p-4 space-y-4">
        <div className="flex items-start gap-3">
          <div className="relative">
            <Avatar className="h-14 w-14">
              <AvatarImage src={avatar} alt={name} />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            {verified && (
              <div className="absolute -bottom-1 -right-1 bg-chart-2 rounded-full p-0.5">
                <CheckCircle2 className="h-4 w-4 text-white" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-base truncate">{name}</h3>
            <div className="flex items-center gap-1 mt-1">
              <Star className="h-4 w-4 fill-chart-3 text-chart-3" />
              <span className="text-sm font-medium">{rating.toFixed(1)}</span>
              <span className="text-xs text-muted-foreground">
                ({reviewCount})
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <Truck className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <span className="text-muted-foreground">{vehicleInfo}</span>
          </div>

          <div className="flex items-center gap-2 text-sm">
            <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <span className="font-medium truncate">{routeFrom}</span>
            <ArrowRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
            <span className="font-medium truncate">{routeTo}</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="text-xs">
              {availability}
            </Badge>
            {addedMiles !== undefined && addedTime !== undefined && (
              <>
                <Badge variant="outline" className="text-xs">
                  +{addedMiles}mi
                </Badge>
                <Badge variant="outline" className="text-xs">
                  +{addedTime}min
                </Badge>
              </>
            )}
          </div>
        </div>
      </CardContent>

      <CardFooter className="p-4 pt-0 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onMessage}
          className="flex-1"
          data-testid="button-message"
        >
          Message
        </Button>
        <Button
          variant="default"
          size="sm"
          onClick={onRequestDelivery}
          className="flex-1"
          data-testid="button-request-delivery"
        >
          Request Delivery
        </Button>
      </CardFooter>
    </Card>
  );
}

