import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import { Icon, LatLngExpression } from 'leaflet';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { MapPin, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';

import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (Icon.Default.prototype as any)._getIconUrl;
Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const DEFAULT_CENTER: LatLngExpression = [39.8764, -116.9636]; // Nevada center
const DEFAULT_ZOOM = 7;

interface LocationMapPickerProps {
  onLocationSelect: (lat: number | undefined, lng: number | undefined) => void;
  initialLat?: number;
  initialLng?: number;
  label?: string;
  disabled?: boolean;
}

function LocationMarker({ position, setPosition }: { 
  position: LatLngExpression | null; 
  setPosition: (pos: LatLngExpression) => void;
}) {
  useMapEvents({
    click(e) {
      setPosition([e.latlng.lat, e.latlng.lng]);
    },
  });

  return position ? <Marker position={position} /> : null;
}

export function LocationMapPicker({
  onLocationSelect,
  initialLat,
  initialLng,
  label = "Select Location on Map",
  disabled = false,
}: LocationMapPickerProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<LatLngExpression | null>(
    initialLat && initialLng ? [initialLat, initialLng] : null
  );

  useEffect(() => {
    if (initialLat && initialLng) {
      setPosition([initialLat, initialLng]);
    }
  }, [initialLat, initialLng]);

  const handleConfirm = () => {
    if (position && Array.isArray(position)) {
      onLocationSelect(position[0], position[1]);
      setOpen(false);
    }
  };

  const handleClear = () => {
    setPosition(null);
    onLocationSelect(undefined, undefined);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={disabled}
          data-testid="button-open-map-picker"
        >
          <MapPin className="h-4 w-4 mr-2" />
          {position && Array.isArray(position) 
            ? `Location: ${position[0].toFixed(4)}, ${position[1].toFixed(4)}`
            : label
          }
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl p-0 gap-0 overflow-hidden">
        <div className="relative" style={{ height: '600px', width: '100%' }}>
          <MapContainer
            center={position || DEFAULT_CENTER}
            zoom={position ? 10 : DEFAULT_ZOOM}
            style={{ height: '100%', width: '100%' }}
            scrollWheelZoom={true}
            dragging={true}
            zoomControl={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <LocationMarker position={position} setPosition={setPosition} />
          </MapContainer>
          
          {/* Floating action buttons at top */}
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] flex gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleClear}
              disabled={!position}
              className="shadow-lg"
              data-testid="button-clear-location"
            >
              <X className="h-4 w-4 mr-2" />
              Clear
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!position}
              className="shadow-lg"
              data-testid="button-confirm-location"
            >
              Choose Location
            </Button>
          </div>

          {/* Floating instruction text */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000] bg-background/95 backdrop-blur-sm px-4 py-2 rounded-md shadow-lg border">
            <p className="text-sm text-center">
              {position 
                ? "Click 'Choose Location' to confirm your selection"
                : "Click anywhere on the map to drop a pin"
              }
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

