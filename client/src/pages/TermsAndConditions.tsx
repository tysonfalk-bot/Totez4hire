import { Navbar } from "@/components/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Shield, FileText, UserCheck, Scale } from "lucide-react";

export default function TermsAndConditions() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <FileText className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Terms & Conditions</h1>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" data-testid="badge-terms-version">Version 1.0</Badge>
            <p className="text-sm text-muted-foreground">Last updated: October 2025</p>
          </div>
        </div>

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Important Notice
            </CardTitle>
          </CardHeader>
          <CardContent className="prose prose-sm dark:prose-invert max-w-none">
            <p className="text-base">
              This app serves only to connect willing drivers and requestors who can utilize their 
              willingness to pick up and deliver the item(s) requested.
            </p>
            <p className="text-base font-semibold">
              By using this platform and checking the acceptance box, you agree to the following terms. 
              These terms apply equally to Drivers and Requestors.
            </p>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                1. General Liability Waiver
              </CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none space-y-3">
              <p>
                Totes4Hire and its affiliates are not responsible for any loss, damage, theft, 
                destruction, or delay associated with any delivery. Drivers and Requestors use 
                this app at their own risk.
              </p>
              <p>
                No guarantee is made regarding delivery times, quality of service, or item condition.
              </p>
              <p>
                Delivery timelines are affected by uncontrollable factors such as traffic, weather, 
                or vehicle issues.
              </p>
              <p className="font-semibold">
                By proceeding, you assume full liability for the transaction.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                2. Prohibited Items
              </CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <p>Use of this service to transport the following is <strong>strictly prohibited</strong>:</p>
              <ul className="space-y-1">
                <li>Illegal items (under local, state, or federal law)</li>
                <li>Hazardous materials</li>
                <li>Explosives</li>
                <li>Flammable or radioactive items</li>
                <li>Items requiring specialized handling, permits, or licenses</li>
              </ul>
              <p className="font-semibold text-destructive">
                Attempted use for these purposes may result in permanent account suspension and 
                referral to law enforcement.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Food & Perishable Items Disclaimer</CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <p>Perishable food delivery is permitted only under the following conditions:</p>
              <ul className="space-y-1">
                <li>
                  The driver is solely responsible for transporting such items under appropriate 
                  conditions (e.g., coolers, ice packs).
                </li>
                <li>
                  The requestor must confirm that the driver is properly equipped before dispatch.
                </li>
                <li>
                  Totes4Hire is not responsible for spoilage, contamination, or degradation of 
                  food or drink items.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>4. Medical Item Disclaimer</CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <p>Medical items may be delivered through the platform. However:</p>
              <ul className="space-y-1">
                <li>
                  Totes4Hire assumes no responsibility for prescription status, legal possession, 
                  or usage of said items.
                </li>
                <li>
                  The driver assumes that the requestor is legally entitled to possession 
                  (e.g., via valid prescription).
                </li>
                <li>
                  Totes4Hire is not liable for improper or illegal usage.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-5 w-5" />
                5. Identification & Recordkeeping
              </CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <p>Both Drivers and Requestors must provide valid, verifiable identification during onboarding, including:</p>
              <ul className="space-y-1">
                <li>Government-issued driver's license (image upload required)</li>
                <li>Full name and current residential address</li>
                <li>Email and phone number</li>
              </ul>
              <p>
                This information is stored securely for internal verification and legal compliance purposes.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Scale className="h-5 w-5" />
                6. Dispute Procedure & Escalation
              </CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <p>
                If a Driver accepts a pickup, but fails to deliver the item within a reasonable 
                timeframe, and becomes non-responsive to documented in-app messages from the Requestor:
              </p>
              <ul className="space-y-1">
                <li>The Requestor may open a dispute ticket within the app.</li>
                <li>
                  If the dispute is valid and communication fails after a defined time window 
                  (e.g., 24–48 hours), Totes4Hire will release the Driver's identifying information 
                  to the Requestor for legal or civil recourse.
                </li>
                <li>
                  This may include name, address, and submitted driver's license image.
                </li>
                <li>
                  Totes4Hire will also provide this information to law enforcement, if warranted.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>7. Acceptance Logging & Consent</CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <p>By checking the acceptance box, you affirm that you have read, understood, and agree to all Terms & Conditions.</p>
              <ul className="space-y-1">
                <li>Your acceptance is timestamped and logged with your IP address.</li>
                <li>
                  Both Drivers and Requestors are required to check this box upon account creation, 
                  and again before each delivery transaction.
                </li>
                <li>A version history of accepted Terms is retained for reference.</li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-8 border-primary">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground text-center">
              If you have questions about these Terms & Conditions, please contact us before using the platform.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

