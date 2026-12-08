import { useState } from "react";
import { Link } from "wouter";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ExternalLink } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface TermsAcceptanceCheckboxProps {
  userId: string;
  userType: "driver" | "requestor";
  context: "registration" | "delivery_acceptance" | "driver_acceptance";
  deliveryRequestId?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}

export function TermsAcceptanceCheckbox({
  userId,
  userType,
  context,
  deliveryRequestId,
  checked,
  onCheckedChange,
  className = ""
}: TermsAcceptanceCheckboxProps) {
  const [dialogOpen, setDialogOpen] = useState(false);

  const acceptTermsMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/terms/accept", {
        userId,
        userType,
        context,
        deliveryRequestId: deliveryRequestId || null,
        termsVersion: "v1.0"
      });
    }
  });

  const handleCheckboxChange = async (newChecked: boolean) => {
    if (newChecked) {
      try {
        await acceptTermsMutation.mutateAsync();
        onCheckedChange(true);
      } catch (error) {
        console.error("Failed to log terms acceptance:", error);
        onCheckedChange(false);
      }
    } else {
      onCheckedChange(false);
    }
  };

  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <Checkbox
        id="terms-acceptance"
        checked={checked}
        onCheckedChange={handleCheckboxChange}
        data-testid="checkbox-terms-acceptance"
      />
      <div className="space-y-1 flex-1">
        <Label
          htmlFor="terms-acceptance"
          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
        >
          I agree to the{" "}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                className="text-primary hover:underline inline-flex items-center gap-1"
                data-testid="button-view-terms-modal"
                onClick={(e) => {
                  e.preventDefault();
                  setDialogOpen(true);
                }}
              >
                Terms & Conditions (v1.0)
                <ExternalLink className="h-3 w-3" />
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[80vh]">
              <DialogHeader>
                <DialogTitle>Terms & Conditions</DialogTitle>
                <DialogDescription>
                  Please read and understand these terms before accepting.
                </DialogDescription>
              </DialogHeader>
              <ScrollArea className="h-[60vh] pr-4">
                <div className="space-y-4 text-sm">
                  <p className="font-semibold">
                    This app serves only to connect willing drivers and requestors who can utilize 
                    their willingness to pick up and deliver the item(s) requested.
                  </p>

                  <div>
                    <h4 className="font-semibold mb-2">1. General Liability Waiver</h4>
                    <p className="text-muted-foreground">
                      Totes4Hire and its affiliates are not responsible for any loss, damage, theft, 
                      destruction, or delay associated with any delivery. Drivers and Requestors use 
                      this app at their own risk. No guarantee is made regarding delivery times, 
                      quality of service, or item condition.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">2. Prohibited Items</h4>
                    <p className="text-muted-foreground mb-2">
                      Use of this service to transport the following is <strong>strictly prohibited</strong>:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-muted-foreground ml-4">
                      <li>Illegal items (under local, state, or federal law)</li>
                      <li>Hazardous materials</li>
                      <li>Explosives</li>
                      <li>Flammable or radioactive items</li>
                      <li>Items requiring specialized handling, permits, or licenses</li>
                    </ul>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">3. Food & Perishable Items Disclaimer</h4>
                    <p className="text-muted-foreground">
                      The driver is solely responsible for transporting perishable items under 
                      appropriate conditions. Totes4Hire is not responsible for spoilage, 
                      contamination, or degradation of food or drink items.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">4. Medical Item Disclaimer</h4>
                    <p className="text-muted-foreground">
                      Totes4Hire assumes no responsibility for prescription status, legal possession, 
                      or usage of medical items. The driver assumes that the requestor is legally 
                      entitled to possession.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">5. Identification & Recordkeeping</h4>
                    <p className="text-muted-foreground mb-2">
                      Both Drivers and Requestors must provide valid, verifiable identification 
                      during onboarding, including:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-muted-foreground ml-4">
                      <li>Government-issued driver's license (image upload required)</li>
                      <li>Full name and current residential address</li>
                      <li>Email and phone number</li>
                    </ul>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">6. Dispute Procedure & Escalation</h4>
                    <p className="text-muted-foreground">
                      If a Driver accepts a pickup but fails to deliver within a reasonable timeframe 
                      and becomes non-responsive, the Requestor may open a dispute ticket. If valid, 
                      Totes4Hire may release the Driver's identifying information to the Requestor 
                      for legal or civil recourse.
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">7. Acceptance Logging & Consent</h4>
                    <p className="text-muted-foreground">
                      Your acceptance is timestamped and logged with your IP address. Both Drivers 
                      and Requestors are required to accept these terms upon account creation and 
                      before each delivery transaction.
                    </p>
                  </div>

                  <div className="pt-4 border-t">
                    <Link href="/policies">
                      <Button variant="outline" size="sm" className="w-full" data-testid="button-view-full-terms">
                        View Full Terms & Conditions
                      </Button>
                    </Link>
                  </div>
                </div>
              </ScrollArea>
            </DialogContent>
          </Dialog>
        </Label>
        <p className="text-xs text-muted-foreground">
          Your acceptance is logged with timestamp and IP address for legal compliance.
        </p>
      </div>
    </div>
  );
}

