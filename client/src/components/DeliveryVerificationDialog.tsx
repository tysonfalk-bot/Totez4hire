import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { uploadPhoto } from "@/lib/upload";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Camera,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Package,
  User,
  Building2,
  FileText,
  Clock,
  Phone,
  Upload,
  X,
} from "lucide-react";
import type { Tote } from "@shared/schema";

// Delivery method types from schema
type DeliveryMethod = "person_handoff" | "business_reception" | "unattended_dropoff";

interface DeliveryVerificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toteId: string;
  driverProfileId?: string; // For query invalidation
}

// Form schema based on delivery method
const createVerificationSchema = (deliveryMethod: DeliveryMethod, requiresSignature: boolean, requiresPhoto = true) => {
  const baseSchema = {
    photoFile: requiresPhoto
      ? z.instanceof(File, { message: "Please upload a photo" })
      : z.instanceof(File).optional().nullable(),
    notes: z.string().optional(),
  };

  if (deliveryMethod === "person_handoff") {
    return z.object({
      ...baseSchema,
      recipientName: z.string().min(1, "Recipient name is required"),
      signatureData: requiresSignature 
        ? z.string().min(1, "Signature is required") 
        : z.string().optional(),
    });
  } else if (deliveryMethod === "business_reception") {
    return z.object({
      ...baseSchema,
      receptionistName: z.string().min(1, "Receptionist name is required"),
      businessName: z.string().min(1, "Business name is required"),
      signatureData: requiresSignature 
        ? z.string().min(1, "Signature is required") 
        : z.string().optional(),
    });
  } else {
    // unattended_dropoff
    return z.object({
      ...baseSchema,
    });
  }
};

// Separate component for the form to ensure correct re-initialization
function VerificationForm({
  open,
  tote,
  driverProfileId,
  onOpenChange,
}: {
  open: boolean;
  tote: Tote;
  driverProfileId?: string;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [verificationStatus, setVerificationStatus] = useState<
    "idle" | "uploading" | "verifying" | "success" | "error"
  >("idle");
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const signatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const deliveryMethod = (tote.deliveryMethod as DeliveryMethod) || "person_handoff";
  const requiresSignature = tote.requiresSignature || false;
  const requiresPhoto = tote.requiresPhotoVerification !== false;
  const minimumPhotos = tote.minimumPhotosRequired || 1;

  // Dynamic form schema based on actual tote data
  const formSchema = createVerificationSchema(deliveryMethod, requiresSignature);

  const form = useForm<any>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      notes: "",
      recipientName: tote.deliveryRecipientName || "",
      businessName: tote.deliveryBusinessName || "",
      receptionistName: "",
    },
  });

  // Handle photo selection (supports multiple files)
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    
    setSelectedFiles(files);
    
    // Set first file in form for validation
    if (files.length > 0) {
      form.setValue("photoFile", files[0]);
    }
    
    // Create previews for all files
    const newPreviews: string[] = [];
    let loadedCount = 0;
    
    files.forEach((file, index) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        newPreviews[index] = reader.result as string;
        loadedCount++;
        if (loadedCount === files.length) {
          setPhotoPreviews([...newPreviews]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = (index: number) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    const newPreviews = photoPreviews.filter((_, i) => i !== index);
    
    setSelectedFiles(newFiles);
    setPhotoPreviews(newPreviews);
    
    if (newFiles.length > 0) {
      form.setValue("photoFile", newFiles[0]);
    } else {
      form.setValue("photoFile", null as any);
    }
  };

  // Signature canvas handlers - supports both mouse and touch
  const getEventPosition = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      // Touch event
      const touch = e.touches[0];
      return {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
      };
    } else {
      // Mouse event
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault(); // Prevent scrolling on touch
    setIsDrawing(true);
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    const pos = getEventPosition(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault(); // Prevent scrolling on touch
    if (!isDrawing) return;
    
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    const pos = getEventPosition(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    
    // Save signature as base64
    const canvas = signatureCanvasRef.current;
    if (canvas) {
      const signatureData = canvas.toDataURL();
      form.setValue("signatureData", signatureData);
    }
  };

  const clearSignature = () => {
    const canvas = signatureCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      form.setValue("signatureData", "");
    }
  };

  // Submit verification mutation
  const submitVerificationMutation = useMutation({
    mutationFn: async (data: any) => {
      const filesToUpload: File[] = (selectedFiles.length > 0 ? selectedFiles : [data.photoFile]).filter(Boolean);
      
      setVerificationStatus("uploading");
      
      // Step 1 & 2: Upload all photos and create verification events
      const uploadedPhotoUrls: string[] = [];
      
      for (let i = 0; i < filesToUpload.length; i++) {
        const photoFile = filesToUpload[i];
        
        const photoUrl = await uploadPhoto(photoFile, "private");
        uploadedPhotoUrls.push(photoUrl);
      }
      
      setVerificationStatus("verifying");
      
      // Step 3: Create verification events for each photo with GPS/EXIF validation
      const verificationEvents = [];
      for (const photoUrl of uploadedPhotoUrls) {
        const verificationEventData = {
          toteId: tote.id,
          eventType: "photo_timestamp_gps" as const,
          photoUrl,
          notes: data.notes || "",
        };
        
        const verificationEvent = await apiRequest(
          "POST",
          "/api/verification/events",
          verificationEventData
        );
        
        verificationEvents.push(verificationEvent);
      }
      
      const firstVerificationEvent = verificationEvents[0];
      
      // Step 4: If signature required, create signature event
      if (requiresSignature && "signatureData" in data && data.signatureData) {
        // Upload signature as a separate photo
        const signatureBlob = await (await fetch(data.signatureData)).blob();
        const signatureFile = new File([signatureBlob], "signature.png", { type: "image/png" });
        
        const signaturePhotoUrl = await uploadPhoto(signatureFile, "private", "signature.png");
        
        await apiRequest("POST", "/api/verification/events", {
          toteId: tote.id,
          eventType: "signature_capture" as const,
          photoUrl: signaturePhotoUrl,
          notes: `Signed by: ${(data as any).recipientName || (data as any).receptionistName || ""}`,
        });
      }
      
      // Step 5: Update tote status to indicate driver verification complete
      await apiRequest("PATCH", `/api/delivery/request/${tote.id}`, {
        driverVerifiedAt: new Date().toISOString(),
        status: "delivered",
      });
      
      return firstVerificationEvent;
    },
    onSuccess: () => {
      setVerificationStatus("success");
      
      // Invalidate all relevant queries to refresh UI
      if (driverProfileId) {
        queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfileId}/nearby-pickups`] }); queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfileId}/active`] }); queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfileId}/history`] });
        queryClient.invalidateQueries({ queryKey: [`/api/driver/${driverProfileId}/history`] });
      }
      queryClient.invalidateQueries({ queryKey: [`/api/totes/${tote.id}`] });
      
      toast({
        title: "Verification submitted",
        description: "Delivery verification has been recorded successfully.",
      });
      
      // Close dialog after 2 seconds
      setTimeout(() => {
        onOpenChange(false);
        // Reset form and status
        form.reset();
        setVerificationStatus("idle");
        setPhotoPreviews([]);
        setSelectedFiles([]);
      }, 2000);
    },
    onError: (error: Error) => {
      setVerificationStatus("error");
      toast({
        title: "Verification failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: any) => {
    // Validate minimum photos requirement
    const photoCount = selectedFiles.length > 0 ? selectedFiles.length : 1;
    if (requiresPhoto && minimumPhotos && photoCount < minimumPhotos) {
      toast({
        title: "Insufficient photos",
        description: `This delivery requires at least ${minimumPhotos} ${minimumPhotos === 1 ? 'photo' : 'photos'}. You have ${photoCount}.`,
        variant: "destructive",
      });
      return;
    }
    
    // Validate signature requirement (manual check as additional safety)
    if (requiresSignature && !data.signatureData) {
      toast({
        title: "Signature required",
        description: "Please capture the recipient's signature before submitting.",
        variant: "destructive",
      });
      return;
    }
    
    submitVerificationMutation.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Verify Delivery</DialogTitle>
          <DialogDescription>
            Complete the delivery verification for this tote request
          </DialogDescription>
        </DialogHeader>

        {/* Delivery Details */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-4 w-4" />
              Delivery Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-muted-foreground text-xs">Delivery Address</p>
                <p className="font-medium">{tote.dropoffLocation}</p>
              </div>
            </div>
            
            {tote.deliveryInstructions && (
              <div className="flex items-start gap-2">
                <FileText className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-muted-foreground text-xs">Instructions</p>
                  <p>{tote.deliveryInstructions}</p>
                </div>
              </div>
            )}
            
            <div className="flex flex-wrap gap-2 pt-2">
              <Badge variant="outline" className="flex items-center gap-1">
                {deliveryMethod === "person_handoff" && <User className="h-3 w-3" />}
                {deliveryMethod === "business_reception" && <Building2 className="h-3 w-3" />}
                {deliveryMethod === "unattended_dropoff" && <MapPin className="h-3 w-3" />}
                {deliveryMethod.replace("_", " ")}
              </Badge>
              {requiresSignature && (
                <Badge variant="secondary">Signature Required</Badge>
              )}
              {requiresPhoto && (
                <Badge variant="secondary">Photo Required ({minimumPhotos})</Badge>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Verification Form */}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Person Handoff Fields */}
            {deliveryMethod === "person_handoff" && (
              <FormField
                control={form.control}
                name="recipientName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Recipient Name *</FormLabel>
                    <FormControl>
                      <Input 
                        {...field} 
                        placeholder="Who received the delivery?"
                        data-testid="input-recipient-name"
                      />
                    </FormControl>
                    <FormDescription>
                      Name of the person who received the item
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Business Reception Fields */}
            {deliveryMethod === "business_reception" && (
              <>
                <FormField
                  control={form.control}
                  name="businessName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Business Name *</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          placeholder="Name of the business"
                          data-testid="input-business-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="receptionistName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Receptionist/Staff Name *</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          placeholder="Who accepted the delivery?"
                          data-testid="input-receptionist-name"
                        />
                      </FormControl>
                      <FormDescription>
                        Name of the staff member who accepted the delivery
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            {/* Photo Upload (always offered; required only when the requester asked for photo proof) */}
            {(
              <div className="space-y-3">
                <FormField
                  control={form.control}
                  name="photoFile"
                  render={({ field: { value, onChange, ...field } }) => (
                    <FormItem>
                      <FormLabel>{requiresPhoto ? "Delivery Photo *" : "Delivery Photo (optional)"}</FormLabel>
                      <FormControl>
                        <div className="space-y-3">
                          <Input
                            {...field}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            multiple={minimumPhotos > 1}
                            onChange={handlePhotoChange}
                            ref={fileInputRef}
                            className="cursor-pointer"
                            data-testid="input-photo-upload"
                          />
                          {photoPreviews.length > 0 && (
                            <div className="space-y-3">
                              <div className="text-sm text-muted-foreground">
                                {photoPreviews.length} {photoPreviews.length === 1 ? 'photo' : 'photos'} selected
                                {minimumPhotos && ` (minimum: ${minimumPhotos})`}
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                {photoPreviews.map((preview, index) => (
                                  <div key={index} className="relative">
                                    <img 
                                      src={preview} 
                                      alt={`Delivery preview ${index + 1}`} 
                                      className="w-full h-32 object-cover rounded-md border"
                                    />
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="destructive"
                                      className="absolute top-2 right-2"
                                      onClick={() => removePhoto(index)}
                                      aria-label={`Remove photo ${index + 1}`}
                                      data-testid={`button-remove-photo-${index}`}
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </FormControl>
                      <FormDescription>
                        Take the photo at the drop-off spot. If your phone keeps location data in photos, we use it to confirm the delivery.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            {/* Signature Capture */}
            {requiresSignature && (
              <div className="space-y-3">
                <FormLabel>Recipient Signature *</FormLabel>
                <div className="border rounded-md p-4 space-y-3">
                  <canvas
                    ref={signatureCanvasRef}
                    width={500}
                    height={150}
                    className="w-full border rounded cursor-crosshair bg-background touch-none"
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    data-testid="canvas-signature"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={clearSignature}
                    data-testid="button-clear-signature"
                  >
                    Clear Signature
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Ask the recipient to sign above
                </p>
              </div>
            )}

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (Optional)</FormLabel>
                  <FormControl>
                    <Textarea 
                      {...field} 
                      placeholder="Any additional notes about the delivery"
                      rows={3}
                      data-testid="input-notes"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Status Messages */}
            {verificationStatus === "success" && (
              <Alert className="border-green-600 bg-green-50 dark:bg-green-950">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-900 dark:text-green-100">
                  Verification submitted successfully! GPS and timestamp validated.
                </AlertDescription>
              </Alert>
            )}
            
            {verificationStatus === "error" && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Verification failed. Please ensure your photo includes GPS data and try again.
                </AlertDescription>
              </Alert>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitVerificationMutation.isPending}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitVerificationMutation.isPending || verificationStatus === "success"}
                data-testid="button-submit-verification"
              >
                {submitVerificationMutation.isPending ? (
                  <>
                    <Upload className="h-4 w-4 mr-2 animate-spin" />
                    {verificationStatus === "uploading" && "Uploading..."}
                    {verificationStatus === "verifying" && "Verifying..."}
                  </>
                ) : verificationStatus === "success" ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Verified
                  </>
                ) : (
                  "Submit Verification"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

// Main dialog component that handles loading and wraps VerificationForm
export function DeliveryVerificationDialog({ 
  open, 
  onOpenChange, 
  toteId,
  driverProfileId
}: DeliveryVerificationDialogProps) {
  // Fetch tote details
  const { data: tote, isLoading: isToteLoading } = useQuery<Tote>({
    queryKey: [`/api/totes/${toteId}`],
    enabled: open && !!toteId,
  });

  // Show loading state while tote data is being fetched
  if (isToteLoading || !tote) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-center py-12">
            <div className="text-muted-foreground">Loading delivery details...</div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // Render form with key based on delivery method to force re-mount when it changes
  // This ensures useForm is always initialized with the correct schema
  const formKey = `${tote.id}-${tote.deliveryMethod}-${tote.requiresSignature}`;
  
  return (
    <VerificationForm
      key={formKey}
      open={open}
      tote={tote}
      driverProfileId={driverProfileId}
      onOpenChange={onOpenChange}
    />
  );
}

