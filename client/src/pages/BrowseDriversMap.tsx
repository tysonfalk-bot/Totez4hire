import { useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Circle, Popup, Polyline, useMap, ZoomControl } from 'react-leaflet';
import { Icon, LatLngExpression, latLngBounds } from 'leaflet';
import { Navbar } from '@/components/Navbar';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MapPin, Navigation, Package, Truck, Wifi, WifiOff, Radio, Share2 } from 'lucide-react';
import { useDriverWatcher } from '@/hooks/useDriverWatcher';
import { DriverFilterPanel, DriverFilterState } from '@/components/DriverFilterPanel';
import { useQuery } from '@tanstack/react-query';
import 'leaflet/dist/leaflet.css';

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
  'new-york': { name: 'New York', center: [42.1657, -74.9481], zoom: 7 },
  'pennsylvania': { name: 'Pennsylvania', center: [41.2033, -77.1945], zoom: 7 },
  'illinois': { name: 'Illinois', center: [40.6331, -89.3985], zoom: 7 },
  'ohio': { name: 'Ohio', center: [40.4173, -82.9071], zoom: 7 },
  'georgia': { name: 'Georgia', center: [32.1656, -82.9001], zoom: 7 },
  'north-carolina': { name: 'North Carolina', center: [35.7596, -79.0193], zoom: 7 },
  'michigan': { name: 'Michigan', center: [44.3148, -85.6024], zoom: 7 },
  'washington': { name: 'Washington', center: [47.7511, -120.7401], zoom: 7 },
  'arizona': { name: 'Arizona', center: [34.0489, -111.0937], zoom: 7 },
  'massachusetts': { name: 'Massachusetts', center: [42.4072, -71.3824], zoom: 8 },
  'colorado': { name: 'Colorado', center: [39.5501, -105.7821], zoom: 7 },
  'oregon': { name: 'Oregon', center: [43.8041, -120.5542], zoom: 7 },
  'utah': { name: 'Utah', center: [39.3210, -111.0937], zoom: 7 },
  'oklahoma': { name: 'Oklahoma', center: [35.4676, -97.5164], zoom: 7 },
  'wisconsin': { name: 'Wisconsin', center: [43.7844, -88.7879], zoom: 7 },
  'minnesota': { name: 'Minnesota', center: [46.7296, -94.6859], zoom: 7 },
  'missouri': { name: 'Missouri', center: [37.9643, -91.8318], zoom: 7 },
  'indiana': { name: 'Indiana', center: [40.2672, -86.1349], zoom: 7 },
  'tennessee': { name: 'Tennessee', center: [35.5175, -86.5804], zoom: 7 },
  'alabama': { name: 'Alabama', center: [32.3182, -86.9023], zoom: 7 },
  'louisiana': { name: 'Louisiana', center: [30.9843, -91.9623], zoom: 7 },
  'kentucky': { name: 'Kentucky', center: [37.8393, -84.2700], zoom: 7 },
  'south-carolina': { name: 'South Carolina', center: [33.8361, -81.1637], zoom: 7 },
  'virginia': { name: 'Virginia', center: [37.4316, -78.6569], zoom: 7 },
  'maryland': { name: 'Maryland', center: [39.0458, -76.6413], zoom: 8 },
  'idaho': { name: 'Idaho', center: [44.0682, -114.7420], zoom: 7 },
  'montana': { name: 'Montana', center: [46.8797, -110.3626], zoom: 6 },
  'wyoming': { name: 'Wyoming', center: [43.0760, -107.2903], zoom: 7 },
  'new-mexico': { name: 'New Mexico', center: [34.5199, -105.8701], zoom: 7 },
  'kansas': { name: 'Kansas', center: [39.0119, -98.4842], zoom: 7 },
  'nebraska': { name: 'Nebraska', center: [41.4925, -99.9018], zoom: 7 },
  'arkansas': { name: 'Arkansas', center: [35.2010, -91.8318], zoom: 7 },
  'iowa': { name: 'Iowa', center: [41.8780, -93.0977], zoom: 7 },
};

interface MapCenterControllerProps {
  drivers: Map<string, any>;
  selectedState: string | null;
}

function MapCenterController({ drivers, selectedState }: MapCenterControllerProps) {
  const map = useMap();
  
  useEffect(() => {
    if (selectedState === 'auto' && drivers.size > 0) {
      const driversArray = Array.from(drivers.values());
      const positions = driversArray.map(d => [d.lat, d.lng] as [number, number]);
      if (positions.length > 0) {
        const bounds = latLngBounds(positions);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 10 });
      }
    } else if (selectedState && selectedState !== 'auto' && US_STATES[selectedState]) {
      const state = US_STATES[selectedState];
      map.setView(state.center, state.zoom);
    }
  }, [selectedState, drivers, map]);
  
  return null;
}

export default function BrowseDriversMap() {
  const [selectedState, setSelectedState] = useState<string>('nevada');
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [filters, setFilters] = useState<DriverFilterState>({
    vehicleTypes: [],
    pickupRadiusRanges: [],
    statuses: [],
    sortBy: 'radius',
    sortOrder: 'asc'
  });
  const driverWatcher = useDriverWatcher({ enabled: true });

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

  // Fetch route geometry from Mapbox for selected routes
  const { data: routeGeometries = {} } = useQuery({
    queryKey: ["/api/routes/geometry", selectedDriverId, driverRoutes],
    queryFn: async () => {
      if (!selectedDriverId || driverRoutes.length === 0) return {};
      
      const geometries: Record<string, [number, number][]> = {};
      
      for (const route of driverRoutes) {
        try {
          const res = await fetch(
            `/api/mapbox/route?startLat=${route.startLat}&startLng=${route.startLng}&endLat=${route.endLat}&endLng=${route.endLng}`,
            { credentials: "include" }
          );
          
          if (res.ok) {
            const data = await res.json();
            if (data.coordinates && Array.isArray(data.coordinates) && data.coordinates.length > 0) {
              // Backend already returns validated [lat, lng] coordinates
              geometries[route.id] = data.coordinates as [number, number][];
            } else {
              // No coordinates returned, use fallback
              geometries[route.id] = [[route.startLat, route.startLng], [route.endLat, route.endLng]];
            }
          } else {
            // API error, use fallback
            geometries[route.id] = [[route.startLat, route.startLng], [route.endLat, route.endLng]];
          }
        } catch (error) {
          console.error('Failed to fetch route geometry:', error);
          // Network/parse error, use fallback
          geometries[route.id] = [[route.startLat, route.startLng], [route.endLat, route.endLng]];
        }
      }
      
      return geometries;
    },
    enabled: !!selectedDriverId && driverRoutes.length > 0,
  });

  const filteredDrivers = useMemo(() => {
    let driversArray = Array.from(driverWatcher.drivers.values());
    
    // Filter by status
    if (filters.statuses.length > 0) {
      driversArray = driversArray.filter(d => 
        filters.statuses.includes(d.status)
      );
    }
    
    // Filter by vehicle type
    if (filters.vehicleTypes.length > 0) {
      driversArray = driversArray.filter(d => 
        d.vehicleType && filters.vehicleTypes.includes(d.vehicleType)
      );
    }
    
    // Filter by pickup radius range
    if (filters.pickupRadiusRanges.length > 0) {
      driversArray = driversArray.filter(d => {
        const radius = d.pickupRadiusMiles;
        return filters.pickupRadiusRanges.some(range => {
          if (range === '0-10') return radius >= 0 && radius <= 10;
          if (range === '10-25') return radius > 10 && radius <= 25;
          if (range === '25-50') return radius > 25 && radius <= 50;
          if (range === '50-plus') return radius > 50;
          return false;
        });
      });
    }
    
    // Sort by pickup radius
    if (filters.sortBy === 'radius') {
      driversArray.sort((a, b) => {
        const comparison = a.pickupRadiusMiles - b.pickupRadiusMiles;
        return filters.sortOrder === 'asc' ? comparison : -comparison;
      });
    }
    
    return driversArray;
  }, [driverWatcher.drivers, filters]);

  const getDriverIcon = (status: string) => {
    const color = status === 'actively_driving' ? '#22c55e' : '#3b82f6';
    const svgIcon = `
      <svg width="32" height="32" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12" r="10" fill="${color}" stroke="white" stroke-width="2"/>
        <path d="M8 12h8M12 8v8" stroke="white" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
    
    return new Icon({
      iconUrl: `data:image/svg+xml;base64,${btoa(svgIcon)}`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16],
    });
  };

  const getCircleColor = (status: string) => {
    return status === 'actively_driving' ? '#22c55e' : '#3b82f6';
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      
      <main id="main-content" tabIndex={-1} className="flex-1 container mx-auto py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Available Drivers</h1>
            <p className="text-muted-foreground mt-1">
              Browse available drivers in real-time
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            {driverWatcher.connected ? (
              <Badge variant="outline" className="gap-1" data-testid="badge-map-connection-status">
                <Wifi className="h-3 w-3" />
                Live Updates
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1" data-testid="badge-map-connection-status">
                <WifiOff className="h-3 w-3" />
                Connecting...
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-1 space-y-4">
            <DriverFilterPanel
              filters={filters}
              onFiltersChange={setFilters}
              totalDrivers={driverWatcher.drivers.size}
              filteredCount={filteredDrivers.length}
            />
            
            <Card>
              <CardContent className="pt-6 space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Zoom to State</label>
                  <Select value={selectedState} onValueChange={setSelectedState}>
                    <SelectTrigger data-testid="select-state-zoom" aria-label="Zoom map to state">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-80">
                      <SelectItem value="auto">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4" />
                          Auto (Fit to Drivers)
                        </div>
                      </SelectItem>
                      {Object.entries(US_STATES).map(([key, state]) => (
                        <SelectItem key={key} value={key}>
                          {state.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="pt-2 space-y-2">
                  <p className="text-sm font-medium">Legend</p>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-4 h-4 rounded-full bg-blue-500"></div>
                      <span>Open for Deliveries</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-4 h-4 rounded-full bg-green-500"></div>
                      <span>Actively Driving</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-4 h-4 rounded-full border-2 border-blue-500 bg-blue-500/20"></div>
                      <span>Pickup Radius</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-8 h-0.5 bg-orange-500"></div>
                      <span>Driver Routes</span>
                    </div>
                    <p className="text-xs text-muted-foreground pl-6">
                      Click driver marker to see routes
                    </p>
                  </div>
                </div>

                {driverWatcher.error && (
                  <div className="pt-4 border-t">
                    <p className="text-xs text-destructive" data-testid="text-map-error">
                      {driverWatcher.error}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="md:col-span-3 overflow-hidden">
            <CardContent className="p-0">
              <div style={{ height: '600px', width: '100%' }} data-testid="map-container">
                <MapContainer
                  center={US_STATES['nevada'].center}
                  zoom={US_STATES['nevada'].zoom}
                  style={{ height: '100%', width: '100%' }}
                  scrollWheelZoom={true}
                  zoomControl={false}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <ZoomControl position="bottomright" />
                  
                  <MapCenterController drivers={driverWatcher.drivers} selectedState={selectedState} />
                  
                  {filteredDrivers.map((driver) => {
                    const isSelected = selectedDriverId === driver.driverProfileId;
                    return (
                      <div key={driver.driverProfileId}>
                        <Circle
                          center={[driver.lat, driver.lng]}
                          radius={driver.pickupRadiusMiles * MILES_TO_METERS}
                          pathOptions={{
                            color: getCircleColor(driver.status),
                            fillColor: getCircleColor(driver.status),
                            fillOpacity: 0.1,
                            weight: isSelected ? 3 : 2,
                          }}
                        />
                        <Marker
                          position={[driver.lat, driver.lng]}
                          title={`Driver, ${driver.status}`}
                          alt={`Driver, ${driver.status}`}
                          icon={getDriverIcon(driver.status)}
                          eventHandlers={{
                            click: () => {
                              // Toggle selection: if already selected, deselect; otherwise select
                              setSelectedDriverId(prev => prev === driver.driverProfileId ? null : driver.driverProfileId);
                            }
                          }}
                        >
                          <Popup>
                            <div className="space-y-2 p-2">
                              <div className="font-semibold flex items-center gap-2">
                                <Truck className="h-4 w-4" />
                                Available Driver
                              </div>
                              <div className="space-y-1 text-sm">
                                <div className="flex items-center gap-2">
                                  <Badge variant={driver.status === 'actively_driving' ? 'default' : 'secondary'}>
                                    {driver.status === 'actively_driving' ? (
                                      <>
                                        <Radio className="h-3 w-3 mr-1" />
                                        Actively Driving
                                      </>
                                    ) : (
                                      <>
                                        <Package className="h-3 w-3 mr-1" />
                                        Open for Deliveries
                                      </>
                                    )}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                  <Share2 className="h-3 w-3" />
                                  <span>Sharing route details</span>
                                </div>
                                {driver.vehicleType && (
                                  <p className="text-muted-foreground">
                                    Vehicle: {driver.vehicleType}
                                  </p>
                                )}
                                <p className="text-muted-foreground">
                                  Pickup radius: {driver.pickupRadiusMiles} miles
                                </p>
                                <p className="text-xs text-muted-foreground mt-2 pt-2 border-t">
                                  {isSelected ? 'Click marker to hide routes' : 'Click marker to show routes'}
                                </p>
                              </div>
                            </div>
                          </Popup>
                        </Marker>
                      </div>
                    );
                  })}

                  {/* Selected driver's routes with road geometry */}
                  {selectedDriverId && driverRoutes.map((route: any) => {
                    const geometry = routeGeometries[route.id] || [[route.startLat, route.startLng], [route.endLat, route.endLng]];
                    
                    return (
                      <div key={route.id}>
                        <Polyline
                          positions={geometry}
                          pathOptions={{ 
                            color: "#f59e0b", 
                            weight: 4, 
                            opacity: 0.8,
                          }}
                        />
                        <Marker position={[route.startLat, route.startLng]}>
                          <Popup>
                            <div className="text-sm">
                              <p className="font-semibold">{route.startLocation}</p>
                              <p className="text-xs text-muted-foreground">Start Point</p>
                            </div>
                          </Popup>
                        </Marker>
                        <Marker position={[route.endLat, route.endLng]}>
                          <Popup>
                            <div className="text-sm">
                              <p className="font-semibold">{route.endLocation}</p>
                              <p className="text-xs text-muted-foreground">Destination</p>
                            </div>
                          </Popup>
                        </Marker>
                      </div>
                    );
                  })}
                </MapContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

