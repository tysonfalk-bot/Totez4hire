import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DriverIdCheck, needsIdCheck } from "@/components/DriverIdCheck";
import { DriverMatches } from "@/components/DriverMatches";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  MapPin, Navigation, Clock, Package, DollarSign, Bell, Settings, 
  User, Edit2, Save, X, TrendingUp, Award, History as HistoryIcon,
  CheckCircle2, XCircle, Upload, Truck, Home, AlertTriangle, Camera,
  Radio, Wifi, WifiOff, MapPinned, LogOut, User as UserIcon, MessageSquare
} from "lucide-react";
import { useState, useEffect } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "wouter";
import { Navbar } from "@/components/Navbar";
import { TermsAcceptanceCheckbox } from "@/components/TermsAcceptanceCheckbox";
import { VehicleFormDialog } from "@/components/VehicleFormDialog";
import { DisputeDialog } from "@/components/DisputeDialog";
import { ChatDialog } from "@/components/ChatDialog";
import { DeliveryVerificationDialog } from "@/components/DeliveryVerificationDialog";
import { useDriverPresence } from "@/hooks/useDriverPresence";
import { useGpsTracking } from "@/hooks/useGpsTracking";
import type { DriverProfile, DriverRoute, DeliveryHistory as HistoryType, DriverVehicle } from "@shared/schema";

interface NearbyPickup {
  id: string;
  requesterId: string;
  requesterName: string | null;
  requesterEmail: string | null;
  requesterPhone: string | null;
  pickupLocation: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLocation: string;
  dropoffLat: number;
  dropoffLng: number;
  itemDescription: string;
  itemSize: string;
  urgency: string;
  paymentAmount: number | null;
  status: string | null;
  driverId: string | null;
  createdAt: Date | null;
  distanceFromRoute: number;
  behindYou: boolean;
  detourMiles?: number;
  detourMinutes?: number;
  detourType?: string;
  routeStart?: string;
  routeEnd?: string;
}

export default function DriverDashboard() {
  const { user } = useAuth();
  const [chatTote, setChatTote] = useState<{ id: string; recipientId: string; recipientName: string; description?: string } | null>(null);
  const { toast } = useToast();
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [notificationRadius, setNotificationRadius] = useState([50]);
  
  // Profile edit form state
  const [editedProfile, setEditedProfile] = useState<Partial<DriverProfile>>({});
  
  // Terms acceptance dialog state
  const [confirmingPickupId, setConfirmingPickupId] = useState<string | null>(null);
  const [deliveryTermsAccepted, setDeliveryTermsAccepted] = useState(false);
  
  // Route settings dialog state
  const [routeSettingsOpen, setRouteSettingsOpen] = useState(false);
  const [newRouteStart, setNewRouteStart] = useState("");
  const [newRouteEnd, setNewRouteEnd] = useState("");
  
  // Vehicle dialog state
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<DriverVehicle | null>(null);
  
  // Dispute dialog state
  const [disputingDelivery, setDisputingDelivery] = useState<{ toteId: string; description: string } | null>(null);
  
  // Delivery verification dialog state
  const [verifyingToteId, setVerifyingToteId] = useState<string | null>(null);
  const [isVerificationOpen, setIsVerificationOpen] = useState(false);
  
  // Fetch driver profile
  const { data: driverProfile } = useQuery<DriverProfile>({
    queryKey: [`/api/driver/profile/${user?.id}`],
    enabled: !!user?.id,
  });

  // Fetch active routes
  const { data: routes } = useQuery<DriverRoute[]>({
    queryKey: [`/api/driver/${driverProfile?.id}/routes`],
    enabled: !!driverProfile?.id,
  });

  // Fetch nearby pickups
  const { data: nearbyPickups = [], isLoading: isLoadingPickups } = useQuery<NearbyPickup[]>({
    queryKey: [`/api/driver/${driverProfile?.id}/nearby-pickups`],
    enabled: !!driverProfile?.id,
    refetchInterval: 30000,
  });

  // Separate available pickups from active deliveries
  const availablePickups = nearbyPickups.filter(p => p.status === "open" || p.status === "posted" || !p.driverId);
  const { data: activeDeliveries = [] } = useQuery<NearbyPickup[]>({
    queryKey: [`/api/driver/${driverProfile?.id}/active`],
    enabled: !!driverProfile?.id,
    refetchInterval: 30000,
  });

  // Fetch delivery history
  const { data: deliveryHistory = [] } = useQuery<HistoryType[]>({
    queryKey: [`/api/driver/${driverProfile?.id}/history`],
    enabled: !!driverProfile?.id,
  });

  // Fetch driver vehicles
  const { data: vehicles = [] } = useQuery<DriverVehicle[]>({
    queryKey: [`/api/driver/${driverProfile?.id}/vehicles`],
    enabled: !!driverProfile?.id,
  });

  // Driver presence WebSocket connection
  const driverPresence = useDriverPresence({
    driverProfileId: driverProfile?.id,
    enabled: !!driverProfile?.id,
  });

  // GPS tracking hook
  const gpsTracking = useGpsTracking({
    enabled: driverPresence.status === 'actively_driving' && driverPresence.connected,
    highAccuracy: true,
    onLocationUpdate: (position) => {
      driverPresence.updateLocation(
        position.lat,
        position.lng,
        position.heading,
        position.speed,
        position.accuracy
      );
    },
  });

  // Pickup radius state (local until user confirms)
  const [localPickupRadius, setLocalPickupRadius] = useState(25);

  // Initialize edited profile when profile loads
  useEffect(() => {
    if (driverProfile) {
      setEditedProfile(driverProfile);
      setNotificationRadius([driverProfile.notificationRadius || 50]);
      if (driverProfile.defaultPickupRadiusMiles) {
        setLocalPickupRadius(driverProfile.defaultPickupRadiusMiles);
      }
    }
  }, [driverProfile]);

  // Sync localPickupRadius with WebSocket state when it changes from server
  useEffect(() => {
    if (driverPresence.pickupRadiusMiles !== localPickupRadius) {
      setLocalPickupRadius(driverPresence.pickupRadiusMiles);
    }
  }, [driverPresence.pickupRadiusMiles]);

  // Update profile mutation
  const updateProfileMutation = useMutation({
    mutationFn: async (data: Partial<DriverProfile>) => {
      if (!driverProfile?.id) return;
      return apiRequest('PATCH', `/api/driver/profile/${driverProfile.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
      toast({
        title: "Profile updated",
        description: "Your driver profile has been updated successfully",
      });
      setIsEditingProfile(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update notification radius mutation
  const updateRadiusMutation = useMutation({
    mutationFn: async (radius: number) => {
      if (!driverProfile?.id) return;
      return apiRequest('PATCH', `/api/driver/profile/${driverProfile.id}`, { notificationRadius: radius });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/nearby-pickups`] }); queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/active`] }); queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/history`] });
      toast({
        title: "Notification radius updated",
        description: `You'll now be notified of pickups within ${notificationRadius[0]} miles`,
      });
    },
  });

  // Accept pickup mutation
  const acceptPickupMutation = useMutation({
    mutationFn: async (pickupId: string) => {
      return apiRequest('POST', `/api/delivery/request/${pickupId}/accept`, { driverId: driverProfile?.id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/nearby-pickups`] }); queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/active`] }); queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/history`] });
      toast({
        title: "Pickup accepted",
        description: "The requester will be notified",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Add route mutation
  const addRouteMutation = useMutation({
    mutationFn: async (routeText: string) => {
      if (!driverProfile?.id) return;
      const currentRoutes = driverProfile.regularRoutes || [];
      return apiRequest('PATCH', `/api/driver/profile/${driverProfile.id}`, {
        regularRoutes: [...currentRoutes, routeText]
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
      toast({
        title: "Route added",
        description: "Your regular route has been saved",
      });
      setNewRouteStart("");
      setNewRouteEnd("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete route mutation
  const deleteRouteMutation = useMutation({
    mutationFn: async (routeIndex: number) => {
      if (!driverProfile?.id) return;
      const currentRoutes = driverProfile.regularRoutes || [];
      const updatedRoutes = currentRoutes.filter((_, index) => index !== routeIndex);
      return apiRequest('PATCH', `/api/driver/profile/${driverProfile.id}`, {
        regularRoutes: updatedRoutes
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
      toast({
        title: "Route deleted",
        description: "Your regular route has been removed",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Decline pickup mutation
  const declinePickupMutation = useMutation({
    mutationFn: async (pickupId: string) => {
      return apiRequest('POST', `/api/delivery/request/${pickupId}/decline`, {});
    },
    onSuccess: () => {
      toast({
        title: "Pickup declined",
        description: "This request will remain available for other drivers",
      });
    },
  });

  // Vehicle management mutations - shared options helper
  const invalidateVehicleQueries = () => {
    queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/vehicles`] });
    queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
  };

  const createVehicleMutation = useMutation({
    mutationFn: async (vehicleData: any) => {
      if (!driverProfile?.id) return;
      return apiRequest('POST', `/api/driver/${driverProfile.id}/vehicles`, vehicleData);
    },
    onSuccess: () => {
      invalidateVehicleQueries();
      toast({
        title: "Vehicle added",
        description: "Your new vehicle has been added successfully",
      });
      setVehicleDialogOpen(false);
      setEditingVehicle(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateVehicleMutation = useMutation({
    mutationFn: async ({ vehicleId, data }: { vehicleId: string; data: any }) => {
      return apiRequest('PATCH', `/api/driver/vehicles/${vehicleId}`, data);
    },
    onSuccess: () => {
      invalidateVehicleQueries();
      toast({
        title: "Vehicle updated",
        description: "Your vehicle has been updated successfully",
      });
      setVehicleDialogOpen(false);
      setEditingVehicle(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteVehicleMutation = useMutation({
    mutationFn: async (vehicleId: string) => {
      return apiRequest('DELETE', `/api/driver/vehicles/${vehicleId}`, {});
    },
    onSuccess: () => {
      invalidateVehicleQueries();
      toast({
        title: "Vehicle removed",
        description: "The vehicle has been removed from your profile",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const setPrimaryVehicleMutation = useMutation({
    mutationFn: async (vehicleId: string) => {
      return apiRequest('PATCH', `/api/driver/vehicles/${vehicleId}/set-primary`, {});
    },
    onSuccess: () => {
      invalidateVehicleQueries();
      toast({
        title: "Primary vehicle updated",
        description: "Your primary vehicle has been updated",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleRadiusChange = (value: number[]) => {
    setNotificationRadius(value);
  };

  const handleRadiusCommit = () => {
    updateRadiusMutation.mutate(notificationRadius[0]);
  };

  const handleSaveProfile = () => {
    updateProfileMutation.mutate(editedProfile);
  };

  const handleCancelEdit = () => {
    setEditedProfile(driverProfile || {});
    setIsEditingProfile(false);
  };

  const handleAddRoute = () => {
    if (!newRouteStart.trim() || !newRouteEnd.trim()) return;
    const routeText = `${newRouteStart.trim()} to ${newRouteEnd.trim()}`;
    addRouteMutation.mutate(routeText);
  };

  const handleDeleteRoute = (routeIndex: number) => {
    deleteRouteMutation.mutate(routeIndex);
  };

  // Vehicle dialog handlers
  const handleAddVehicle = () => {
    setEditingVehicle(null);
    setVehicleDialogOpen(true);
  };

  const handleEditVehicle = (vehicle: DriverVehicle) => {
    setEditingVehicle(vehicle);
    setVehicleDialogOpen(true);
  };

  const handleVehicleSubmit = (data: any) => {
    const vehicleData = {
      ...data,
      year: typeof data.year === 'string' ? parseInt(data.year) : data.year,
    };

    if (editingVehicle) {
      updateVehicleMutation.mutate({ vehicleId: editingVehicle.id, data: vehicleData });
    } else {
      createVehicleMutation.mutate(vehicleData);
    }
  };

  const handleRemoveVehicle = (vehicleId: string) => {
    if (confirm("Are you sure you want to remove this vehicle?")) {
      deleteVehicleMutation.mutate(vehicleId);
    }
  };

  const handleSetPrimaryVehicle = (vehicleId: string) => {
    setPrimaryVehicleMutation.mutate(vehicleId);
  };

  const activeRoute = routes?.[0];

  const getUrgencyColor = (urgency: string) => {
    switch (urgency) {
      case "urgent":
        return "destructive";
      case "same-day":
        return "default";
      default:
        return "secondary";
    }
  };

  const getDetourTypeInfo = (type?: string) => {
    switch (type) {
      case "on-route":
        return { label: "On Route", color: "text-green-800 dark:text-green-200", bgColor: "bg-green-50 dark:bg-green-950" };
      case "slight-detour":
        return { label: "Slight Detour", color: "text-blue-800 dark:text-blue-200", bgColor: "bg-blue-50 dark:bg-blue-950" };
      case "major-detour":
        return { label: "Major Detour", color: "text-orange-800 dark:text-orange-200", bgColor: "bg-orange-50 dark:bg-orange-950" };
      default:
        return { label: "Near Route", color: "text-muted-foreground", bgColor: "bg-muted" };
    }
  };

  const formatDepartureTime = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleString('en-US', { 
      weekday: 'short', 
      month: 'short', 
      day: 'numeric',
      hour: 'numeric', 
      minute: '2-digit'
    });
  };

  // Calculate stats from delivery history
  const stats = {
    totalDeliveries: deliveryHistory.filter(h => !h.cancelled).length,
    totalCancellations: deliveryHistory.filter(h => h.cancelled).length,
    totalEarnings: deliveryHistory.filter(h => !h.cancelled).reduce((sum, h) => sum + h.earnings, 0),
    totalMiles: deliveryHistory.reduce((sum, h) => sum + h.miles, 0),
    totalMinutes: deliveryHistory.reduce((sum, h) => sum + h.minutes, 0),
    avgRating: deliveryHistory.filter(h => h.rating).length > 0
      ? deliveryHistory.filter(h => h.rating).reduce((sum, h) => sum + (h.rating || 0), 0) / deliveryHistory.filter(h => h.rating).length
      : 0,
  };

  if (!driverProfile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading driver profile...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-3xl font-bold">Driver Dashboard</h1>
            <div className="flex items-center gap-2">
              <Link href="/">
                <Button variant="outline" size="sm" data-testid="button-home">
                  <Home className="h-4 w-4 mr-2" />
                  Home
                </Button>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2" data-testid="button-account-menu">
                    <Avatar className="h-6 w-6">
                      <AvatarFallback className="text-xs">
                        {user?.firstName?.[0] || user?.email?.[0] || <UserIcon className="h-3 w-3" />}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden sm:inline">Account</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium">{user?.firstName || user?.email}</p>
                      <p className="text-xs text-muted-foreground">{user?.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/" className="cursor-pointer" data-testid="menu-item-home">
                      <Home className="h-4 w-4 mr-2" />
                      Home
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/request" className="cursor-pointer" data-testid="menu-item-request">
                      <Package className="h-4 w-4 mr-2" />
                      Request Delivery
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive focus:text-destructive"
                    onClick={async () => { await fetch("/api/auth/logout", { method: "POST", credentials: "include" }); window.location.href = "/"; }}
                    data-testid="menu-item-logout"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <p className="text-muted-foreground">
            Manage your profile, routes, and delivery opportunities
          </p>
        </div>

        {driverProfile && needsIdCheck(driverProfile) && <DriverIdCheck profile={driverProfile} />}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Sidebar: Current Route & Settings */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Current Route</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeRoute ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="bg-primary/10 p-2 rounded-md">
                        <Navigation className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">From</p>
                        <p className="font-medium">{activeRoute.startLocation}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="bg-chart-2/10 p-2 rounded-md">
                        <MapPin className="h-4 w-4 text-chart-2" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">To</p>
                        <p className="font-medium">{activeRoute.endLocation}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="bg-chart-3/10 p-2 rounded-md">
                        <Clock className="h-4 w-4 text-chart-3" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">Departure</p>
                        <p className="font-medium">{formatDepartureTime(activeRoute.departureAt as any)}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No active route</p>
                )}

                <Separator />

                {/* Notification Settings */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-muted-foreground" />
                    <h3 className="font-semibold text-sm">Notification Radius</h3>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        Get notified of pickups within:
                      </span>
                      <span className="text-sm font-medium">
                        {notificationRadius[0]} miles
                      </span>
                    </div>
                    <Slider
                      value={notificationRadius}
                      onValueChange={handleRadiusChange}
                      onValueCommit={handleRadiusCommit}
                      min={10}
                      max={100}
                      step={5}
                      aria-label="Notification radius in miles"
                      data-testid="slider-notification-radius"
                    />
                    <p className="text-xs text-muted-foreground">
                      Includes pickups ahead or behind your route
                    </p>
                  </div>
                </div>

                <Button 
                  className="w-full" 
                  variant="outline" 
                  data-testid="button-route-settings"
                  onClick={() => setRouteSettingsOpen(true)}
                >
                  <Settings className="h-4 w-4 mr-2" />
                  Route Settings
                </Button>
              </CardContent>
            </Card>

            {/* Quick Stats Card */}
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Quick Stats
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Deliveries</span>
                  <span className="font-bold">{stats.totalDeliveries}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Earnings</span>
                  <span className="font-bold text-chart-2">${stats.totalEarnings.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Avg Rating</span>
                  <span className="font-bold flex items-center gap-1">
                    <Award className="h-3 w-3 text-chart-3" />
                    {stats.avgRating > 0 ? stats.avgRating.toFixed(1) : 'N/A'}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Content: Tabs */}
          <div className="lg:col-span-2 order-1 lg:order-2">
            <Tabs defaultValue="matches" className="space-y-4">
              <TabsList className="grid w-full grid-cols-3 sm:grid-cols-5 h-auto">
                <TabsTrigger value="matches" data-testid="tab-matches">
                  Matches
                </TabsTrigger>
                <TabsTrigger value="pickups" data-testid="tab-pickups">
                  Available ({availablePickups.length})
                </TabsTrigger>
                <TabsTrigger value="active" data-testid="tab-active-deliveries">
                  <Truck className="h-4 w-4 mr-2" />
                  Active ({activeDeliveries.length})
                </TabsTrigger>
                <TabsTrigger value="profile" data-testid="tab-profile">
                  <User className="h-4 w-4 mr-2" />
                  Profile
                </TabsTrigger>
                <TabsTrigger value="history" data-testid="tab-history">
                  <HistoryIcon className="h-4 w-4 mr-2" />
                  History
                </TabsTrigger>
              </TabsList>

              <TabsContent value="matches" className="space-y-4">
                {driverProfile?.id ? (
                  <DriverMatches profileId={driverProfile.id} />
                ) : (
                  <p className="text-sm text-muted-foreground">Loading your profile…</p>
                )}
              </TabsContent>

              {/* Pickups Tab */}
              <TabsContent value="pickups" className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold mb-1">
                    Nearby Pickup Opportunities ({nearbyPickups.length})
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Pickups within {notificationRadius[0]} miles of your route
                  </p>
                </div>

                {isLoadingPickups ? (
                  <p className="text-sm text-muted-foreground">Loading nearby pickups...</p>
                ) : nearbyPickups.length === 0 ? (
                  <Card>
                    <CardContent className="p-6 text-center">
                      <p className="text-muted-foreground">No pickup requests within your notification radius</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {nearbyPickups.map((pickup) => (
                      <Card key={pickup.id} className="hover-elevate" data-testid={`card-pickup-${pickup.id}`}>
                        <CardContent className="p-6">
                          <div className="space-y-4">
                            {/* Header */}
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3 flex-1">
                                <Avatar className="h-10 w-10">
                                  <AvatarFallback>
                                    {pickup.requesterName 
                                      ? pickup.requesterName.substring(0, 2).toUpperCase()
                                      : pickup.requesterId?.substring(0, 2).toUpperCase() || 'AN'}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                  <p className="font-semibold">
                                    {pickup.requesterName || 'Anonymous Requester'}
                                  </p>
                                  <p className="text-sm text-muted-foreground truncate">
                                    {pickup.itemDescription}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-lg font-bold text-chart-2">
                                  ${pickup.paymentAmount || 'TBD'}
                                </p>
                                <Badge variant={getUrgencyColor(pickup.urgency)} className="mt-1">
                                  {pickup.urgency}
                                </Badge>
                              </div>
                            </div>

                            {/* Route Info */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="flex items-start gap-2">
                                <MapPin className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs text-muted-foreground">Pickup</p>
                                  <p className="font-medium text-sm">{pickup.pickupLocation}</p>
                                </div>
                              </div>
                              <div className="flex items-start gap-2">
                                <MapPin className="h-4 w-4 text-chart-2 mt-0.5 flex-shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs text-muted-foreground">Dropoff</p>
                                  <p className="font-medium text-sm">{pickup.dropoffLocation}</p>
                                </div>
                              </div>
                            </div>

                            {/* Distance & Detour Info */}
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline" className="gap-1">
                                  <Navigation className="h-3 w-3" />
                                  {pickup.distanceFromRoute} miles {pickup.behindYou ? "behind" : "ahead"}
                                </Badge>
                                <Badge variant="outline" className="gap-1">
                                  <Package className="h-3 w-3" />
                                  {pickup.itemSize}
                                </Badge>
                                {pickup.detourType && (
                                  <Badge 
                                    className={`gap-1 ${getDetourTypeInfo(pickup.detourType).bgColor} ${getDetourTypeInfo(pickup.detourType).color} border-0`}
                                  >
                                    {getDetourTypeInfo(pickup.detourType).label}
                                  </Badge>
                                )}
                              </div>
                              
                              {pickup.detourMiles !== undefined && pickup.detourMinutes !== undefined && (
                                <div className="flex items-center gap-4 text-sm bg-muted/50 p-3 rounded-md">
                                  <div className="flex items-center gap-1.5">
                                    <Navigation className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span className="font-medium">+{pickup.detourMiles} mi</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span className="font-medium">+{pickup.detourMinutes} min</span>
                                  </div>
                                  <p className="text-xs text-muted-foreground ml-auto">
                                    {pickup.detourType === "on-route" 
                                      ? "Minimal detour - right on your way!" 
                                      : pickup.detourType === "slight-detour"
                                      ? "Small detour from your main route"
                                      : "Significant detour required"}
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-2">
                              <Button 
                                className="flex-1" 
                                data-testid={`button-accept-${pickup.id}`}
                                onClick={() => {
                                  setConfirmingPickupId(pickup.id);
                                  setDeliveryTermsAccepted(false);
                                }}
                                disabled={acceptPickupMutation.isPending}
                              >
                                Accept Pickup
                              </Button>
                              <Button 
                                variant="outline" 
                                className="flex-1" 
                                data-testid={`button-decline-${pickup.id}`}
                                onClick={() => declinePickupMutation.mutate(pickup.id)}
                                disabled={declinePickupMutation.isPending}
                              >
                                Decline
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Active Deliveries Tab */}
              <TabsContent value="active" className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold mb-1">
                    Active Deliveries ({activeDeliveries.length})
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Deliveries you've accepted and are currently delivering
                  </p>
                </div>

                {activeDeliveries.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <Truck className="h-16 w-16 text-muted-foreground mb-4 opacity-50" />
                      <p className="text-muted-foreground text-center">
                        No active deliveries at the moment.
                        <br />
                        <span className="text-sm">Accept pickups to see them here</span>
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {activeDeliveries.map((delivery) => (
                      <Card key={delivery.id} data-testid={`card-active-delivery-${delivery.id}`}>
                        <CardContent className="p-6 space-y-4">
                          {/* Delivery Header */}
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <Package className="h-5 w-5 text-primary flex-shrink-0" />
                                <p className="font-semibold text-lg">{delivery.itemDescription}</p>
                              </div>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Badge variant="outline">{delivery.itemSize}</Badge>
                                <Badge variant={getUrgencyColor(delivery.urgency)}>
                                  {delivery.urgency}
                                </Badge>
                              </div>
                            </div>
                            {delivery.paymentAmount && (
                              <div className="text-right">
                                <p className="text-sm text-muted-foreground">Payment</p>
                                <p className="text-2xl font-bold text-primary">
                                  ${delivery.paymentAmount.toFixed(2)}
                                </p>
                              </div>
                            )}
                          </div>

                          <Separator />

                          {/* Route Information */}
                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <MapPin className="h-5 w-5 text-chart-1 mt-0.5 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-muted-foreground">Pickup</p>
                                <p className="font-medium">{delivery.pickupLocation}</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              <MapPin className="h-5 w-5 text-chart-2 mt-0.5 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-muted-foreground">Dropoff</p>
                                <p className="font-medium">{delivery.dropoffLocation}</p>
                              </div>
                            </div>
                          </div>

                          {/* Status and Actions */}
                          <div className="flex flex-wrap items-center gap-3 pt-2">
                            <Badge variant="secondary" className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {delivery.status}
                            </Badge>
                            {(delivery as any).requesterId && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="ml-auto"
                                onClick={() => setChatTote({ id: delivery.id, recipientId: (delivery as any).requesterId, recipientName: (delivery as any).requesterFirstName || "Requester", description: delivery.itemDescription })}
                                data-testid={`button-message-requester-${delivery.id}`}
                              >
                                <MessageSquare className="h-4 w-4 mr-2" aria-hidden="true" />
                                Message requester
                              </Button>
                            )}
                            {delivery.status === "accepted" && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  try {
                                    await apiRequest("PATCH", `/api/delivery/request/${delivery.id}`, { status: "picked_up" });
                                    queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfile?.id}/active`] });
                                    toast({ title: "Marked as picked up" });
                                  } catch (e: any) {
                                    toast({ title: "Couldn't update", description: e.message, variant: "destructive" });
                                  }
                                }}
                                data-testid={`button-picked-up-${delivery.id}`}
                              >
                                <Package className="h-4 w-4 mr-2" aria-hidden="true" />
                                Picked up
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => {
                                setVerifyingToteId(delivery.id);
                                setIsVerificationOpen(true);
                              }}
                              data-testid={`button-verify-delivery-${delivery.id}`}
                            >
                              <Camera className="h-4 w-4 mr-2" />
                              Verify Delivery
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Profile Tab */}
              <TabsContent value="profile" className="space-y-4">
                {/* Driver Availability & GPS Controls */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Availability & Tracking</CardTitle>
                        <CardDescription>Control your driver status and GPS location sharing</CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        {driverPresence.connected ? (
                          <Badge variant="outline" className="gap-1" data-testid="badge-connection-status">
                            <Wifi className="h-3 w-3" />
                            Connected
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1" data-testid="badge-connection-status">
                            <WifiOff className="h-3 w-3" />
                            Offline
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Status Selection */}
                    <div className="space-y-3">
                      <Label>Driver Status</Label>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <Button
                          variant={driverPresence.status === 'offline' ? 'default' : 'outline'}
                          className="justify-start"
                          onClick={() => driverPresence.updateStatus('offline')}
                          disabled={!driverPresence.connected}
                          data-testid="button-status-offline"
                        >
                          <Radio className="h-4 w-4 mr-2" />
                          Offline
                        </Button>
                        <Button
                          variant={driverPresence.status === 'open_for_deliveries' ? 'default' : 'outline'}
                          className="justify-start"
                          onClick={() => driverPresence.updateStatus('open_for_deliveries', localPickupRadius)}
                          disabled={!driverPresence.connected}
                          data-testid="button-status-open-deliveries"
                        >
                          <Package className="h-4 w-4 mr-2" />
                          Open for Deliveries
                        </Button>
                        <Button
                          variant={driverPresence.status === 'actively_driving' ? 'default' : 'outline'}
                          className="justify-start"
                          onClick={() => {
                            if (gpsTracking.permission !== 'granted') {
                              gpsTracking.requestPermission().then(() => {
                                driverPresence.updateStatus('actively_driving', localPickupRadius);
                              }).catch(() => {
                                toast({
                                  title: "GPS Permission Required",
                                  description: "Please enable GPS to use actively driving mode",
                                  variant: "destructive",
                                });
                              });
                            } else {
                              driverPresence.updateStatus('actively_driving', localPickupRadius);
                            }
                          }}
                          disabled={!driverPresence.connected}
                          data-testid="button-status-actively-driving"
                        >
                          <Navigation className="h-4 w-4 mr-2" />
                          Actively Driving
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {driverPresence.status === 'offline' && "You won't receive pickup notifications"}
                        {driverPresence.status === 'open_for_deliveries' && "Available for pickups within your radius"}
                        {driverPresence.status === 'actively_driving' && "Sharing live GPS location with requesters"}
                      </p>
                    </div>

                    <Separator />

                    {/* Pickup Radius Slider */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label>Pickup Radius</Label>
                        <span className="text-sm font-semibold" data-testid="text-pickup-radius">
                          {localPickupRadius} miles
                        </span>
                      </div>
                      <Slider
                        aria-label="Pickup radius in miles"
                        value={[localPickupRadius]}
                        onValueChange={(value) => {
                          setLocalPickupRadius(value[0]);
                          if (driverPresence.status !== 'offline') {
                            driverPresence.updateStatus(driverPresence.status, value[0]);
                          }
                        }}
                        min={5}
                        max={100}
                        step={5}
                        disabled={!driverPresence.connected}
                        data-testid="slider-pickup-radius"
                      />
                      <p className="text-xs text-muted-foreground">
                        Requesters within {localPickupRadius} miles can see your availability
                      </p>
                    </div>

                    <Separator />

                    {/* GPS Status & Controls */}
                    <div className="space-y-3">
                      <Label>GPS Location Tracking</Label>
                      <div className="flex flex-wrap items-center gap-3">
                        <Badge 
                          variant={gpsTracking.permission === 'granted' ? 'default' : 'outline'}
                          className="gap-1"
                          data-testid="badge-gps-permission"
                        >
                          <MapPinned className="h-3 w-3" />
                          {gpsTracking.permission === 'granted' && 'Permission Granted'}
                          {gpsTracking.permission === 'denied' && 'Permission Denied'}
                          {gpsTracking.permission === 'prompt' && 'Not Requested'}
                          {gpsTracking.permission === 'unsupported' && 'Not Supported'}
                        </Badge>
                        {gpsTracking.tracking && (
                          <Badge variant="default" className="gap-1" data-testid="badge-gps-tracking">
                            <Radio className="h-3 w-3 animate-pulse" />
                            Tracking Active
                          </Badge>
                        )}
                        {gpsTracking.position && (
                          <Badge variant="outline" data-testid="badge-gps-accuracy">
                            Accuracy: ±{gpsTracking.position.accuracy?.toFixed(0)}m
                          </Badge>
                        )}
                      </div>
                      {gpsTracking.permission !== 'granted' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            gpsTracking.requestPermission().catch((err) => {
                              toast({
                                title: "GPS Permission Denied",
                                description: err.message || "Please enable GPS in your browser settings",
                                variant: "destructive",
                              });
                            });
                          }}
                          data-testid="button-request-gps"
                        >
                          <MapPinned className="h-4 w-4 mr-2" />
                          Enable GPS Tracking
                        </Button>
                      )}
                      {gpsTracking.error && (
                        <p className="text-xs text-destructive" data-testid="text-gps-error">
                          {gpsTracking.error}
                        </p>
                      )}
                      {driverPresence.error && (
                        <p className="text-xs text-destructive" data-testid="text-presence-error">
                          Connection error: {driverPresence.error}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        GPS is automatically enabled when you select "Actively Driving" mode
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Driver Profile</CardTitle>
                        <CardDescription>Manage your driver information and preferences</CardDescription>
                      </div>
                      {!isEditingProfile ? (
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => setIsEditingProfile(true)}
                          data-testid="button-edit-profile"
                        >
                          <Edit2 className="h-4 w-4 mr-2" />
                          Edit
                        </Button>
                      ) : (
                        <div className="flex gap-2">
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={handleCancelEdit}
                            data-testid="button-cancel-edit"
                          >
                            <X className="h-4 w-4 mr-2" />
                            Cancel
                          </Button>
                          <Button 
                            size="sm"
                            onClick={handleSaveProfile}
                            disabled={updateProfileMutation.isPending}
                            data-testid="button-save-profile"
                          >
                            <Save className="h-4 w-4 mr-2" />
                            {updateProfileMutation.isPending ? 'Saving...' : 'Save'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Basic Info */}
                    <div className="space-y-4">
                      <h3 className="font-semibold text-sm text-muted-foreground">BASIC INFORMATION</h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Home City</Label>
                          {isEditingProfile ? (
                            <Input
                              value={editedProfile.homeCity || ''}
                              onChange={(e) => setEditedProfile({...editedProfile, homeCity: e.target.value})}
                              placeholder="e.g., Chicago, IL"
                              data-testid="input-edit-home-city"
                            />
                          ) : (
                            <p className="text-sm">{driverProfile.homeCity || 'Not specified'}</p>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label>Route Frequency</Label>
                          {isEditingProfile ? (
                            <Select
                              value={editedProfile.routeFrequency || ''}
                              onValueChange={(value) => setEditedProfile({...editedProfile, routeFrequency: value as any})}
                            >
                              <SelectTrigger data-testid="select-edit-route-frequency">
                                <SelectValue placeholder="Select frequency" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="multiple_per_week">Multiple times per week</SelectItem>
                                <SelectItem value="weekly">Weekly</SelectItem>
                                <SelectItem value="few_per_month">A few times per month</SelectItem>
                                <SelectItem value="monthly">Monthly</SelectItem>
                                <SelectItem value="few_per_year">A few times per year</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <p className="text-sm capitalize">{driverProfile.routeFrequency?.replace(/_/g, ' ') || 'Not specified'}</p>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label>Route Flexibility</Label>
                          {isEditingProfile ? (
                            <Select
                              value={editedProfile.routeFlexibility || ''}
                              onValueChange={(value) => setEditedProfile({...editedProfile, routeFlexibility: value as any})}
                            >
                              <SelectTrigger data-testid="select-edit-route-flexibility">
                                <SelectValue placeholder="Select flexibility" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="set_schedule">Set Schedule</SelectItem>
                                <SelectItem value="few_days_notice">Few Days Notice</SelectItem>
                                <SelectItem value="varies">Varies</SelectItem>
                                <SelectItem value="spontaneous">Spontaneous</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <p className="text-sm capitalize">{driverProfile.routeFlexibility?.replace(/_/g, ' ') || 'Not specified'}</p>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label>Driving Purpose</Label>
                          {isEditingProfile ? (
                            <Input
                              value={Array.isArray(editedProfile.drivingPurpose) ? editedProfile.drivingPurpose.join(', ') : editedProfile.drivingPurpose || ''}
                              onChange={(e) => setEditedProfile({...editedProfile, drivingPurpose: e.target.value.split(',').map(s => s.trim()).filter(Boolean) as any})}
                              placeholder="e.g., Work commute, Errands"
                              data-testid="input-edit-driving-purpose"
                            />
                          ) : (
                            <p className="text-sm">{Array.isArray(driverProfile.drivingPurpose) ? driverProfile.drivingPurpose.join(', ') : driverProfile.drivingPurpose || 'Not specified'}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <Separator />

                    {/* Vehicles */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-sm text-muted-foreground">MY VEHICLES</h3>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleAddVehicle}
                          data-testid="button-add-vehicle-dashboard"
                        >
                          <Truck className="h-4 w-4 mr-2" />
                          Add Vehicle
                        </Button>
                      </div>

                      {vehicles.length > 0 ? (
                        <div className="grid gap-3">
                          {vehicles.map((vehicle, index) => (
                            <Card
                              key={vehicle.id}
                              className={vehicle.isPrimary ? "border-primary" : ""}
                              data-testid={`vehicle-card-dashboard-${index}`}
                            >
                              <CardContent className="p-4">
                                <div className="flex items-start justify-between gap-4">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h4 className="font-semibold">
                                        {vehicle.year} {vehicle.make} {vehicle.model}
                                      </h4>
                                      {vehicle.isPrimary && (
                                        <Badge variant="default" data-testid={`badge-primary-dashboard-${index}`}>
                                          Primary
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap gap-2 mt-2">
                                      <Badge variant="secondary" className="capitalize">
                                        {vehicle.vehicleType}
                                      </Badge>
                                      {vehicle.hasPickupBed && (
                                        <Badge variant="outline">
                                          {vehicle.bedSize === 'short' && 'Short Bed'}
                                          {vehicle.bedSize === 'standard' && 'Standard Bed'}
                                          {vehicle.bedSize === 'long' && 'Long Bed'}
                                          {!vehicle.bedSize && 'Pickup Bed'}
                                        </Badge>
                                      )}
                                      {vehicle.hasTrailer && (
                                        <Badge variant="outline">
                                          {vehicle.trailerType === 'utility' && 'Utility Trailer'}
                                          {vehicle.trailerType === 'enclosed' && 'Enclosed Trailer'}
                                          {vehicle.trailerType === 'flatbed' && 'Flatbed Trailer'}
                                          {vehicle.trailerType === 'other' && 'Trailer'}
                                          {!vehicle.trailerType && 'Trailer'}
                                        </Badge>
                                      )}
                                      {vehicle.hasTowHitch && (
                                        <Badge variant="outline">Tow Hitch</Badge>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex gap-2 flex-shrink-0">
                                    {!vehicle.isPrimary && vehicles.length > 1 && (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleSetPrimaryVehicle(vehicle.id)}
                                        data-testid={`button-set-primary-dashboard-${index}`}
                                      >
                                        Set Primary
                                      </Button>
                                    )}
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleEditVehicle(vehicle)}
                                      data-testid={`button-edit-vehicle-dashboard-${index}`}
                                    >
                                      <Edit2 className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleRemoveVehicle(vehicle.id)}
                                      data-testid={`button-remove-vehicle-dashboard-${index}`}
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">No vehicles added yet. Click "Add Vehicle" to get started.</p>
                      )}
                    </div>

                    <Separator />

                    {/* Delivery Preferences */}
                    <div className="space-y-4">
                      <h3 className="font-semibold text-sm text-muted-foreground">DELIVERY PREFERENCES</h3>
                      <div className="space-y-2">
                        <Label>Items Willing to Deliver</Label>
                        <div className="flex flex-wrap gap-2">
                          {driverProfile.deliveryPreferences && driverProfile.deliveryPreferences.length > 0 ? (
                            driverProfile.deliveryPreferences.map((pref, index) => (
                              <Badge key={index} variant="secondary">{pref}</Badge>
                            ))
                          ) : (
                            <p className="text-sm text-muted-foreground">Not specified</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isEditingProfile ? (
                          <div className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              id="willingToShop"
                              checked={editedProfile.willingToShop || false}
                              onChange={(e) => setEditedProfile({...editedProfile, willingToShop: e.target.checked})}
                              className="h-4 w-4 rounded border-gray-300"
                              data-testid="checkbox-edit-willing-shop"
                            />
                            <Label htmlFor="willingToShop" className="cursor-pointer">
                              Willing to Shop for Items
                            </Label>
                          </div>
                        ) : (
                          <>
                            <CheckCircle2 className={`h-4 w-4 ${driverProfile.willingToShop ? 'text-chart-2' : 'text-muted-foreground'}`} />
                            <Label>Willing to Shop for Items</Label>
                            <span className="text-sm text-muted-foreground">
                              {driverProfile.willingToShop ? 'Yes' : 'No'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <Separator />

                    {/* Driver's License Verification */}
                    <div className="space-y-4">
                      <h3 className="font-semibold text-sm text-muted-foreground">VERIFICATION</h3>
                      <div className="rounded-lg border bg-muted/50 p-4">
                        <div className="flex items-start gap-3">
                          <Upload className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                          <div className="flex-1">
                            <h4 className="font-semibold mb-1">Driver's License Photo</h4>
                            <p className="text-sm text-muted-foreground mb-3">
                              {driverProfile.licenseVerified 
                                ? 'Your license has been uploaded and verified.' 
                                : 'Upload a photo of your driver\'s license to increase trust with requesters. You\'ll verify your identity before accepting deliveries.'}
                            </p>
                            <div className="flex items-center gap-2">
                              <Button 
                                type="button" 
                                variant={driverProfile.licenseVerified ? "outline" : "default"}
                                size="sm" 
                                disabled 
                                data-testid="button-upload-license"
                              >
                                <Upload className="h-4 w-4 mr-2" />
                                {driverProfile.licenseVerified ? 'Re-upload License (Coming Soon)' : 'Upload License (Coming Soon)'}
                              </Button>
                              {driverProfile.licenseVerified && (
                                <Badge variant="secondary" className="gap-1">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Verified
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <Separator />

                    {/* Payment Methods */}
                    <div className="space-y-4">
                      <h3 className="font-semibold text-sm text-muted-foreground">PAYMENT METHODS</h3>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label>Venmo</Label>
                          {isEditingProfile ? (
                            <Input
                              value={editedProfile.venmoHandle || ''}
                              onChange={(e) => setEditedProfile({...editedProfile, venmoHandle: e.target.value})}
                              placeholder="@username"
                              data-testid="input-edit-venmo"
                            />
                          ) : (
                            <p className="text-sm">{driverProfile.venmoHandle || 'Not set'}</p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label>Zelle</Label>
                          {isEditingProfile ? (
                            <Input
                              value={editedProfile.zelleHandle || ''}
                              onChange={(e) => setEditedProfile({...editedProfile, zelleHandle: e.target.value})}
                              placeholder="email or phone"
                              data-testid="input-edit-zelle"
                            />
                          ) : (
                            <p className="text-sm">{driverProfile.zelleHandle || 'Not set'}</p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label>Cash App</Label>
                          {isEditingProfile ? (
                            <Input
                              value={editedProfile.cashAppHandle || ''}
                              onChange={(e) => setEditedProfile({...editedProfile, cashAppHandle: e.target.value})}
                              placeholder="$cashtag"
                              data-testid="input-edit-cashapp"
                            />
                          ) : (
                            <p className="text-sm">{driverProfile.cashAppHandle || 'Not set'}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* History Tab */}
              <TabsContent value="history" className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Total Deliveries</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-2xl font-bold">{stats.totalDeliveries}</p>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Total Earnings</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-2xl font-bold text-chart-2">${stats.totalEarnings.toFixed(2)}</p>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Miles Driven</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-2xl font-bold">{Math.round(stats.totalMiles)} mi</p>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Avg Rating</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-2xl font-bold flex items-center gap-2">
                        {stats.avgRating > 0 ? stats.avgRating.toFixed(1) : 'N/A'}
                        <Award className="h-5 w-5 text-chart-3" />
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Delivery History</CardTitle>
                    <CardDescription>Your recent delivery activity</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {deliveryHistory.length === 0 ? (
                      <p className="text-center text-muted-foreground py-8">No delivery history yet</p>
                    ) : (
                      <div className="space-y-4">
                        {deliveryHistory.slice(0, 10).map((history) => (
                          <div 
                            key={history.id} 
                            className="flex items-center justify-between p-4 border rounded-md hover-elevate"
                            data-testid={`history-item-${history.id}`}
                          >
                            <div className="flex items-center gap-4 flex-1">
                              <div className={`p-2 rounded-md ${history.cancelled ? 'bg-destructive/10' : 'bg-chart-2/10'}`}>
                                {history.cancelled ? (
                                  <XCircle className="h-5 w-5 text-destructive" />
                                ) : (
                                  <CheckCircle2 className="h-5 w-5 text-chart-2" />
                                )}
                              </div>
                              <div className="flex-1">
                                <p className="font-medium">
                                  {history.cancelled ? 'Cancelled' : 'Completed'}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {history.miles.toFixed(1)} mi · {history.minutes} min
                                  {history.rating && (
                                    <span className="ml-2">
                                      · {history.rating} ⭐
                                    </span>
                                  )}
                                </p>
                                {history.cancellationReason && (
                                  <p className="text-xs text-destructive mt-1">
                                    Reason: {history.cancellationReason}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <p className={`font-bold ${history.cancelled ? 'text-muted-foreground' : 'text-chart-2'}`}>
                                  ${history.earnings.toFixed(2)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {history.completedAt ? new Date(history.completedAt).toLocaleDateString() : 'N/A'}
                                </p>
                              </div>
                              {!history.cancelled && history.toteId && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setDisputingDelivery({ 
                                    toteId: history.toteId, 
                                    description: `Delivery ${history.miles.toFixed(1)} mi`
                                  })}
                                  data-testid={`button-dispute-${history.id}`}
                                >
                                  <AlertTriangle className="h-4 w-4 mr-2" />
                                  Report Issue
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>

      {/* Terms Acceptance Confirmation Dialog */}
      <Dialog open={!!confirmingPickupId} onOpenChange={(open) => {
        if (!open) {
          setConfirmingPickupId(null);
          setDeliveryTermsAccepted(false);
        }
      }}>
        <DialogContent data-testid="dialog-confirm-delivery">
          <DialogHeader>
            <DialogTitle>Accept Delivery Request</DialogTitle>
            <DialogDescription>
              Before accepting this delivery, please review and accept our Terms & Conditions.
            </DialogDescription>
          </DialogHeader>
          
          {user?.id && (
            <div className="py-4">
              <TermsAcceptanceCheckbox
                userId={user.id}
                userType="driver"
                context="delivery_acceptance"
                deliveryRequestId={confirmingPickupId || undefined}
                checked={deliveryTermsAccepted}
                onCheckedChange={setDeliveryTermsAccepted}
              />
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmingPickupId(null);
                setDeliveryTermsAccepted(false);
              }}
              data-testid="button-cancel-accept"
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (confirmingPickupId) {
                  acceptPickupMutation.mutate(confirmingPickupId);
                  setConfirmingPickupId(null);
                  setDeliveryTermsAccepted(false);
                }
              }}
              disabled={!deliveryTermsAccepted || acceptPickupMutation.isPending}
              data-testid="button-confirm-accept"
            >
              {acceptPickupMutation.isPending ? 'Accepting...' : 'Confirm & Accept'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dispute Dialog */}
      {disputingDelivery && (
        <DisputeDialog
          toteId={disputingDelivery.toteId}
          toteDescription={disputingDelivery.description}
          open={!!disputingDelivery}
          onOpenChange={(open) => !open && setDisputingDelivery(null)}
        />
      )}

      {/* Route Settings Dialog */}
      <Dialog open={routeSettingsOpen} onOpenChange={setRouteSettingsOpen}>
        <DialogContent data-testid="dialog-route-settings" className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Regular Routes</DialogTitle>
            <DialogDescription>
              Manage your regular driving routes to get matched with delivery requests along your way.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Display current routes */}
            {driverProfile?.regularRoutes && driverProfile.regularRoutes.length > 0 ? (
              <div className="space-y-2">
                <Label>Your Regular Routes</Label>
                <div className="space-y-2">
                  {driverProfile.regularRoutes.map((route, index) => (
                    <div 
                      key={index}
                      className="flex items-center gap-2 p-3 border rounded-md bg-muted/50"
                      data-testid={`route-item-${index}`}
                    >
                      <Navigation className="h-4 w-4 text-primary flex-shrink-0" />
                      <span className="text-sm flex-1">{route}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteRoute(index)}
                        data-testid={`button-delete-route-${index}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                <Navigation className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No regular routes added yet</p>
              </div>
            )}

            {/* Add new route form */}
            <div className="space-y-3 pt-4 border-t">
              <Label>Add Regular Route</Label>
              <p className="text-xs text-muted-foreground">
                Add routes you regularly drive to get matched with delivery requests along your way
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="From (e.g., Reno, NV)"
                  value={newRouteStart}
                  onChange={(e) => setNewRouteStart(e.target.value)}
                  data-testid="input-route-start"
                />
                <Input
                  placeholder="To (e.g., Las Vegas, NV)"
                  value={newRouteEnd}
                  onChange={(e) => setNewRouteEnd(e.target.value)}
                  data-testid="input-route-end"
                />
              </div>
              <Button
                onClick={handleAddRoute}
                disabled={!newRouteStart.trim() || !newRouteEnd.trim() || addRouteMutation.isPending}
                className="w-full"
                data-testid="button-add-route"
              >
                {addRouteMutation.isPending ? 'Adding...' : 'Add Route'}
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button 
              onClick={() => {
                setRouteSettingsOpen(false);
                setNewRouteStart("");
                setNewRouteEnd("");
              }}
              data-testid="button-close-route-settings"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {chatTote && (
        <ChatDialog
          open={!!chatTote}
          onOpenChange={(o) => { if (!o) setChatTote(null); }}
          toteId={chatTote.id}
          recipientId={chatTote.recipientId}
          recipientName={chatTote.recipientName}
          toteDescription={chatTote.description}
        />
      )}

      {/* Vehicle Form Dialog */}
      <VehicleFormDialog
        open={vehicleDialogOpen}
        onOpenChange={setVehicleDialogOpen}
        vehicle={editingVehicle}
        onSubmit={handleVehicleSubmit}
        isLoading={createVehicleMutation.isPending || updateVehicleMutation.isPending}
      />

      {/* Delivery Verification Dialog */}
      {verifyingToteId && (
        <DeliveryVerificationDialog
          open={isVerificationOpen}
          onOpenChange={(open) => {
            setIsVerificationOpen(open);
            if (!open) {
              setVerifyingToteId(null);
            }
          }}
          toteId={verifyingToteId}
          driverProfileId={driverProfile?.id}
        />
      )}
    </div>
  );
}

