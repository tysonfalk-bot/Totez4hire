import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DriverVehicle } from "@shared/schema";

const VEHICLE_TYPES = [
  { value: "sedan", label: "Sedan" },
  { value: "suv", label: "SUV" },
  { value: "pickup", label: "Pickup Truck" },
  { value: "van", label: "Van / Minivan" },
  { value: "truck_trailer", label: "Truck with Trailer" },
  { value: "other", label: "Other" },
];

const BED_SIZES = [
  { value: "short", label: "Short Bed (5-6 ft)" },
  { value: "standard", label: "Standard Bed (6.5-7 ft)" },
  { value: "long", label: "Long Bed (8+ ft)" },
];

const TRAILER_TYPES = [
  { value: "utility", label: "Utility Trailer" },
  { value: "enclosed", label: "Enclosed Trailer" },
  { value: "flatbed", label: "Flatbed Trailer" },
  { value: "other", label: "Other" },
];

interface VehicleFormData {
  make: string;
  model: string;
  year: string;
  vehicleType: string;
  hasPickupBed: boolean;
  bedSize: string | null;
  hasTrailer: boolean;
  trailerType: string | null;
  hasTowHitch: boolean;
}

interface VehicleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle?: DriverVehicle | null;
  onSubmit: (data: VehicleFormData) => void;
  isLoading?: boolean;
}

export function VehicleFormDialog({
  open,
  onOpenChange,
  vehicle,
  onSubmit,
  isLoading = false,
}: VehicleFormDialogProps) {
  const [formData, setFormData] = useState<VehicleFormData>({
    make: "",
    model: "",
    year: "",
    vehicleType: "",
    hasPickupBed: false,
    bedSize: null,
    hasTrailer: false,
    trailerType: null,
    hasTowHitch: false,
  });

  // Reset form data when dialog opens or vehicle changes
  useEffect(() => {
    if (open) {
      if (vehicle) {
        // Editing existing vehicle - populate with vehicle data
        setFormData({
          make: vehicle.make || "",
          model: vehicle.model || "",
          year: vehicle.year?.toString() || "",
          vehicleType: vehicle.vehicleType || "",
          hasPickupBed: vehicle.hasPickupBed || false,
          bedSize: vehicle.bedSize || null,
          hasTrailer: vehicle.hasTrailer || false,
          trailerType: vehicle.trailerType || null,
          hasTowHitch: vehicle.hasTowHitch || false,
        });
      } else {
        // Adding new vehicle - reset to blank defaults
        setFormData({
          make: "",
          model: "",
          year: "",
          vehicleType: "",
          hasPickupBed: false,
          bedSize: null,
          hasTrailer: false,
          trailerType: null,
          hasTowHitch: false,
        });
      }
    }
  }, [open, vehicle]);

  const handleSubmit = () => {
    if (!formData.make || !formData.model || !formData.year || !formData.vehicleType) {
      return;
    }
    onSubmit(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{vehicle ? "Edit Vehicle" : "Add Vehicle"}</DialogTitle>
          <DialogDescription>
            {vehicle ? "Update vehicle information" : "Add a new vehicle to your profile"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Make *</label>
              <Input
                placeholder="e.g., Ford"
                value={formData.make}
                onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                data-testid="input-vehicle-make-dialog"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Model *</label>
              <Input
                placeholder="e.g., F-150"
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                data-testid="input-vehicle-model-dialog"
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Year *</label>
              <Input
                type="number"
                placeholder="e.g., 2020"
                min="1990"
                max={new Date().getFullYear() + 1}
                value={formData.year}
                onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                data-testid="input-vehicle-year-dialog"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Vehicle Type *</label>
              <Select
                value={formData.vehicleType}
                onValueChange={(value) => setFormData({ ...formData, vehicleType: value })}
              >
                <SelectTrigger data-testid="select-vehicle-type-dialog">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {VEHICLE_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Pickup Bed Section (only for trucks) */}
          {formData.vehicleType === 'pickup' && (
            <div className="space-y-3 p-3 border rounded-md bg-muted/30">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={formData.hasPickupBed}
                  onCheckedChange={(checked) => 
                    setFormData({ 
                      ...formData, 
                      hasPickupBed: checked as boolean,
                      bedSize: checked ? formData.bedSize : null
                    })
                  }
                  data-testid="checkbox-has-pickup-bed-dialog"
                />
                <label className="text-sm font-medium">Has Pickup Bed</label>
              </div>
              
              {formData.hasPickupBed && (
                <div>
                  <label className="text-sm font-medium">Bed Size</label>
                  <Select
                    value={formData.bedSize || ""}
                    onValueChange={(value) => setFormData({ ...formData, bedSize: value })}
                  >
                    <SelectTrigger data-testid="select-bed-size-dialog">
                      <SelectValue placeholder="Select bed size" />
                    </SelectTrigger>
                    <SelectContent>
                      {BED_SIZES.map((size) => (
                        <SelectItem key={size.value} value={size.value}>
                          {size.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Trailer Section */}
          <div className="space-y-3 p-3 border rounded-md bg-muted/30">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={formData.hasTrailer}
                onCheckedChange={(checked) => 
                  setFormData({ 
                    ...formData, 
                    hasTrailer: checked as boolean,
                    trailerType: checked ? formData.trailerType : null
                  })
                }
                data-testid="checkbox-has-trailer-dialog"
              />
              <label className="text-sm font-medium">Has Trailer</label>
            </div>
            
            {formData.hasTrailer && (
              <div>
                <label className="text-sm font-medium">Trailer Type</label>
                <Select
                  value={formData.trailerType || ""}
                  onValueChange={(value) => setFormData({ ...formData, trailerType: value })}
                >
                  <SelectTrigger data-testid="select-trailer-type-dialog">
                    <SelectValue placeholder="Select trailer type" />
                  </SelectTrigger>
                  <SelectContent>
                    {TRAILER_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Tow Hitch */}
          <div className="flex items-center gap-2">
            <Checkbox
              checked={formData.hasTowHitch}
              onCheckedChange={(checked) => 
                setFormData({ ...formData, hasTowHitch: checked as boolean })
              }
              data-testid="checkbox-has-tow-hitch-dialog"
            />
            <label className="text-sm font-medium">Has Tow Hitch</label>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
            data-testid="button-cancel-vehicle-dialog"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isLoading || !formData.make || !formData.model || !formData.year || !formData.vehicleType}
            data-testid="button-submit-vehicle-dialog"
          >
            {isLoading ? "Saving..." : (vehicle ? "Update Vehicle" : "Add Vehicle")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

