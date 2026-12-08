import { useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Circle, Popup, Polyline, useMap, ZoomControl } from 'react-leaflet';
import { Icon, LatLngExpression, latLngBounds, divIcon } from 'leaflet';
import { Navbar } from '@/components/Navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { MapPin, Navigation, Package, Truck, Eye, EyeOff, Car, X, GripVertical, Flag, Play, List } from 'lucide-react';
import { useDriverWatcher } from '@/hooks/useDriverWatcher';
import { useQuery } from '@tanstack/react-query';
import { ToteDetailDialog } from '@/components/ToteDetailDialog';
import type { Tote } from '@shared/schema';
import 'leaflet/dist/leaflet.css';
import { renderToStaticMarkup } from 'react-dom/server';

// Fix Leaflet default marker icon issue with Vite
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (Icon.Default.prototype as any)._getIconUrl;
Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const MILES_TO_METERS = 1609.34;

interface StateInfo {
  name: string;
  center: LatLngExpression;
  zoom: number;
}

const US_STATES: Record<string, StateInfo> = {
  'all-usa': { name: 'All USA', center: [39.8283, -98.5795], zoom: 5 },
  'nevada': { name: 'Nevada', center: [39.8764, -116.9636], zoom: 7 },
  'california': { name: 'California', center: [36.7783, -119.4179], zoom: 6 },
  'texas': { name: 'Texas', center: [31.9686, -99.9018], zoom: 6 },
  'florida': { name: 'Florida', center: [27.6648, -81.5158], zoom: 7 },
};

// Create custom vehicle icons without circles
function createVehicleIcon(vehicleType: string, color: string) {
  const IconComponent = vehicleType === 'sedan' || vehicleType === 'suv' ? Car : Truck;
  
  const iconHtml = renderToStaticMarkup(
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '32px',
      height: '32px',
    }}>
      <IconComponent 
        style={{ 
          color: color,
          width: '28px',
          height: '28px',
          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))',
        }} 
        strokeWidth={2.5}
      />
    </div>
  );

  return divIcon({
    html: iconHtml,
    className: 'custom-vehicle-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

// Create start icon
const createStartIcon = () => {
  const iconHtml = renderToStaticMarkup(
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '20px',
      height: '20px',
      backgroundColor: '#22c55e',
      borderRadius: '50%',
      border: '2px solid white',
      boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
    }}>
      <Play 
        style={{ 
          color: 'white',
          width: '10px',
          height: '10px',
          marginLeft: '2px',
        }} 
        fill="white"
        strokeWidth={0}
      />
    </div>
  );

  return divIcon({
    html: iconHtml,
    className: 'custom-start-icon',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
};

// Create finish flag icon
const createFinishIcon = () => {
  const iconHtml = renderToStaticMarkup(
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '24px',
      height: '24px',
    }}>
      <Flag 
        style={{ 
          color: '#ef4444',
          width: '22px',
          height: '22px',
          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))',
        }} 
        fill="#ef4444"
        strokeWidth={2}
      />
    </div>
  );

  return divIcon({
    html: iconHtml,
    className: 'custom-finish-icon',
    iconSize: [24, 24],
    iconAnchor: [4, 22],
  });
};

interface MapCenterControllerProps {
  drivers: Map<string, any>;
  totes: Tote[];
  selectedState: string | null;
  showDrivers: boolean;
  showRequests: boolean;
}

function MapCenterController({ drivers, totes, selectedState, showDrivers, showRequests }: MapCenterControllerProps) {
  const map = useMap();
  
  useEffect(() => {
    if (selectedState === 'auto') {
      const positions: [number, number][] = [];
      
      if (showDrivers && drivers.size > 0) {
        const driversArray = Array.from(drivers.values());
        positions.push(...driversArray.map(d => [d.lat, d.lng] as [number, number]));
      }
      
      if (showRequests && totes.length > 0) {
        totes.forEach(tote => {
          if (tote.pickupLat && tote.pickupLng) {
            positions.push([tote.pickupLat, tote.pickupLng]);
          }
          if (tote.dropoffLat && tote.dropoffLng) {
            positions.push([tote.dropoffLat, tote.dropoffLng]);
          }
        });
      }
      
      if (positions.length > 0) {
        const bounds = latLngBounds(positions);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 10 });
      }
    } else if (selectedState && selectedState !== 'auto' && US_STATES[selectedState]) {
      const state = US_STATES[selectedState];
      map.setView(state.center, state.zoom);
    }
  }, [selectedState, drivers, totes, map, showDrivers, showRequests]);
  
  return null;
}

export default function UnifiedMap() {
  const [selectedState, setSelectedState] = useState<string>('nevada');
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedToteId, setSelectedToteId] = useState<string | null>(null);
  const [showDrivers, setShowDrivers] = useState<boolean>(true);
  const [showRequests, setShowRequests] = useState<boolean>(true);
  const [maxDistanceFromRoute, setMaxDistanceFromRoute] = useState<number>(50);
  const [routeDescriptionPosition, setRouteDescriptionPosition] = useState({ top: 100, left: 20 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [toteDetailOpen, setToteDetailOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  const [selectedToteForDetail, setSelectedToteForDetail] = useState<Tote | null>(null);
  
  const driverWatcher = useDriverWatcher({ enabled: true });

  // Fetch delivery requests
  const { data: totes = [] } = useQuery<Tote[]>({
    queryKey: ["/api/totes/search"],
    queryFn: async () => {
      const res = await fetch("/api/totes/search?sortBy=createdAt&sortOrder=desc", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  // Fetch driver routes with road geometry
  const { data: driverRoutes = [] } = useQuery({
    queryKey: ["/api/driver/routes", selectedDriverId],
    queryFn: async () => {
      if (!selectedDriverId) return [];
      const res = await fetch(`/api/driver/routes/${selectedDriverId}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!selectedDriverId,
  });

  // Fetch route geometry from Mapbox for selected driver routes
  const { data: driverRouteGeometries = {} } = useQuery({
    queryKey: ["/api/mapbox/route-geometries", driverRoutes],
    queryFn: async () => {
      if (driverRoutes.length === 0) return {};
      
      const geometries: Record<string, any> = {};
      
      for (const route of driverRoutes) {
        try {
          const res = await fetch(
            `/api/mapbox/directions?startLng=${route.startLng}&startLat=${route.startLat}&endLng=${route.endLng}&endLat=${route.endLat}`,
            { credentials: "include" }
          );
          
          if (res.ok) {
            const data = await res.json();
            if (data.routes && data.routes[0]) {
              geometries[route.id] = data.routes[0].geometry;
            }
          }
        } catch (error) {
          console.error(`Failed to fetch route geometry for route ${route.id}:`, error);
        }
      }
      
      return geometries;
    },
    enabled: driverRoutes.length > 0,
  });

  // Fetch route geometry from Mapbox for selected tote
  const { data: toteRouteGeometry = null } = useQuery({
    queryKey: ["/api/mapbox/tote-route", selectedToteId],
    queryFn: async () => {
      const tote = totes.find(t => t.id === selectedToteId);
      if (!tote || !tote.pickupLat || !tote.pickupLng || !tote.dropoffLat || !tote.dropoffLng) {
        return null;
      }
      
      try {
        const res = await fetch(
          `/api/mapbox/directions?startLng=${tote.pickupLng}&startLat=${tote.pickupLat}&endLng=${tote.dropoffLng}&endLat=${tote.dropoffLat}`,
          { credentials: "include" }
        );
        
        if (res.ok) {
          const data = await res.json();
          if (data.routes && data.routes[0]) {
            return data.routes[0].geometry;
          }
        }
      } catch (error) {
        console.error(`Failed to fetch route geometry for tote ${selectedToteId}:`, error);
      }
      
      return null;
    },
    enabled: !!selectedToteId,
  });

  const drivers = useMemo(() => {
    const map = new Map<string, any>();
    driverWatcher.drivers.forEach((driver) => {
      map.set(driver.driverProfileId, driver);
    });
    return map;
  }, [driverWatcher.drivers]);

  const selectedDriver = selectedDriverId ? drivers.get(selectedDriverId) : null;
  const selectedTote = selectedToteId ? totes.find(t => t.id === selectedToteId) : null;

  const defaultCenter: LatLngExpression = selectedState && US_STATES[selectedState]
    ? US_STATES[selectedState].center
    : [39.8764, -116.9636];

  const defaultZoom = selectedState && US_STATES[selectedState]
    ? US_STATES[selectedState].zoom
    : 7;

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - routeDescriptionPosition.left, y: e.clientY - routeDescriptionPosition.top });
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (isDragging) {
      setRouteDescriptionPosition({
        left: e.clientX - dragStart.x,
        top: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, dragStart]);

  return (
    <div className="flex flex-col h-screen">
      <Navbar />
      
      <main id="main-content" tabIndex={-1} className="flex-1 relative overflow-hidden">
        <h1 className="sr-only">Delivery requests and drivers map</h1>
        {/* Always-visible toggle filters */}
        <Card className="absolute top-4 left-4 z-[1000] shadow-lg max-w-[calc(100vw-2rem)]">
          <Button
            variant="ghost"
            size="sm"
            className="md:hidden m-2"
            aria-expanded={filtersOpen}
            aria-controls="map-filters"
            onClick={() => setFiltersOpen((o) => !o)}
            data-testid="button-toggle-filters"
          >
            {filtersOpen ? "Hide filters" : "Filters"}
          </Button>
          <CardContent id="map-filters" className={`p-4 space-y-3 ${filtersOpen ? "" : "hidden"} md:block`}>
            <div className="flex items-center space-x-3">
              <Switch
                id="show-drivers"
                checked={showDrivers}
                onCheckedChange={setShowDrivers}
                data-testid="toggle-drivers"
              />
              <Label htmlFor="show-drivers" className="flex items-center gap-2 cursor-pointer">
                <Truck className="h-4 w-4" />
                Show Drivers
              </Label>
            </div>
            
            <div className="flex items-center space-x-3">
              <Switch
                id="show-requests"
                checked={showRequests}
                onCheckedChange={setShowRequests}
                data-testid="toggle-requests"
              />
              <Label htmlFor="show-requests" className="flex items-center gap-2 cursor-pointer">
                <Package className="h-4 w-4" />
                Show Requests
              </Label>
            </div>

            <div className="pt-2 border-t">
              <Label htmlFor="state-select" className="text-xs text-muted-foreground mb-2 block">
                View Region
              </Label>
              <Select value={selectedState} onValueChange={setSelectedState}>
                <SelectTrigger id="state-select" className="w-full" data-testid="select-state">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto-fit All</SelectItem>
                  {Object.entries(US_STATES).map(([key, state]) => (
                    <SelectItem key={key} value={key}>
                      {state.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="pt-2 border-t">
              <Label htmlFor="max-route-distance" className="text-xs text-muted-foreground mb-2 block">
                Max Distance from Route (mi)
              </Label>
              <Input
                id="max-route-distance"
                type="number"
                value={maxDistanceFromRoute}
                onChange={(e) => setMaxDistanceFromRoute(Number(e.target.value))}
                min={0}
                max={200}
                className="w-full"
                data-testid="input-max-route-distance"
              />
            </div>
          </CardContent>
        </Card>

        {/* Stats panel */}
        {(showDrivers || showRequests) && (
          <Card className="absolute top-4 right-4 z-[1000] shadow-lg">
            <CardContent className="p-2 md:p-4 space-y-2">
              {showDrivers && (
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{drivers.size} Drivers</span>
                </div>
              )}
              {showRequests && (
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{totes.length} Requests</span>
                </div>
              )}
              {showRequests && (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full mt-1"
                  aria-expanded={listOpen}
                  aria-controls="tote-list-panel"
                  onClick={() => setListOpen((o) => !o)}
                  data-testid="button-toggle-list"
                >
                  <List className="h-4 w-4 mr-2" aria-hidden="true" />
                  {listOpen ? "Hide list" : "Show as list"}
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Accessible list alternative to the map */}
        {showRequests && listOpen && (
          <Card
            id="tote-list-panel"
            className="absolute right-4 top-44 bottom-20 z-[1000] w-[min(380px,calc(100vw-2rem))] shadow-lg flex flex-col"
          >
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-base"><h2>Open requests ({totes.length})</h2></CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 overflow-y-auto flex-1">
              {totes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No open requests right now.</p>
              ) : (
                <ul className="space-y-2">
                  {totes.map((t) => (
                    <li key={t.id} className="border rounded-md p-3">
                      <p className="font-medium">{t.itemDescription}</p>
                      <p className="text-sm text-muted-foreground">
                        {t.pickupCity} to {t.dropoffCity}
                        {t.paymentAmount ? ` · $${Number(t.paymentAmount).toFixed(2)}` : ""}
                      </p>
                      <div className="flex gap-2 mt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => { setSelectedToteForDetail(t); setToteDetailOpen(true); }}
                          aria-label={`View details: ${t.itemDescription}`}
                        >
                          Details
                        </Button>
                        {t.pickupLat != null && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedToteId(t.id)}
                            aria-label={`Show route on map: ${t.itemDescription}`}
                          >
                            Show on map
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        {/* Route Description - Draggable */}
        {(selectedDriver || selectedTote) && (
          <Card 
            className="absolute z-[1000] shadow-lg cursor-move select-none"
            style={{ 
              top: `${routeDescriptionPosition.top}px`, 
              left: `${routeDescriptionPosition.left}px`,
              maxWidth: '320px',
            }}
          >
            <CardHeader className="p-3 pb-2 cursor-move" onMouseDown={handleMouseDown}>
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground" />
                  {selectedDriver ? 'Driver Route' : 'Delivery Route'}
                </CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => {
                    setSelectedDriverId(null);
                    setSelectedToteId(null);
                  }}
                  data-testid="button-close-route-description"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0">
              {selectedDriver && (
                <div className="space-y-1 text-sm">
                  <div><strong>Driver:</strong> {selectedDriver.firstName || 'Unknown'}</div>
                  <div><strong>Vehicle:</strong> {selectedDriver.vehicleType || 'Unknown'}</div>
                  <div><strong>Status:</strong> <Badge variant="secondary">{selectedDriver.status?.replace('_', ' ')}</Badge></div>
                  <div><strong>Routes:</strong> {driverRoutes.length}</div>
                </div>
              )}
              {selectedTote && (
                <div className="space-y-1 text-sm">
                  <div><strong>Item:</strong> {selectedTote.itemDescription}</div>
                  <div><strong>From:</strong> {selectedTote.pickupCity}</div>
                  <div><strong>To:</strong> {selectedTote.dropoffCity}</div>
                  {selectedTote.paymentAmount && (
                    <div><strong>Payment:</strong> ${selectedTote.paymentAmount}</div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <MapContainer
          center={defaultCenter}
          zoom={defaultZoom}
          style={{ height: '100%', width: '100%' }}
          zoomControl={false}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          <ZoomControl position="bottomright" />
          
          <MapCenterController
            drivers={drivers}
            totes={totes}
            selectedState={selectedState}
            showDrivers={showDrivers}
            showRequests={showRequests}
          />

          {/* Driver pickup radius circles and markers */}
          {showDrivers && Array.from(drivers.values()).map((driver) => {
            const isSelected = driver.driverProfileId === selectedDriverId;
            const statusColors = {
              actively_driving: '#22c55e',
              open_for_deliveries: '#3b82f6',
              offline: '#6b7280',
            };
            const color = statusColors[driver.status as keyof typeof statusColors] || statusColors.offline;

            return (
              <div key={driver.driverProfileId}>
                {/* Pickup radius circle */}
                <Circle
                  center={[driver.lat, driver.lng]}
                  radius={driver.pickupRadiusMiles * MILES_TO_METERS}
                  pathOptions={{
                    color: color,
                    fillColor: color,
                    fillOpacity: isSelected ? 0.15 : 0.08,
                    weight: isSelected ? 2 : 1,
                    opacity: isSelected ? 0.6 : 0.3,
                  }}
                />
                {/* Vehicle marker without circle */}
                <Marker
                  position={[driver.lat, driver.lng]}
                  title={`Driver (${driver.vehicleType || 'vehicle'}): show route`}
                  alt={`Driver (${driver.vehicleType || 'vehicle'})`}
                  icon={createVehicleIcon(driver.vehicleType || 'truck', color)}
                  eventHandlers={{
                    click: () => {
                      setSelectedDriverId(isSelected ? null : driver.driverProfileId);
                      setSelectedToteId(null);
                    },
                  }}
                >
                  <Popup>
                    <div className="text-sm" data-testid={`popup-driver-${driver.driverProfileId}`}>
                      <div className="font-semibold mb-1">
                        {driver.firstName || 'Driver'} {driver.vehicleType ? `(${driver.vehicleType})` : ''}
                      </div>
                      <div className="text-muted-foreground">
                        Status: <Badge variant="secondary">{driver.status.replace('_', ' ')}</Badge>
                      </div>
                      <div className="text-muted-foreground">
                        Pickup Radius: {driver.pickupRadiusMiles} mi
                      </div>
                    </div>
                  </Popup>
                </Marker>
              </div>
            );
          })}

          {/* Driver routes - orange polylines with start/finish markers */}
          {showDrivers && selectedDriverId && driverRoutes.map((route: any) => {
            const geometry = driverRouteGeometries[route.id];
            
            if (geometry && geometry.coordinates) {
              const positions: LatLngExpression[] = geometry.coordinates.map((coord: [number, number]) => [
                coord[1],
                coord[0],
              ]);

              const startPos: LatLngExpression = [route.startLat, route.startLng];
              const endPos: LatLngExpression = [route.endLat, route.endLng];

              return (
                <div key={route.id}>
                  {/* Route polyline */}
                  <Polyline
                    positions={positions}
                    pathOptions={{
                      color: '#f59e0b',
                      weight: 4,
                      opacity: 0.8,
                    }}
                  />
                  {/* Start marker */}
                  <Marker
                    position={startPos}
                    icon={createStartIcon()}
                  />
                  {/* Finish marker */}
                  <Marker
                    position={endPos}
                    icon={createFinishIcon()}
                  />
                </div>
              );
            }

            return null;
          })}

          {/* Request markers with selection circle */}
          {showRequests && totes.map((tote) => {
            const isSelected = tote.id === selectedToteId;
            
            return (
              <div key={tote.id}>
                {tote.pickupLat && tote.pickupLng && (
                  <>
                    {/* Transparent selection circle for selected tote */}
                    {isSelected && (
                      <Circle
                        center={[tote.pickupLat, tote.pickupLng]}
                        radius={200}
                        pathOptions={{
                          color: '#22c55e',
                          fillColor: 'transparent',
                          fillOpacity: 0,
                          weight: 3,
                          opacity: 0.8,
                        }}
                      />
                    )}
                    <Marker
                      position={[tote.pickupLat, tote.pickupLng]}
                      title={`Request: ${tote.itemDescription}`}
                      alt={`Request: ${tote.itemDescription}`}
                      eventHandlers={{
                        click: () => {
                          setSelectedToteId(tote.id);
                          setSelectedDriverId(null);
                          setSelectedToteForDetail(tote);
                          setToteDetailOpen(true);
                        },
                      }}
                    >
                      <Popup>
                        <div className="text-sm" data-testid={`popup-tote-${tote.id}`}>
                          <div className="font-semibold mb-1">{tote.itemDescription}</div>
                          <div className="text-muted-foreground">
                            From: {tote.pickupCity}
                          </div>
                          {tote.dropoffCity && (
                            <div className="text-muted-foreground">
                              To: {tote.dropoffCity}
                            </div>
                          )}
                          {tote.paymentAmount && (
                            <div className="text-muted-foreground">
                              Payment: ${tote.paymentAmount}
                            </div>
                          )}
                        </div>
                      </Popup>
                    </Marker>
                  </>
                )}
              </div>
            );
          })}

          {/* Request routes - neon cyan-blue with white outline */}
          {showRequests && selectedToteId && toteRouteGeometry && toteRouteGeometry.coordinates && (
            <>
              {/* White outline */}
              <Polyline
                positions={toteRouteGeometry.coordinates.map((coord: [number, number]) => [coord[1], coord[0]])}
                pathOptions={{
                  color: '#ffffff',
                  weight: 6,
                  opacity: 0.9,
                }}
              />
              {/* Neon cyan-blue line */}
              <Polyline
                positions={toteRouteGeometry.coordinates.map((coord: [number, number]) => [coord[1], coord[0]])}
                pathOptions={{
                  color: '#00d4ff',
                  weight: 4,
                  opacity: 1,
                }}
              />
            </>
          )}
        </MapContainer>
      </main>

      {/* Tote Detail Dialog */}
      <ToteDetailDialog
        open={toteDetailOpen}
        onOpenChange={(open) => {
          setToteDetailOpen(open);
          if (!open) {
            setSelectedToteForDetail(null);
          }
        }}
        tote={selectedToteForDetail}
        routeGeometry={toteRouteGeometry}
      />
    </div>
  );
}

