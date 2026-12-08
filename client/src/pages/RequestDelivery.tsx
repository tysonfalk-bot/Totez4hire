import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { insertToteSchema } from "@shared/schema";
import { z } from "zod";
import { Navbar } from "@/components/Navbar";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MapPin, Package, DollarSign, Clock, User, AlertCircle, Truck, ChevronRight, ChevronLeft, Shield, Camera, FileSignature, Building2, Home } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Slider } from "@/components/ui/slider";
import { LocationMapPicker } from "@/components/LocationMapPicker";
import { ObjectUploader } from "@/components/ObjectUploader";

// Client-side schema extension for enhanced validation
const requestFormSchema = insertToteSchema.extend({
  pickupCity: z.string().min(1, "City and state are required"),
  pickupAddress: z.string().min(1, "Street address, landmark, or business is required"),
  dropoffCity: z.string().min(1, "City and state are required"),
  dropoffAddress: z.string().min(1, "Street address, landmark, or business is required"),
  pickupLat: z.preprocess(
    (val) => val === '' || val === null ? undefined : val,
    z.number().min(-90).max(90).optional()
  ),
  pickupLng: z.preprocess(
    (val) => val === '' || val === null ? undefined : val,
    z.number().min(-180).max(180).optional()
  ),
  dropoffLat: z.preprocess(
    (val) => val === '' || val === null ? undefined : val,
    z.number().min(-90).max(90).optional()
  ),
  dropoffLng: z.preprocess(
    (val) => val === '' || val === null ? undefined : val,
    z.number().min(-180).max(180).optional()
  ),
  paymentAmount: z.coerce.number().min(0).optional(),
  dropoffPrivacyRadiusMiles: z.coerce.number().min(0).max(10).optional(),
  minimumPhotosRequired: z.coerce.number().min(1).max(10).optional(),
  // Pickup timing fields - preprocess to convert strings to proper types
  pickupWindowStart: z.preprocess(
    (val) => val === '' || val === null || val === undefined ? undefined : new Date(val as string),
    z.date().optional()
  ),
  pickupWindowEnd: z.preprocess(
    (val) => val === '' || val === null || val === undefined ? undefined : new Date(val as string),
    z.date().optional()
  ),
  pickupNoticeHours: z.preprocess(
    (val) => val === '' || val === null || val === undefined ? undefined : Number(val),
    z.number().int().min(0).optional()
  ),
}).refine(
  (data) => {
    // If not logged in, require contact info
    if (!data.requesterId) {
      return data.requesterEmail && data.requesterName;
    }
    return true;
  },
  {
    message: "Name and email are required for anonymous requests",
    path: ["requesterEmail"],
  }
).refine(
  (data) => {
    // If pickup contact required, must provide name and phone
    if (data.pickupContactRequired) {
      return data.pickupContactName && data.pickupContactPhone;
    }
    return true;
  },
  {
    message: "Contact name and phone required when contact is needed",
    path: ["pickupContactName"],
  }
).refine(
  (data) => {
    // If delivery method is person_handoff, require recipient name
    if (data.deliveryMethod === "person_handoff") {
      return data.deliveryRecipientName;
    }
    return true;
  },
  {
    message: "Recipient name required for person-to-person handoff",
    path: ["deliveryRecipientName"],
  }
).refine(
  (data) => {
    // If delivery method is business_reception, require business name
    if (data.deliveryMethod === "business_reception") {
      return data.deliveryBusinessName;
    }
    return true;
  },
  {
    message: "Business name required for business reception delivery",
    path: ["deliveryBusinessName"],
  }
).refine(
  (data) => {
    // Validate pickup timing fields based on flexibility type
    if (!data.pickupFlexibilityType) return true; // Optional - can be empty
    
    if (data.pickupFlexibilityType === "time_window_today") {
      return !!data.pickupWindowStart && !!data.pickupWindowEnd;
    }
    if (data.pickupFlexibilityType === "specific_datetime") {
      return !!data.pickupWindowStart;
    }
    if (data.pickupFlexibilityType === "date_range_with_notice") {
      return !!data.pickupWindowStart && !!data.pickupWindowEnd && data.pickupNoticeHours !== undefined;
    }
    if (data.pickupFlexibilityType === "flexible_anytime") {
      return data.pickupNoticeHours !== undefined;
    }
    return true;
  },
  {
    message: "Please provide required pickup timing information for selected flexibility type",
    path: ["pickupFlexibilityType"],
  }
);

type RequestFormValues = z.infer<typeof requestFormSchema>;

// Step configuration
const STEPS = [
  { id: "item", label: "Item Details", icon: Package },
  { id: "pickup", label: "Pickup Details", icon: MapPin },
  { id: "delivery", label: "Delivery Details", icon: Truck },
];

// Field groups for per-step validation
const STEP_FIELDS = {
  item: ["itemDescription", "itemSize", "isFragile", "isPerishable", "isTempSensitive", "requiresIdAtPickup", "specialHandling"],
  pickup: ["pickupCity", "pickupAddress", "pickupLat", "pickupLng", "pickupLocationType", "pickupContactRequired", "pickupContactName", "pickupContactPhone", "pickupFlexibilityType", "pickupWindowStart", "pickupWindowEnd", "pickupNoticeHours", "pickupTimeRange", "pickupInstructions"],
  delivery: ["dropoffCity", "dropoffAddress", "dropoffLat", "dropoffLng", "dropoffExactAddress", "deliveryLocationType", "deliveryMethod", "deliveryRecipientName", "deliveryBusinessName", "dropoffPrivacyRadiusMiles", "requiresSignature", "requiresPhotoVerification", "minimumPhotosRequired", "recipientName", "deliveryContactName", "deliveryContactPhone", "deliveryFlexibility", "deliveryTimeRange", "deliveryInstructions", "urgency", "paymentAmount"],
} as const;

export default function RequestDelivery() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [currentStep, setCurrentStep] = useState(0);
  const [uploadedPhotoUrls, setUploadedPhotoUrls] = useState<string[]>([]);

  const form = useForm<RequestFormValues>({
    resolver: zodResolver(requestFormSchema),
    shouldUnregister: false, // Keep values across steps
    defaultValues: {
      requesterId: user?.id || undefined,
      requesterName: "",
      requesterEmail: "",
      requesterPhone: "",
      pickupCity: "",
      pickupAddress: "",
      pickupLocation: "",
      pickupLat: undefined,
      pickupLng: undefined,
      dropoffCity: "",
      dropoffAddress: "",
      dropoffLocation: "",
      dropoffLat: undefined,
      dropoffLng: undefined,
      dropoffExactAddress: "",
      dropoffPrivacyRadiusMiles: 3.0,
      deliveryMethod: undefined,
      deliveryRecipientName: "",
      deliveryBusinessName: "",
      requiresSignature: false,
      requiresPhotoVerification: false,
      minimumPhotosRequired: 1,
      itemDescription: "",
      itemSize: "medium",
      urgency: "standard",
      paymentAmount: 0,
      isFragile: false,
      isPerishable: false,
      isTempSensitive: false,
      requiresIdAtPickup: false,
      specialHandling: "",
      pickupContactRequired: false,
      pickupContactName: "",
      pickupContactPhone: "",
      pickupFlexibilityType: undefined,
      pickupWindowStart: undefined,
      pickupWindowEnd: undefined,
      pickupNoticeHours: undefined,
      pickupTimeRange: "",
      pickupInstructions: "",
      recipientName: "",
      deliveryContactName: "",
      deliveryContactPhone: "",
      deliveryInstructions: "",
    },
  });

  useEffect(() => {
    if (user?.id) {
      form.setValue("requesterId", user.id);
    }
  }, [user, form]);

  const createRequestMutation = useMutation({
    mutationFn: async (data: RequestFormValues) => {
      return await apiRequest("POST", "/api/delivery/request", data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/delivery/requests/open"] });
      toast({
        title: "Request posted",
        description: isAuthenticated
          ? "Your delivery request is live. Track it under My Totes."
          : "Your request is live. Sign up with the same email to track it and message your driver.",
      });
      setLocation(isAuthenticated ? "/my-totes" : "/requests");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleNext = async () => {
    const stepId = STEPS[currentStep].id as keyof typeof STEP_FIELDS;
    const fieldsToValidate = STEP_FIELDS[stepId];
    const isValid = await form.trigger(fieldsToValidate as any);
    
    if (isValid) {
      setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1));
    }
  };

  const handlePrevious = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };

  const handleSubmit = form.handleSubmit((data) => {
    // Include uploaded photo URLs in the request
    const requestData = {
      ...data,
      requesterPhotoUrls: uploadedPhotoUrls.length > 0 ? uploadedPhotoUrls : undefined,
    };
    createRequestMutation.mutate(requestData);
  });

  const pickupContactRequired = form.watch("pickupContactRequired");
  const deliveryMethod = form.watch("deliveryMethod");
  const requiresPhotoVerification = form.watch("requiresPhotoVerification");
  const dropoffPrivacyRadiusMiles = form.watch("dropoffPrivacyRadiusMiles") || 3.0;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Request a Delivery</h1>
          <p className="text-muted-foreground">
            Get your items delivered by drivers already traveling your route
          </p>
        </div>

        {!isAuthenticated && !isLoading && (
          <Alert className="mb-6">
            <User className="h-4 w-4" />
            <AlertDescription>
              You can post a request without logging in. Just provide your contact information below so drivers can reach you.
              {" "}<a href="/login" className="underline font-medium">Or log in</a> to track your requests.
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Delivery Request Form</CardTitle>
            <CardDescription>
              Complete all steps to post your delivery request
            </CardDescription>
            {/* Progress indicator */}
            <p className="sr-only" aria-live="polite">Step {currentStep + 1} of {STEPS.length}: {STEPS[currentStep].label}</p>
            <ol className="flex items-center gap-2 pt-4" aria-label="Form steps">
              {STEPS.map((step, index) => (
                <li key={step.id} className="flex items-center flex-1" aria-current={index === currentStep ? "step" : undefined}>
                  <div className={`flex items-center gap-2 flex-1 ${index === currentStep ? 'text-primary font-semibold' : 'text-muted-foreground'}`}>
                    <step.icon className="h-4 w-4" aria-hidden="true" />
                    <span className="text-sm hidden sm:inline">{step.label}</span>
                  </div>
                  {index < STEPS.length - 1 && (
                    <ChevronRight className="h-4 w-4 text-muted-foreground mx-2" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ol>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Anonymous user contact info - always at top */}
                {!isAuthenticated && (
                  <div className="space-y-4 pb-6 border-b">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <User className="h-4 w-4" />
                      Your Contact Information
                    </div>
                    
                    <div className="grid md:grid-cols-3 gap-4">
                      <FormField
                        control={form.control}
                        name="requesterName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Name *</FormLabel>
                            <FormControl>
                              <Input placeholder="John Doe" {...field} value={field.value || ""} data-testid="input-requester-name" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="requesterEmail"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email *</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="john@example.com" {...field} value={field.value || ""} data-testid="input-requester-email" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="requesterPhone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Phone (optional)</FormLabel>
                            <FormControl>
                              <Input placeholder="(555) 123-4567" {...field} value={field.value || ""} data-testid="input-requester-phone" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                )}

                <Tabs value={STEPS[currentStep].id} className="w-full">
                  <TabsList className="hidden" />
                  
                  {/* Step 1: Item Details */}
                  <TabsContent value="item" className="space-y-4 mt-0">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Package className="h-4 w-4" />
                      What needs to be delivered?
                    </div>

                    <FormField
                      control={form.control}
                      name="itemDescription"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Item Description *</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Describe what needs to be delivered..."
                              className="min-h-[100px]"
                              {...field}
                              data-testid="input-item-description"
                            />
                          </FormControl>
                          <FormDescription>
                            Be specific about the item
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="itemSize"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Item Size *</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-item-size">
                                <SelectValue placeholder="Select size" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="small">Small</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="large">Large</SelectItem>
                              <SelectItem value="bulky">Bulky</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="space-y-3">
                      <div className="text-sm font-medium">Special Handling Requirements</div>
                      <div className="grid md:grid-cols-2 gap-3">
                        <FormField
                          control={form.control}
                          name="isFragile"
                          render={({ field }) => (
                            <FormItem className="flex items-center space-x-2 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-is-fragile"
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer">
                                Fragile / Breakable
                              </FormLabel>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="isPerishable"
                          render={({ field }) => (
                            <FormItem className="flex items-center space-x-2 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-is-perishable"
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer">
                                Perishable / Needs Refrigeration
                              </FormLabel>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="isTempSensitive"
                          render={({ field }) => (
                            <FormItem className="flex items-center space-x-2 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-is-temp-sensitive"
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer">
                                Temperature Sensitive
                              </FormLabel>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="requiresIdAtPickup"
                          render={({ field }) => (
                            <FormItem className="flex items-center space-x-2 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-requires-id"
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer">
                                Requires ID Verification at Pickup
                              </FormLabel>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <FormField
                      control={form.control}
                      name="specialHandling"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Special Handling Instructions (optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Any additional handling requirements..."
                              className="min-h-[80px]"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-special-handling"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Photo Upload Section */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <Camera className="h-4 w-4 text-muted-foreground" />
                        <div className="text-sm font-medium">Item Photos (Optional)</div>
                      </div>
                      <Alert>
                        <AlertDescription className="text-sm">
                          Upload photos of the item to help drivers identify and handle it properly. You can add up to 5 photos.
                        </AlertDescription>
                      </Alert>
                      
                      {uploadedPhotoUrls.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {uploadedPhotoUrls.map((url, index) => (
                            <div key={index} className="relative aspect-square rounded-md overflow-hidden border">
                              <img
                                src={url}
                                alt={`Item photo ${index + 1}`}
                                className="w-full h-full object-cover"
                                data-testid={`img-uploaded-photo-${index}`}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {uploadedPhotoUrls.length < 5 && (
                        <ObjectUploader
                          maxNumberOfFiles={5 - uploadedPhotoUrls.length}
                          maxFileSize={10485760}
                          onUploaded={(newUrls) => {
                            setUploadedPhotoUrls(prev => [...prev, ...newUrls].slice(0, 5));
                            toast({
                              title: "Photos uploaded",
                              description: `${newUrls.length} photo(s) uploaded successfully`,
                            });
                          }}
                          onError={(message) => toast({ title: "Upload problem", description: message, variant: "destructive" })}
                          buttonClassName="w-full"
                          buttonVariant="outline"
                        >
                          <Camera className="h-4 w-4 mr-2" />
                          Upload Item Photos ({uploadedPhotoUrls.length}/5)
                        </ObjectUploader>
                      )}
                      
                      <p className="text-xs text-muted-foreground">
                        Supported formats: JPG, PNG, HEIC • Max 10MB per photo
                      </p>
                    </div>

                    {/* Sensitive Information Section */}
                    <div className="space-y-3 border-t pt-4">
                      <div className="flex items-center gap-2">
                        <FileSignature className="h-4 w-4 text-muted-foreground" />
                        <div className="text-sm font-medium">Sensitive Information Handling</div>
                      </div>
                      
                      <FormField
                        control={form.control}
                        name="isSensitiveInfo"
                        render={({ field }) => (
                          <FormItem className="flex items-start space-x-3 space-y-0 rounded-md border p-4">
                            <FormControl>
                              <Checkbox
                                checked={field.value || false}
                                onCheckedChange={field.onChange}
                                data-testid="checkbox-sensitive-info"
                              />
                            </FormControl>
                            <div className="space-y-1 leading-none">
                              <FormLabel className="font-medium cursor-pointer">
                                This delivery contains sensitive or confidential information
                              </FormLabel>
                              <FormDescription className="text-xs">
                                Court filings, medical records, legal documents, or other sensitive materials
                              </FormDescription>
                            </div>
                          </FormItem>
                        )}
                      />

                      {form.watch('isSensitiveInfo') && (
                        <div className="space-y-4 pl-4 border-l-2 border-primary/20">
                          <Alert variant="default" className="bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800">
                            <Shield className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            <AlertDescription className="text-sm text-amber-900 dark:text-amber-100">
                              <strong className="font-semibold">Important Privacy Notice:</strong>
                              <ul className="mt-2 space-y-1 text-xs list-disc pl-4">
                                <li>Drivers handling sensitive documents may be required to sign a Non-Disclosure Agreement (NDA)</li>
                                <li>Consider offering higher payment for the added responsibility and legal obligation</li>
                                <li>The driver will verify their identity and may need additional background screening</li>
                                <li>Use this option only for truly confidential materials requiring legal protection</li>
                              </ul>
                            </AlertDescription>
                          </Alert>

                          <FormField
                            control={form.control}
                            name="sensitiveInfoType"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Type of Sensitive Information</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || undefined}>
                                  <FormControl>
                                    <SelectTrigger data-testid="select-sensitive-info-type">
                                      <SelectValue placeholder="Select type" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value="legal_documents">Legal Documents / Court Filings</SelectItem>
                                    <SelectItem value="medical_records">Medical Records</SelectItem>
                                    <SelectItem value="financial_documents">Financial Documents</SelectItem>
                                    <SelectItem value="business_confidential">Business Confidential</SelectItem>
                                    <SelectItem value="personal_confidential">Personal Confidential</SelectItem>
                                    <SelectItem value="other">Other Sensitive Material</SelectItem>
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="requiresNDA"
                            render={({ field }) => (
                              <FormItem className="flex items-start space-x-3 space-y-0 rounded-md border p-3 bg-card">
                                <FormControl>
                                  <Checkbox
                                    checked={field.value || false}
                                    onCheckedChange={field.onChange}
                                    data-testid="checkbox-requires-nda"
                                  />
                                </FormControl>
                                <div className="space-y-1 leading-none">
                                  <FormLabel className="font-medium cursor-pointer">
                                    Require driver to sign NDA before pickup
                                  </FormLabel>
                                  <FormDescription className="text-xs">
                                    Driver will sign a legally binding Non-Disclosure Agreement
                                  </FormDescription>
                                </div>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="sensitiveInfoNotes"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Additional Privacy Instructions (optional)</FormLabel>
                                <FormControl>
                                  <Textarea
                                    placeholder="Specific handling requirements for sensitive materials..."
                                    className="min-h-[80px]"
                                    {...field}
                                    value={field.value || ""}
                                    data-testid="input-sensitive-info-notes"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Any special instructions for handling confidential materials
                                </FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  {/* Step 2: Pickup Details */}
                  <TabsContent value="pickup" className="space-y-4 mt-0">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <MapPin className="h-4 w-4" />
                      Where should the driver pick up the item?
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="pickupCity"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>City, State *</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g., Reno, NV" {...field} data-testid="input-pickup-city" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="pickupAddress"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Street Address or Landmark *</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g., 123 Main St or City Hall" {...field} data-testid="input-pickup-address" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-sm font-medium">Precise Location (Optional)</label>
                        <p className="text-sm text-muted-foreground">
                          Use the map to pin the exact pickup location
                        </p>
                      </div>

                      <LocationMapPicker
                        label="Select Pickup Location"
                        initialLat={form.watch('pickupLat') as number}
                        initialLng={form.watch('pickupLng') as number}
                        onLocationSelect={(lat, lng) => {
                          form.setValue('pickupLat', lat);
                          form.setValue('pickupLng', lng);
                        }}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="pickupLocationType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Location Type</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger data-testid="select-pickup-location-type">
                                <SelectValue placeholder="Select location type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="residence">Residence</SelectItem>
                              <SelectItem value="business">Business</SelectItem>
                              <SelectItem value="farm">Farm</SelectItem>
                              <SelectItem value="storage_unit">Storage Unit</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="pickupContactRequired"
                      render={({ field }) => (
                        <FormItem className="flex items-start space-x-2 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={field.value || false}
                              onCheckedChange={field.onChange}
                              data-testid="checkbox-pickup-contact-required"
                            />
                          </FormControl>
                          <div className="space-y-1">
                            <FormLabel className="font-normal cursor-pointer">
                              Driver needs to talk to someone at pickup
                            </FormLabel>
                            <FormDescription className="text-xs">
                              Check this if driver needs to coordinate with someone on-site
                            </FormDescription>
                          </div>
                        </FormItem>
                      )}
                    />

                    {/* Conditional contact fields */}
                    {pickupContactRequired && (
                      <div className="grid md:grid-cols-2 gap-4 pl-6 border-l-2 border-primary/20">
                        <FormField
                          control={form.control}
                          name="pickupContactName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Contact Name *</FormLabel>
                              <FormControl>
                                <Input placeholder="Jane Doe" {...field} value={field.value || ""} data-testid="input-pickup-contact-name" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="pickupContactPhone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Contact Phone *</FormLabel>
                              <FormControl>
                                <Input placeholder="(555) 123-4567" {...field} value={field.value || ""} data-testid="input-pickup-contact-phone" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    )}

                    <div className="space-y-4 p-4 border rounded-md">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Clock className="h-4 w-4" />
                        When can the driver pick this up?
                      </div>

                      <FormField
                        control={form.control}
                        name="pickupFlexibilityType"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Pickup Timing *</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || undefined}>
                              <FormControl>
                                <SelectTrigger data-testid="select-pickup-flexibility-type">
                                  <SelectValue placeholder="Choose pickup timing" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="specific_time_today">Specific Time Today</SelectItem>
                                <SelectItem value="time_window_today">Time Window Today</SelectItem>
                                <SelectItem value="specific_datetime">Specific Date & Time</SelectItem>
                                <SelectItem value="date_range_with_notice">Date Range (with notice)</SelectItem>
                                <SelectItem value="flexible_anytime">Flexible - Anytime</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormDescription className="text-xs">
                              Choose how flexible you are with pickup timing
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {form.watch("pickupFlexibilityType") === "specific_time_today" && (
                        <FormField
                          control={form.control}
                          name="pickupTimeRange"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Specific Time *</FormLabel>
                              <FormControl>
                                <Input placeholder='e.g., "3:00 PM" or "15:00"' {...field} value={field.value || ""} data-testid="input-pickup-specific-time" />
                              </FormControl>
                              <FormDescription className="text-xs">
                                Enter the specific time for pickup today
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                      {form.watch("pickupFlexibilityType") === "time_window_today" && (
                        <div className="grid md:grid-cols-2 gap-4">
                          <FormField
                            control={form.control}
                            name="pickupWindowStart"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Window Start *</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="datetime-local" 
                                    {...field} 
                                    value={field.value ? new Date(field.value).toISOString().slice(0, 16) : ""} 
                                    onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : undefined)}
                                    data-testid="input-pickup-window-start" 
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="pickupWindowEnd"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Window End *</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="datetime-local" 
                                    {...field} 
                                    value={field.value ? new Date(field.value).toISOString().slice(0, 16) : ""} 
                                    onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : undefined)}
                                    data-testid="input-pickup-window-end" 
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      )}

                      {form.watch("pickupFlexibilityType") === "specific_datetime" && (
                        <FormField
                          control={form.control}
                          name="pickupWindowStart"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Pickup Date & Time *</FormLabel>
                              <FormControl>
                                <Input 
                                  type="datetime-local" 
                                  {...field} 
                                  value={field.value ? new Date(field.value).toISOString().slice(0, 16) : ""} 
                                  onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : undefined)}
                                  data-testid="input-pickup-datetime" 
                                />
                              </FormControl>
                              <FormDescription className="text-xs">
                                Select the exact date and time for pickup
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                      {form.watch("pickupFlexibilityType") === "date_range_with_notice" && (
                        <>
                          <div className="grid md:grid-cols-2 gap-4">
                            <FormField
                              control={form.control}
                              name="pickupWindowStart"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Available From *</FormLabel>
                                  <FormControl>
                                    <Input 
                                      type="date" 
                                      {...field} 
                                      value={field.value ? new Date(field.value).toISOString().slice(0, 10) : ""} 
                                      onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : undefined)}
                                      data-testid="input-pickup-date-start" 
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name="pickupWindowEnd"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Available Until *</FormLabel>
                                  <FormControl>
                                    <Input 
                                      type="date" 
                                      {...field} 
                                      value={field.value ? new Date(field.value).toISOString().slice(0, 10) : ""} 
                                      onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : undefined)}
                                      data-testid="input-pickup-date-end" 
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                          <FormField
                            control={form.control}
                            name="pickupNoticeHours"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Notice Required (hours) *</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number" 
                                    min="1" 
                                    placeholder="e.g., 24" 
                                    {...field} 
                                    value={field.value || ""} 
                                    onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                                    data-testid="input-pickup-notice-hours" 
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  How many hours notice do you need before pickup?
                                </FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </>
                      )}

                      {form.watch("pickupFlexibilityType") === "flexible_anytime" && (
                        <FormField
                          control={form.control}
                          name="pickupNoticeHours"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Minimum Notice (hours) *</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  min="0" 
                                  placeholder="e.g., 2" 
                                  {...field} 
                                  value={field.value || ""} 
                                  onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                                  data-testid="input-pickup-minimum-notice" 
                                />
                              </FormControl>
                              <FormDescription className="text-xs">
                                Minimum hours notice you need before pickup (0 = immediately available)
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}
                    </div>

                    <FormField
                      control={form.control}
                      name="pickupInstructions"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Pickup Instructions (optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Gate code, parking info, where item is located..."
                              className="min-h-[80px]"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-pickup-instructions"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TabsContent>

                  {/* Step 3: Delivery Details */}
                  <TabsContent value="delivery" className="space-y-4 mt-0">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Truck className="h-4 w-4" />
                      Where should this be delivered?
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="dropoffCity"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>City, State *</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g., Las Vegas, NV" {...field} data-testid="input-dropoff-city" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="dropoffAddress"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Street Address or Landmark *</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g., 456 Oak Ave or Airport Terminal" {...field} data-testid="input-dropoff-address" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-sm font-medium">Precise Location (Optional)</label>
                        <p className="text-sm text-muted-foreground">
                          Use the map to pin the exact delivery location
                        </p>
                      </div>

                      <LocationMapPicker
                        label="Select Delivery Location"
                        initialLat={form.watch('dropoffLat') as number}
                        initialLng={form.watch('dropoffLng') as number}
                        onLocationSelect={(lat, lng) => {
                          form.setValue('dropoffLat', lat);
                          form.setValue('dropoffLng', lng);
                        }}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="dropoffExactAddress"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Complete Delivery Address *</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="123 Main Street, Apt 4, Reno, NV 89501"
                              className="min-h-[80px]"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-dropoff-exact-address"
                            />
                          </FormControl>
                          <FormDescription className="text-xs">
                            Full street address including apartment/unit numbers
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="deliveryLocationType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Delivery Location Type</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger data-testid="select-delivery-location-type">
                                <SelectValue placeholder="Select location type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="residence">Residence</SelectItem>
                              <SelectItem value="business">Business</SelectItem>
                              <SelectItem value="farm">Farm</SelectItem>
                              <SelectItem value="storage_unit">Storage Unit</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Privacy & Security Section */}
                    <div className="pt-4 border-t space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Shield className="h-4 w-4" />
                        Location Privacy & Security
                      </div>

                      <Alert>
                        <Shield className="h-4 w-4" />
                        <AlertDescription className="text-xs">
                          Your exact address will only be shared with the driver after they accept your delivery request. Before acceptance, drivers see only your city/town with an approximate location area.
                        </AlertDescription>
                      </Alert>

                      <FormField
                        control={form.control}
                        name="dropoffPrivacyRadiusMiles"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Location Privacy Radius: {dropoffPrivacyRadiusMiles.toFixed(1)} miles</FormLabel>
                            <FormControl>
                              <Slider
                                min={0.5}
                                max={10}
                                step={0.5}
                                value={[field.value || 3.0]}
                                onValueChange={(values) => field.onChange(values[0])}
                                aria-label="Drop-off privacy radius in miles"
              data-testid="slider-privacy-radius"
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Controls the size of the privacy area shown on the map. Larger radius = more privacy.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Delivery Method Section */}
                    <div className="pt-4 border-t space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Truck className="h-4 w-4" />
                        How should this be delivered?
                      </div>

                      <FormField
                        control={form.control}
                        name="deliveryMethod"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Delivery Method *</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || undefined}>
                              <FormControl>
                                <SelectTrigger data-testid="select-delivery-method">
                                  <SelectValue placeholder="Choose delivery method" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="person_handoff">Person-to-Person Handoff</SelectItem>
                                <SelectItem value="business_reception">Business/Reception Desk</SelectItem>
                                <SelectItem value="unattended_dropoff">Unattended Drop-off</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormDescription className="text-xs">
                              {!deliveryMethod && "Select how the driver should deliver this item"}
                              {deliveryMethod === "person_handoff" && "Driver hands item directly to recipient"}
                              {deliveryMethod === "business_reception" && "Driver delivers to front desk or reception"}
                              {deliveryMethod === "unattended_dropoff" && "Driver leaves item at specified location (requires photo verification)"}
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Person Handoff - Recipient Details */}
                      {deliveryMethod === "person_handoff" && (
                        <div className="pl-6 border-l-2 border-primary/20 space-y-4">
                          <FormField
                            control={form.control}
                            name="deliveryRecipientName"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Recipient Name *</FormLabel>
                                <FormControl>
                                  <Input placeholder="Who will receive this?" {...field} value={field.value || ""} data-testid="input-delivery-recipient-name" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="deliveryRecipientRelation"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Relationship to You (optional)</FormLabel>
                                <FormControl>
                                  <Input placeholder="e.g., Family member, Friend, Neighbor" {...field} value={field.value || ""} data-testid="input-delivery-recipient-relation" />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Helps the driver identify the right person
                                </FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      )}

                      {/* Business Reception */}
                      {deliveryMethod === "business_reception" && (
                        <div className="pl-6 border-l-2 border-primary/20 space-y-4">
                          <FormField
                            control={form.control}
                            name="deliveryBusinessName"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Business Name *</FormLabel>
                                <FormControl>
                                  <Input placeholder="Name of business or facility" {...field} value={field.value || ""} data-testid="input-delivery-business-name" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="deliveryRecipientName"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Attention To (optional)</FormLabel>
                                <FormControl>
                                  <Input placeholder="Name of person to receive package" {...field} value={field.value || ""} data-testid="input-delivery-recipient-name-business" />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  If delivery is for a specific person at the business
                                </FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      )}
                    </div>

                    {/* Verification Requirements */}
                    <div className="pt-4 border-t space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Camera className="h-4 w-4" />
                        Delivery Verification
                      </div>

                      {deliveryMethod === "unattended_dropoff" && (
                        <Alert>
                          <AlertCircle className="h-4 w-4" />
                          <AlertDescription className="text-xs">
                            Photo verification is required for unattended deliveries to protect both you and the driver.
                          </AlertDescription>
                        </Alert>
                      )}

                      <div className="space-y-3">
                        <FormField
                          control={form.control}
                          name="requiresPhotoVerification"
                          render={({ field }) => (
                            <FormItem className="flex items-start space-x-2 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || deliveryMethod === "unattended_dropoff"}
                                  disabled={deliveryMethod === "unattended_dropoff"}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-requires-photo"
                                />
                              </FormControl>
                              <div className="space-y-1">
                                <FormLabel className="font-normal cursor-pointer">
                                  <Camera className="inline h-3 w-3 mr-1" />
                                  Require Photo Verification
                                </FormLabel>
                                <FormDescription className="text-xs">
                                  Driver must take timestamped photo with GPS coordinates
                                  {deliveryMethod === "unattended_dropoff" && " (required for unattended deliveries)"}
                                </FormDescription>
                              </div>
                            </FormItem>
                          )}
                        />

                        {requiresPhotoVerification && (
                          <div className="pl-6">
                            <FormField
                              control={form.control}
                              name="minimumPhotosRequired"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs">Minimum Photos Required: {field.value || 1}</FormLabel>
                                  <FormControl>
                                    <Slider
                                      min={1}
                                      max={5}
                                      step={1}
                                      value={[field.value || 1]}
                                      onValueChange={(values) => field.onChange(values[0])}
                                      aria-label="Minimum number of delivery photos"
              data-testid="slider-minimum-photos"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                        )}

                        <FormField
                          control={form.control}
                          name="requiresSignature"
                          render={({ field }) => (
                            <FormItem className="flex items-start space-x-2 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-requires-signature"
                                />
                              </FormControl>
                              <div className="space-y-1">
                                <FormLabel className="font-normal cursor-pointer">
                                  <FileSignature className="inline h-3 w-3 mr-1" />
                                  Require Signature on Delivery
                                </FormLabel>
                                <FormDescription className="text-xs">
                                  Recipient must provide digital signature confirming receipt
                                </FormDescription>
                              </div>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <div className="pt-4 border-t" />

                    <FormField
                      control={form.control}
                      name="recipientName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Recipient Name (optional)</FormLabel>
                          <FormControl>
                            <Input placeholder="If different from you" {...field} value={field.value || ""} data-testid="input-recipient-name" />
                          </FormControl>
                          <FormDescription className="text-xs">
                            Who will receive this delivery?
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid md:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="deliveryContactName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Delivery Contact Name (optional)</FormLabel>
                            <FormControl>
                              <Input placeholder="Contact at delivery" {...field} value={field.value || ""} data-testid="input-delivery-contact-name" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="deliveryContactPhone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Delivery Contact Phone (optional)</FormLabel>
                            <FormControl>
                              <Input placeholder="(555) 123-4567" {...field} value={field.value || ""} data-testid="input-delivery-contact-phone" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="deliveryFlexibility"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Delivery Time Flexibility</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger data-testid="select-delivery-flexibility">
                                <SelectValue placeholder="Select flexibility" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="specific_time">Specific Time</SelectItem>
                              <SelectItem value="flexible_window">Flexible Window (few hours)</SelectItem>
                              <SelectItem value="anytime_today">Anytime Today</SelectItem>
                              <SelectItem value="flexible_days">Flexible (next few days)</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="deliveryTimeRange"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Preferred Delivery Time (optional)</FormLabel>
                          <FormControl>
                            <Input placeholder='e.g., "2-4pm" or "evening"' {...field} value={field.value || ""} data-testid="input-delivery-time-range" />
                          </FormControl>
                          <FormDescription className="text-xs">
                            Human-readable time window
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="deliveryInstructions"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Delivery Instructions (optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Drop-off location, where to leave package, special instructions..."
                              className="min-h-[80px]"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-delivery-instructions"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid md:grid-cols-2 gap-4 pt-4 border-t">
                      <FormField
                        control={form.control}
                        name="urgency"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              <Clock className="inline h-4 w-4 mr-1" />
                              Urgency *
                            </FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger data-testid="select-urgency">
                                  <SelectValue placeholder="Select urgency" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="standard">Standard</SelectItem>
                                <SelectItem value="urgent">Urgent</SelectItem>
                                <SelectItem value="same-day">Same Day</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="paymentAmount"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              <DollarSign className="inline h-4 w-4 mr-1" />
                              Payment Offer ($)
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="50.00"
                                {...field}
                                data-testid="input-payment-amount"
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              How much you'll pay the driver
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </TabsContent>
                </Tabs>

                {/* Navigation buttons */}
                <div className="flex gap-4 pt-4 border-t">
                  {currentStep > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handlePrevious}
                      data-testid="button-previous"
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" />
                      Previous
                    </Button>
                  )}
                  
                  {currentStep < STEPS.length - 1 ? (
                    <Button
                      type="button"
                      onClick={handleNext}
                      data-testid="button-next"
                    >
                      Next
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      disabled={createRequestMutation.isPending}
                      data-testid="button-submit-request"
                    >
                      {createRequestMutation.isPending ? "Creating..." : "Post Request"}
                    </Button>
                  )}
                  
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLocation("/requests")}
                    data-testid="button-cancel"
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

