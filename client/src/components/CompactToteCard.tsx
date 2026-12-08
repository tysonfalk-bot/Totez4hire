import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CountdownTimer } from "@/components/CountdownTimer";
import { MapPin, Package, DollarSign, Clock, ArrowRight } from "lucide-react";
import type { Tote } from "@shared/schema";

interface CompactToteCardProps {
  tote: Tote & {
    roadDistanceMiles?: number | null;
    estimatedDurationMinutes?: number | null;
    distanceToPickup?: number; // Distance from driver's current location
  };
  onSelect?: (tote: Tote) => void;
  onAccept?: (tote: Tote) => void;
  showDistanceToPickup?: boolean;
  isSelected?: boolean;
}

function formatCurrency(amount: number | null | undefined): string {
  if (!amount) return "$0";
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function getPackageSizeLabel(size: string | null | undefined): string {
  const labels: Record<string, string> = {
    sedan_friendly: "Sedan OK",
    suv_needed: "SUV Needed",
    truck_required: "Truck Required",
    trailer_needed: "Trailer Needed",
    custom: "Custom Size",
  };
  return labels[size || ""] || "Unknown";
}

function getPackageSizeColor(size: string | null | undefined): "default" | "secondary" | "outline" {
  if (size === "sedan_friendly") return "default";
  if (size === "suv_needed") return "secondary";
  return "outline";
}

function getUrgencyColor(urgency: string | null | undefined): "default" | "destructive" | "secondary" {
  if (urgency === "same-day" || urgency === "urgent") return "destructive";
  if (urgency === "standard") return "secondary";
  return "default";
}

export function CompactToteCard({ tote, onSelect, onAccept, showDistanceToPickup = false, isSelected = false }: CompactToteCardProps) {
  const pickupWindowStart = tote.pickupWindowStart || tote.pickupTimeStart;
  const showCountdown = pickupWindowStart && new Date(pickupWindowStart) > new Date();

  return (
    <Card 
      className={`hover-elevate cursor-pointer transition-all ${isSelected ? 'ring-2 ring-primary bg-primary/5' : ''}`}
      onClick={() => onSelect?.(tote)}
      data-testid={`tote-card-${tote.id}`}
    >
      <CardHeader className="p-3 pb-2 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-sm line-clamp-1" data-testid="tote-title">
            {tote.itemDescription}
          </h3>
          <Badge variant="default" className="shrink-0 text-sm font-bold">
            {formatCurrency(tote.paymentAmount)}
          </Badge>
        </div>

        {/* Pickup time window or countdown */}
        {showCountdown && pickupWindowStart && (
          <CountdownTimer 
            targetDate={pickupWindowStart} 
            label="Pickup in"
            showIcon={false}
          />
        )}
        {tote.pickupTimeRange && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>{tote.pickupTimeRange}</span>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-3 pt-0 space-y-2">
        {/* Location summary */}
        <div className="flex items-center gap-1.5 text-xs">
          <MapPin className="h-3.5 w-3.5 text-green-600 shrink-0" />
          <span className="font-medium truncate">{tote.pickupCity}</span>
          <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
          <MapPin className="h-3.5 w-3.5 text-red-600 shrink-0" />
          <span className="font-medium truncate">{tote.dropoffCity}</span>
        </div>

        {/* Distance and time metrics */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {showDistanceToPickup && tote.distanceToPickup !== undefined && (
            <Badge variant="outline" className="text-xs">
              <MapPin className="h-3 w-3 mr-1" />
              {tote.distanceToPickup.toFixed(1)} mi to pickup
            </Badge>
          )}
          
          {tote.roadDistanceMiles && (
            <Badge variant="outline" className="text-xs">
              <ArrowRight className="h-3 w-3 mr-1" />
              {tote.roadDistanceMiles.toFixed(1)} mi delivery
            </Badge>
          )}

          {tote.estimatedDurationMinutes && (
            <Badge variant="outline" className="text-xs">
              <Clock className="h-3 w-3 mr-1" />
              ~{tote.estimatedDurationMinutes} min
            </Badge>
          )}
        </div>

        {/* Package size and urgency badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          {tote.packageSize && (
            <Badge variant={getPackageSizeColor(tote.packageSize)} className="text-xs">
              <Package className="h-3 w-3 mr-1" />
              {getPackageSizeLabel(tote.packageSize)}
            </Badge>
          )}
          
          {tote.urgency && (
            <Badge variant={getUrgencyColor(tote.urgency)} className="text-xs capitalize">
              {tote.urgency}
            </Badge>
          )}

          {tote.isFragile && (
            <Badge variant="outline" className="text-xs">
              Fragile
            </Badge>
          )}
        </div>

        {/* Accept button */}
        {onAccept && (
          <Button
            size="sm"
            className="w-full mt-2"
            onClick={(e) => {
              e.stopPropagation(); // Prevent card selection
              onAccept(tote);
            }}
            data-testid={`button-accept-tote-${tote.id}`}
          >
            Accept Request
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

