import { useState } from "react";
import { ShieldCheck, Check, Camera } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ObjectUploader } from "@/components/ObjectUploader";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { BRAND } from "@/lib/brand";

type Profile = {
  id: string;
  userId: string;
  profilePhotoUrl?: string | null;
  licensePhotoFrontUrl?: string | null;
  licensePhotoBackUrl?: string | null;
  verificationPhotoUrl?: string | null;
};

const ITEMS = [
  { key: "licensePhotoFrontUrl", label: "License, front", visibility: "private" as const, required: true },
  { key: "licensePhotoBackUrl", label: "License, back", visibility: "private" as const, required: true },
  { key: "verificationPhotoUrl", label: "Selfie holding your license", visibility: "private" as const, required: true },
  { key: "profilePhotoUrl", label: "Profile photo (optional)", visibility: "public" as const, required: false },
] as const;

/** Photo ID check that quick signup leaves for later. Needed before a driver can accept a tote. */
export function needsIdCheck(p?: Profile | null) {
  return !!p && (!p.licensePhotoFrontUrl || !p.licensePhotoBackUrl || !p.verificationPhotoUrl);
}

export function DriverIdCheck({ profile }: { profile: Profile }) {
  const [error, setError] = useState("");
  const done = ITEMS.filter((it) => it.required && profile[it.key]).length;

  async function save(key: string, url: string) {
    setError("");
    try {
      await apiRequest("PATCH", `/api/driver/profile/${profile.id}`, { [key]: url });
      await queryClient.invalidateQueries({ queryKey: [`/api/driver/profile/${profile.userId}`] });
    } catch (e: any) {
      setError(e.message || "Couldn't save that photo");
    }
  }

  return (
    <Card className="mb-6 border-orange-400/60 bg-orange-50 dark:bg-orange-950/30" data-testid="card-id-check">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start gap-3 mb-4">
          <ShieldCheck className="h-6 w-6 text-orange-600 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-bold text-lg leading-tight">Finish your ID check to start accepting {BRAND.itemPlural}</h2>
            <p className="text-sm text-muted-foreground">{done} of 3 done. About 2 minutes. Only our team sees your license.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {ITEMS.map((it) => {
            const has = !!profile[it.key];
            return (
              <div key={it.key} className={`rounded-xl border p-3 flex flex-col gap-2 ${has ? "border-green-500/60 bg-green-50 dark:bg-green-950/30" : "bg-background"}`}>
                <span className="text-sm font-medium leading-snug flex items-center gap-1.5">
                  {has && <Check className="h-4 w-4 text-green-600" aria-hidden="true" />}
                  {it.label}
                </span>
                <ObjectUploader
                  visibility={it.visibility}
                  onUploaded={(urls) => urls[0] && save(it.key, urls[0])}
                  onError={setError}
                  buttonVariant={has ? "ghost" : "default"}
                  buttonClassName="w-full"
                >
                  <Camera className="h-4 w-4 mr-1.5" aria-hidden="true" />
                  {has ? "Retake" : "Add photo"}
                </ObjectUploader>
              </div>
            );
          })}
        </div>
        {error && <p role="alert" className="text-sm text-destructive mt-3">{error}</p>}
      </CardContent>
    </Card>
  );
}
