import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { X, Filter, MapPin, Clock, DollarSign, Package, Route } from "lucide-react";
import { Separator } from "@/components/ui/separator";

export interface ToteFilters {
  // Distance filters
  maxDistanceToPickup?: number;
  maxDeliveryDistance?: number;
  
  // Timing filters
  urgency?: string[];
  pickupWithinHours?: number;
  
  // Payment filters
  minPayment?: number;
  maxPayment?: number;
  
  // Package filters
  packageSizes?: string[];
  allowFragile?: boolean;
  
  // Route fit (requires driver location/route)
  maxDetourMiles?: number;
  onMyRoute?: boolean;
  
  // Search
  searchQuery?: string;
}

interface ToteFilterPanelProps {
  filters: ToteFilters;
  onChange: (filters: ToteFilters) => void;
  onClear: () => void;
  showRouteFilters?: boolean; // Only show for drivers with active routes
}

const URGENCY_OPTIONS = [
  { value: "same-day", label: "Same-Day" },
  { value: "urgent", label: "Urgent" },
  { value: "standard", label: "Standard" },
];

const PACKAGE_SIZE_OPTIONS = [
  { value: "sedan_friendly", label: "Sedan Friendly" },
  { value: "suv_needed", label: "SUV Needed" },
  { value: "truck_required", label: "Truck Required" },
  { value: "trailer_needed", label: "Trailer Needed" },
];

export function ToteFilterPanel({ filters, onChange, onClear, showRouteFilters = false }: ToteFilterPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const updateFilter = (key: keyof ToteFilters, value: any) => {
    onChange({ ...filters, [key]: value });
  };

  const toggleArrayValue = (key: keyof ToteFilters, value: string) => {
    const currentArray = (filters[key] as string[]) || [];
    const newArray = currentArray.includes(value)
      ? currentArray.filter(v => v !== value)
      : [...currentArray, value];
    updateFilter(key, newArray.length > 0 ? newArray : undefined);
  };

  const activeFilterCount = Object.values(filters).filter(v => 
    v !== undefined && v !== null && (Array.isArray(v) ? v.length > 0 : true)
  ).length;

  return (
    <Card data-testid="filter-panel">
      <CardHeader className="p-4 pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4" />
            <CardTitle className="text-base">Filters</CardTitle>
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                {activeFilterCount}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClear}
                data-testid="button-clear-filters"
              >
                Clear all
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
              data-testid="button-toggle-filters"
            >
              {isExpanded ? "Less" : "More"}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 pt-0 space-y-4">
        {/* Search */}
        <div className="space-y-2">
          <Label className="text-sm">Search</Label>
          <Input
            type="text"
            placeholder="Search deliveries..."
            value={filters.searchQuery || ""}
            onChange={(e) => updateFilter("searchQuery", e.target.value || undefined)}
            data-testid="input-search"
          />
        </div>

        {/* Distance filters */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-muted-foreground" />
            <Label className="text-sm font-semibold">Distance</Label>
          </div>
          
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Max distance to pickup</Label>
              <span className="text-xs font-medium">{filters.maxDistanceToPickup || 50} mi</span>
            </div>
            <Slider
              value={[filters.maxDistanceToPickup || 50]}
              onValueChange={([value]) => updateFilter("maxDistanceToPickup", value)}
              max={200}
              min={5}
              step={5}
              aria-label="Maximum distance to pickup in miles"
              data-testid="slider-max-distance-pickup"
            />
          </div>

          {isExpanded && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">Max delivery distance</Label>
                <span className="text-xs font-medium">{filters.maxDeliveryDistance || 200} mi</span>
              </div>
              <Slider
                value={[filters.maxDeliveryDistance || 200]}
                onValueChange={([value]) => updateFilter("maxDeliveryDistance", value)}
                max={500}
                min={10}
                step={10}
                aria-label="Maximum delivery distance in miles"
              data-testid="slider-max-delivery-distance"
              />
            </div>
          )}
        </div>

        <Separator />

        {/* Timing filters */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <Label className="text-sm font-semibold">Timing & Urgency</Label>
          </div>

          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Urgency level</Label>
            <div className="flex flex-wrap gap-2">
              {URGENCY_OPTIONS.map(option => (
                <Badge
                  key={option.value}
                  variant={(filters.urgency || []).includes(option.value) ? "default" : "outline"}
                  className="cursor-pointer hover-elevate"
                  onClick={() => toggleArrayValue("urgency", option.value)}
                  data-testid={`badge-urgency-${option.value}`}
                >
                  {option.label}
                </Badge>
              ))}
            </div>
          </div>

          {isExpanded && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Pickup within (hours)</Label>
              <Select
                value={filters.pickupWithinHours?.toString()}
                onValueChange={(value) => updateFilter("pickupWithinHours", value ? parseInt(value) : undefined)}
              >
                <SelectTrigger data-testid="select-pickup-within">
                  <SelectValue placeholder="Any time" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Any time</SelectItem>
                  <SelectItem value="2">Next 2 hours</SelectItem>
                  <SelectItem value="6">Next 6 hours</SelectItem>
                  <SelectItem value="12">Next 12 hours</SelectItem>
                  <SelectItem value="24">Next 24 hours</SelectItem>
                  <SelectItem value="48">Next 48 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <Separator />

        {/* Payment filters */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-muted-foreground" />
            <Label className="text-sm font-semibold">Payment</Label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Min</Label>
              <Input
                type="number"
                placeholder="$0"
                value={filters.minPayment || ""}
                onChange={(e) => updateFilter("minPayment", e.target.value ? parseFloat(e.target.value) : undefined)}
                data-testid="input-min-payment"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Max</Label>
              <Input
                type="number"
                placeholder="Any"
                value={filters.maxPayment || ""}
                onChange={(e) => updateFilter("maxPayment", e.target.value ? parseFloat(e.target.value) : undefined)}
                data-testid="input-max-payment"
              />
            </div>
          </div>
        </div>

        {isExpanded && (
          <>
            <Separator />

            {/* Package size filters */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <Label className="text-sm font-semibold">Package Size</Label>
              </div>

              <div className="flex flex-wrap gap-2">
                {PACKAGE_SIZE_OPTIONS.map(option => (
                  <Badge
                    key={option.value}
                    variant={(filters.packageSizes || []).includes(option.value) ? "default" : "outline"}
                    className="cursor-pointer hover-elevate"
                    onClick={() => toggleArrayValue("packageSizes", option.value)}
                    data-testid={`badge-package-${option.value}`}
                  >
                    {option.label}
                  </Badge>
                ))}
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="allow-fragile"
                  checked={filters.allowFragile !== false}
                  onCheckedChange={(checked) => updateFilter("allowFragile", checked === true ? true : undefined)}
                  data-testid="checkbox-allow-fragile"
                />
                <Label htmlFor="allow-fragile" className="text-xs cursor-pointer">
                  Include fragile items
                </Label>
              </div>
            </div>

            {/* Route fit filters (for drivers with active routes) */}
            {showRouteFilters && (
              <>
                <Separator />
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Route className="h-4 w-4 text-muted-foreground" />
                    <Label className="text-sm font-semibold">Route Fit</Label>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-muted-foreground">Max detour</Label>
                      <span className="text-xs font-medium">{filters.maxDetourMiles || 20} mi</span>
                    </div>
                    <Slider
                      value={[filters.maxDetourMiles || 20]}
                      onValueChange={([value]) => updateFilter("maxDetourMiles", value)}
                      max={100}
                      min={5}
                      step={5}
                      aria-label="Maximum detour in miles"
              data-testid="slider-max-detour"
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="on-my-route"
                      checked={filters.onMyRoute === true}
                      onCheckedChange={(checked) => updateFilter("onMyRoute", checked === true ? true : undefined)}
                      data-testid="checkbox-on-my-route"
                    />
                    <Label htmlFor="on-my-route" className="text-xs cursor-pointer">
                      Only show deliveries on my route
                    </Label>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

