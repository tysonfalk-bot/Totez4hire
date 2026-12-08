import { useEffect, useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { insertDriverProfileSchema } from "@shared/schema";
import { z } from "zod";
import { Navbar } from "@/components/Navbar";
import { TermsAcceptanceCheckbox } from "@/components/TermsAcceptanceCheckbox";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  Truck, DollarSign, MapPin, Package, Upload, 
  ArrowRight, ArrowLeft, CheckCircle2 
} from "lucide-react";

const driverFormSchema = insertDriverProfileSchema.omit({ userId: true }).extend({
  notificationRadius: z.coerce.number().int().min(10).max(100),
});

type DriverFormValues = z.infer<typeof driverFormSchema>;

const DELIVERY_TYPES = [
  "Groceries",
  "Personal Items",
  "Medicine",
  "Hardware/Tools",
  "Pet Supplies",
  "Documents",
  "Small Furniture",
  "Other"
];

const MOTIVATION_OPTIONS = [
  { value: "help_pay_gas", label: "Help pay for gas/travel costs" },
  { value: "help_neighbors", label: "Help neighbors and my community" },
  { value: "just_checking_out", label: "Just checking this out" },
  { value: "build_community", label: "Build community connections" },
  { value: "earn_extra_income", label: "Earn extra income" },
];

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
  { value: "other", label: "Other Trailer" },
];

export default function DriverOnboarding() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [currentStep, setCurrentStep] = useState(1);
  const [routeInput, setRouteInput] = useState("");
  const [routes, setRoutes] = useState<string[]>([]);
  const [selectedDeliveryTypes, setSelectedDeliveryTypes] = useState<string[]>([]);
  const [selectedMotivations, setSelectedMotivations] = useState<string[]>([]);
  const [motivationOther, setMotivationOther] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  
  // Vehicle management state
  const [vehicles, setVehicles] = useState<Array<{
    make: string;
    model: string;
    year: number | string;
    vehicleType: string;
    hasPickupBed: boolean;
    bedSize: string | null;
    hasTrailer: boolean;
    trailerType: string | null;
    hasTowHitch: boolean;
    isPrimary: boolean;
  }>>([]);
  const [currentVehicle, setCurrentVehicle] = useState({
    make: "",
    model: "",
    year: "",
    vehicleType: "",
    hasPickupBed: false,
    bedSize: null as string | null,
    hasTrailer: false,
    trailerType: null as string | null,
    hasTowHitch: false,
  });
  const [editingVehicleIndex, setEditingVehicleIndex] = useState<number | null>(null);

  const { data: existingProfile } = useQuery({
    queryKey: [`/api/driver/profile/${user?.id}`],
    enabled: !!user?.id,
  });

  const form = useForm<DriverFormValues>({
    resolver: zodResolver(driverFormSchema),
    defaultValues: {
      vehicleInfo: "",
      phoneNumber: "",
      profilePhotoUrl: "",
      licensePhotoFrontUrl: "",
      licensePhotoBackUrl: "",
      verificationPhotoUrl: "",
      insuranceAcknowledged: false,
      motivations: null,
      motivationOther: null,
      notificationRadius: 50,
      stripeConnectedAccountId: null,
      venmoHandle: null,
      zelleHandle: null,
      cashAppHandle: null,
      homeCity: null,
      routePatternType: null,
      regularRoutes: [],
      routeFrequency: null,
      routeFlexibility: null,
      drivingPurpose: null,
      geographicScope: null,
      deliveryPreferences: [],
      willingToShop: false,
      licensePhotoUrl: null,
    },
  });

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      window.location.href = "/login?next=/driver/register";
    }
  }, [isAuthenticated, isLoading]);

  useEffect(() => {
    if (existingProfile) {
      toast({
        title: "Already a Driver",
        description: "You already have a driver profile.",
      });
      setLocation("/driver/dashboard");
    }
  }, [existingProfile, toast, setLocation]);

  const createProfileMutation = useMutation({
    mutationFn: async (data: DriverFormValues) => {
      // Defensive validation: Ensure exactly one primary vehicle
      const primaryCount = vehicles.filter(v => v.isPrimary).length;
      if (primaryCount !== 1) {
        throw new Error(`Expected exactly 1 primary vehicle, but found ${primaryCount}. Please contact support.`);
      }
      
      const profileData = {
        ...data,
        userId: user?.id,
        venmoHandle: data.venmoHandle || null,
        zelleHandle: data.zelleHandle || null,
        cashAppHandle: data.cashAppHandle || null,
        regularRoutes: routes.length > 0 ? routes : null,
        deliveryPreferences: selectedDeliveryTypes.length > 0 ? selectedDeliveryTypes : null,
        motivations: selectedMotivations.length > 0 ? selectedMotivations : null,
        motivationOther: motivationOther.trim() || null,
      };
      
      // Call atomic onboarding endpoint with profile + vehicles
      return await apiRequest("POST", "/api/driver/onboarding", {
        profile: profileData,
        vehicles: vehicles,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${user?.id}`] });
      toast({
        title: "Welcome, Driver!",
        description: "Your driver profile has been created successfully!",
      });
      setLocation("/driver/dashboard");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addRoute = () => {
    if (routeInput.trim() && !routes.includes(routeInput.trim())) {
      setRoutes([...routes, routeInput.trim()]);
      setRouteInput("");
    }
  };

  const removeRoute = (route: string) => {
    setRoutes(routes.filter(r => r !== route));
  };

  const toggleDeliveryType = (type: string) => {
    setSelectedDeliveryTypes(prev =>
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  const toggleMotivation = (value: string) => {
    setSelectedMotivations(prev =>
      prev.includes(value) ? prev.filter(m => m !== value) : [...prev, value]
    );
  };

  const addOrUpdateVehicle = () => {
    if (!currentVehicle.make || !currentVehicle.model || !currentVehicle.year || !currentVehicle.vehicleType) {
      toast({
        title: "Missing Vehicle Information",
        description: "Please fill in make, model, year, and vehicle type",
        variant: "destructive",
      });
      return;
    }

    const vehicleToAdd = {
      ...currentVehicle,
      year: typeof currentVehicle.year === 'string' ? parseInt(currentVehicle.year) : currentVehicle.year,
      isPrimary: false, // Will be set below based on context
    };

    if (editingVehicleIndex !== null) {
      // EDITING: Preserve the existing isPrimary flag
      const updated = [...vehicles];
      vehicleToAdd.isPrimary = vehicles[editingVehicleIndex].isPrimary;
      updated[editingVehicleIndex] = vehicleToAdd;
      setVehicles(updated);
    } else {
      // ADDING: Set as primary only if this is the first vehicle
      if (vehicles.length === 0) {
        vehicleToAdd.isPrimary = true;
      }
      setVehicles([...vehicles, vehicleToAdd]);
    }

    setCurrentVehicle({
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
    setEditingVehicleIndex(null);
  };

  const editVehicle = (index: number) => {
    setCurrentVehicle({
      ...vehicles[index],
      year: vehicles[index].year.toString(),
    });
    setEditingVehicleIndex(index);
  };

  const removeVehicle = (index: number) => {
    const updated = vehicles.filter((_, i) => i !== index);
    // If removing primary vehicle and there are others, make first one primary
    if (vehicles[index].isPrimary && updated.length > 0) {
      updated[0].isPrimary = true;
    }
    setVehicles(updated);
  };

  const setPrimaryVehicle = (index: number) => {
    const updated = vehicles.map((v, i) => ({
      ...v,
      isPrimary: i === index,
    }));
    setVehicles(updated);
  };

  const handleNext = () => {
    if (currentStep === 1) {
      const step1Fields = ['homeCity', 'routePatternType', 'geographicScope'];
      const isValid = step1Fields.every(field => {
        const value = form.getValues(field as keyof DriverFormValues);
        return value !== null && value !== undefined && value !== '';
      });
      
      if (!isValid) {
        toast({
          title: "Missing Information",
          description: "Please fill in all required fields",
          variant: "destructive",
        });
        return;
      }
    }
    
    if (currentStep === 2) {
      if (selectedDeliveryTypes.length === 0) {
        toast({
          title: "Select Delivery Preferences",
          description: "Please select at least one item type you're willing to deliver",
          variant: "destructive",
        });
        return;
      }
    }
    
    if (currentStep === 3) {
      if (vehicles.length === 0) {
        toast({
          title: "Add at Least One Vehicle",
          description: "Please add at least one vehicle to continue",
          variant: "destructive",
        });
        return;
      }
    }
    
    if (currentStep < 3) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const progressPercent = (currentStep / 3) * 100;
  const routePatternType = form.getValues('routePatternType');

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Become a Driver</h1>
          <p className="text-muted-foreground">
            Start earning by delivering items along your regular routes
          </p>
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Step {currentStep} of 3</span>
              <span className="text-sm text-muted-foreground">{Math.round(progressPercent)}% Complete</span>
            </div>
            <Progress value={progressPercent} className="h-2" data-testid="progress-onboarding" />
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit((data) => createProfileMutation.mutate(data))} className="space-y-6">
            
            {/* Step 1: Profile Setup */}
            {currentStep === 1 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MapPin className="h-5 w-5" />
                    Profile Setup
                  </CardTitle>
                  <CardDescription>
                    Tell us about your regular routes and driving patterns
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <FormField
                    control={form.control}
                    name="homeCity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Home City *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g., Chicago, IL"
                            {...field}
                            value={field.value || ""}
                            data-testid="input-home-city"
                          />
                        </FormControl>
                        <FormDescription>
                          Your primary location for delivery opportunities
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="routePatternType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>What Best Describes Your Driving Patterns? *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-route-pattern-type">
                              <SelectValue placeholder="Select your driving pattern" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="regular_routes">I have regular routes I drive frequently</SelectItem>
                            <SelectItem value="flexible_frequent">I travel often, but destinations and schedules vary</SelectItem>
                            <SelectItem value="random_long_distance">I travel long distances, but routes are random</SelectItem>
                            <SelectItem value="interested_future">I'm interested, but don't have current routes</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          This helps us match you with the right delivery opportunities
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {routePatternType === 'regular_routes' && (
                    <div className="space-y-3">
                      <FormLabel>Regular Routes</FormLabel>
                    <div className="flex gap-2">
                      <Input
                        placeholder="e.g., Chicago to Milwaukee"
                        value={routeInput}
                        onChange={(e) => setRouteInput(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addRoute())}
                        data-testid="input-route"
                      />
                      <Button type="button" onClick={addRoute} variant="outline" data-testid="button-add-route">
                        Add
                      </Button>
                    </div>
                    {routes.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {routes.map((route, index) => (
                          <Badge key={index} variant="secondary" className="gap-2" data-testid={`badge-route-${index}`}>
                            {route}
                            <button
                              type="button"
                              onClick={() => removeRoute(route)}
                              className="hover:text-destructive"
                              data-testid={`button-remove-route-${index}`}
                            >
                              ×
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    <FormDescription>
                      Add the routes you drive regularly (e.g., "Home to Work", "Chicago to Madison")
                    </FormDescription>
                  </div>
                  )}

                  {(routePatternType === 'regular_routes' || routePatternType === 'flexible_frequent') && (
                    <>
                  <FormField
                    control={form.control}
                    name="routeFrequency"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>How Often Do You Drive These Routes? *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-route-frequency">
                              <SelectValue placeholder="Select frequency" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="bi-weekly">Bi-weekly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="occasionally">Occasionally</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="routeFlexibility"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Are Your Routes Fixed or Flexible? *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-route-flexibility">
                              <SelectValue placeholder="Select flexibility" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="fixed">Fixed - Same route every time</SelectItem>
                            <SelectItem value="flexible">Flexible - Route varies</SelectItem>
                            <SelectItem value="both">Both - Mix of fixed and flexible</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          This helps us match you with the right delivery opportunities
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="drivingPurpose"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Do You Drive for Work or Personal Reasons? *</FormLabel>
                        <Select onValueChange={field.onChange} value={(field.value as unknown as string) || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-driving-purpose">
                              <SelectValue placeholder="Select purpose" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="work">Work - Commuting or business travel</SelectItem>
                            <SelectItem value="personal">Personal - Errands, visiting family/friends</SelectItem>
                            <SelectItem value="both">Both - Mix of work and personal</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  </>
                  )}

                  <FormField
                    control={form.control}
                    name="geographicScope"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Geographic Scope *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-geographic-scope">
                              <SelectValue placeholder="Select scope" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="local">Local - Within my city/town</SelectItem>
                            <SelectItem value="regional">Regional - Within my state/region</SelectItem>
                            <SelectItem value="interstate">Interstate - Across state lines</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          How far do you typically travel?
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="space-y-4">
                    <FormLabel>What brings you to Totes4Hire? (Select all that apply)</FormLabel>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {MOTIVATION_OPTIONS.map((option) => (
                        <div
                          key={option.value}
                          className={`border rounded-md p-3 transition-colors ${
                            selectedMotivations.includes(option.value)
                              ? 'border-primary bg-primary/10'
                              : 'border-border'
                          }`}
                          data-testid={`checkbox-motivation-${option.value}`}
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <Checkbox
                              checked={selectedMotivations.includes(option.value)}
                              onCheckedChange={() => toggleMotivation(option.value)}
                            />
                            <span className="text-sm font-medium">{option.label}</span>
                          </label>
                        </div>
                      ))}
                    </div>
                    <Input
                      placeholder="Other reason (optional)"
                      value={motivationOther}
                      onChange={(e) => setMotivationOther(e.target.value)}
                      data-testid="input-motivation-other"
                    />
                    <FormDescription>
                      Help us understand what motivates you to be part of our community
                    </FormDescription>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 2: Delivery Preferences */}
            {currentStep === 2 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="h-5 w-5" />
                    Delivery Preferences
                  </CardTitle>
                  <CardDescription>
                    What types of items are you willing to deliver?
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-4">
                    <FormLabel>Item Types *</FormLabel>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {DELIVERY_TYPES.map((type) => (
                        <div
                          key={type}
                          className={`border rounded-md p-3 transition-colors ${
                            selectedDeliveryTypes.includes(type)
                              ? 'border-primary bg-primary/10'
                              : 'border-border'
                          }`}
                          data-testid={`checkbox-delivery-type-${type.toLowerCase().replace(/\//g, '-')}`}
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <Checkbox
                              checked={selectedDeliveryTypes.includes(type)}
                              onCheckedChange={() => toggleDeliveryType(type)}
                            />
                            <span className="text-sm font-medium">{type}</span>
                          </label>
                        </div>
                      ))}
                    </div>
                    <FormDescription>
                      Select all types of items you're comfortable delivering
                    </FormDescription>
                  </div>

                  <FormField
                    control={form.control}
                    name="willingToShop"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                        <FormControl>
                          <Checkbox
                            checked={field.value || false}
                            onCheckedChange={field.onChange}
                            data-testid="checkbox-willing-to-shop"
                          />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel className="font-semibold">
                            Willing to Shop for Items
                          </FormLabel>
                          <FormDescription>
                            I'm willing to shop for items at hardware stores, specialty shops, or other locations
                            before delivery (earn extra compensation for shopping time)
                          </FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />

                  <div className="rounded-lg border bg-muted/50 p-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <h3 className="font-semibold mb-2">Earn More with Shopping</h3>
                        <p className="text-sm text-muted-foreground">
                          Drivers who offer shopping services can earn 50-100% more per delivery. 
                          Requesters appreciate the convenience and are willing to pay for your time!
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 3: Vehicle & Payment */}
            {currentStep === 3 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Truck className="h-5 w-5" />
                    Vehicles & Payment Information
                  </CardTitle>
                  <CardDescription>
                    Add your vehicles and payment information
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Vehicle Form */}
                  <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                    <h3 className="font-semibold text-sm">
                      {editingVehicleIndex !== null ? 'Edit Vehicle' : 'Add Vehicle'}
                    </h3>
                    
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium">Make *</label>
                        <Input
                          placeholder="e.g., Ford"
                          value={currentVehicle.make}
                          onChange={(e) => setCurrentVehicle({ ...currentVehicle, make: e.target.value })}
                          data-testid="input-vehicle-make"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Model *</label>
                        <Input
                          placeholder="e.g., F-150"
                          value={currentVehicle.model}
                          onChange={(e) => setCurrentVehicle({ ...currentVehicle, model: e.target.value })}
                          data-testid="input-vehicle-model"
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
                          value={currentVehicle.year}
                          onChange={(e) => setCurrentVehicle({ ...currentVehicle, year: e.target.value })}
                          data-testid="input-vehicle-year"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Vehicle Type *</label>
                        <Select
                          value={currentVehicle.vehicleType}
                          onValueChange={(value) => setCurrentVehicle({ ...currentVehicle, vehicleType: value })}
                        >
                          <SelectTrigger data-testid="select-vehicle-type">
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
                    {currentVehicle.vehicleType === 'pickup' && (
                      <div className="space-y-3 p-3 border rounded-md bg-background">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={currentVehicle.hasPickupBed}
                            onCheckedChange={(checked) => 
                              setCurrentVehicle({ 
                                ...currentVehicle, 
                                hasPickupBed: checked as boolean,
                                bedSize: checked ? currentVehicle.bedSize : null
                              })
                            }
                            data-testid="checkbox-has-pickup-bed"
                          />
                          <label className="text-sm font-medium">Has Pickup Bed</label>
                        </div>
                        
                        {currentVehicle.hasPickupBed && (
                          <div>
                            <label className="text-sm font-medium">Bed Size</label>
                            <Select
                              value={currentVehicle.bedSize || ""}
                              onValueChange={(value) => setCurrentVehicle({ ...currentVehicle, bedSize: value })}
                            >
                              <SelectTrigger data-testid="select-bed-size">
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
                    <div className="space-y-3 p-3 border rounded-md bg-background">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={currentVehicle.hasTrailer}
                          onCheckedChange={(checked) => 
                            setCurrentVehicle({ 
                              ...currentVehicle, 
                              hasTrailer: checked as boolean,
                              trailerType: checked ? currentVehicle.trailerType : null
                            })
                          }
                          data-testid="checkbox-has-trailer"
                        />
                        <label className="text-sm font-medium">Has Trailer</label>
                      </div>
                      
                      {currentVehicle.hasTrailer && (
                        <div>
                          <label className="text-sm font-medium">Trailer Type</label>
                          <Select
                            value={currentVehicle.trailerType || ""}
                            onValueChange={(value) => setCurrentVehicle({ ...currentVehicle, trailerType: value })}
                          >
                            <SelectTrigger data-testid="select-trailer-type">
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
                        checked={currentVehicle.hasTowHitch}
                        onCheckedChange={(checked) => 
                          setCurrentVehicle({ ...currentVehicle, hasTowHitch: checked as boolean })
                        }
                        data-testid="checkbox-has-tow-hitch"
                      />
                      <label className="text-sm font-medium">Has Tow Hitch</label>
                    </div>

                    <Button 
                      type="button" 
                      onClick={addOrUpdateVehicle}
                      className="w-full"
                      data-testid="button-add-vehicle"
                    >
                      {editingVehicleIndex !== null ? 'Update Vehicle' : 'Add Vehicle'}
                    </Button>
                  </div>

                  {/* List of Added Vehicles */}
                  {vehicles.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-sm">Your Vehicles ({vehicles.length})</h3>
                      {vehicles.map((vehicle, index) => (
                        <div
                          key={index}
                          className={`p-4 border rounded-lg ${vehicle.isPrimary ? 'border-primary bg-primary/5' : ''}`}
                          data-testid={`vehicle-card-${index}`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <h4 className="font-semibold">
                                  {vehicle.year} {vehicle.make} {vehicle.model}
                                </h4>
                                {vehicle.isPrimary && (
                                  <Badge variant="default" data-testid={`badge-primary-${index}`}>Primary</Badge>
                                )}
                              </div>
                              <p className="text-sm text-muted-foreground mt-1">
                                {VEHICLE_TYPES.find(t => t.value === vehicle.vehicleType)?.label}
                                {vehicle.hasPickupBed && ` • ${BED_SIZES.find(s => s.value === vehicle.bedSize)?.label || 'Pickup Bed'}`}
                                {vehicle.hasTrailer && ` • ${TRAILER_TYPES.find(t => t.value === vehicle.trailerType)?.label || 'Trailer'}`}
                                {vehicle.hasTowHitch && ' • Tow Hitch'}
                              </p>
                            </div>
                            <div className="flex gap-2">
                              {!vehicle.isPrimary && vehicles.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setPrimaryVehicle(index)}
                                  data-testid={`button-set-primary-${index}`}
                                >
                                  Set Primary
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => editVehicle(index)}
                                data-testid={`button-edit-vehicle-${index}`}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeVehicle(index)}
                                data-testid={`button-remove-vehicle-${index}`}
                              >
                                Remove
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <FormField
                    control={form.control}
                    name="notificationRadius"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Notification Radius (miles)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min="10"
                            max="100"
                            placeholder="50"
                            {...field}
                            value={field.value || ""}
                            data-testid="input-notification-radius"
                          />
                        </FormControl>
                        <FormDescription>
                          How far from your route to receive delivery notifications (10-100 miles)
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <DollarSign className="h-4 w-4" />
                      Payment Methods *
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Provide at least one payment handle so requesters can pay you
                    </p>

                    <div className="grid md:grid-cols-3 gap-4">
                      <FormField
                        control={form.control}
                        name="venmoHandle"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Venmo</FormLabel>
                            <FormControl>
                              <Input placeholder="@username" {...field} value={field.value || ""} data-testid="input-venmo" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="zelleHandle"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Zelle</FormLabel>
                            <FormControl>
                              <Input placeholder="email or phone" {...field} value={field.value || ""} data-testid="input-zelle" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="cashAppHandle"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Cash App</FormLabel>
                            <FormControl>
                              <Input placeholder="$cashtag" {...field} value={field.value || ""} data-testid="input-cashapp" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border bg-muted/50 p-4">
                    <div className="flex items-start gap-3">
                      <Upload className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <h3 className="font-semibold mb-2">Driver's License Upload</h3>
                        <p className="text-sm text-muted-foreground mb-3">
                          Upload a photo of your driver's license to increase trust with requesters. 
                          You'll verify your identity before accepting deliveries.
                        </p>
                        <Button type="button" variant="outline" size="sm" disabled data-testid="button-upload-license">
                          <Upload className="h-4 w-4 mr-2" />
                          Upload License (Coming Soon)
                        </Button>
                      </div>
                    </div>
                  </div>

                  {user?.id && (
                    <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
                      <TermsAcceptanceCheckbox
                        userId={user.id}
                        userType="driver"
                        context="registration"
                        checked={termsAccepted}
                        onCheckedChange={setTermsAccepted}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Navigation Buttons */}
            <div className="flex gap-4 justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={currentStep === 1}
                data-testid="button-back"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>

              {currentStep < 3 ? (
                <Button
                  type="button"
                  onClick={handleNext}
                  data-testid="button-next"
                >
                  Next
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={createProfileMutation.isPending || !termsAccepted}
                  data-testid="button-submit-driver-profile"
                >
                  {createProfileMutation.isPending ? "Creating Profile..." : "Complete Registration"}
                </Button>
              )}
            </div>
          </form>
        </Form>
      </main>
    </div>
  );
}

