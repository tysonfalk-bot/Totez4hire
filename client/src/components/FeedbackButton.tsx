import { useState } from "react";
import { useLocation } from "wouter";
import { MessageCircleHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";

/** Floating "Feedback" button shown on every page during the beta. */
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"bug" | "idea" | "general">("bug");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const [location] = useLocation();
  // The tap-through flows are full screen with a big button at the bottom, so the floating button is left out there.
  const inFlow = location === "/request" || location === "/driver/register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (message.trim().length < 3) {
      setError("Please tell us a little more.");
      return;
    }
    setSending(true);
    try {
      await apiRequest("POST", "/api/feedback", {
        kind,
        message,
        email: isAuthenticated ? "" : email,
        pageUrl: window.location.pathname,
      });
      toast({ title: "Thank you!", description: "Your feedback was sent to the Totes4Hire team." });
      setMessage("");
      setEmail("");
      setOpen(false);
    } catch (err: any) {
      setError(err.message || "Couldn't send feedback. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (inFlow) return null;
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="fixed bottom-3 right-3 sm:bottom-4 sm:left-4 sm:right-auto z-[1100] shadow-lg rounded-full h-11 w-11 p-0 sm:h-9 sm:w-auto sm:px-4 opacity-90 hover:opacity-100"
        aria-label="Send feedback"
        data-testid="button-feedback"
      >
        <MessageCircleHeart className="h-5 w-5 sm:h-4 sm:w-4 sm:mr-2" aria-hidden="true" />
        <span className="hidden sm:inline">Feedback</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Send beta feedback</DialogTitle>
              <DialogDescription>
                Tell us what broke, what was confusing, or what you'd like to see. We read every message.
              </DialogDescription>
            </DialogHeader>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">What kind of feedback?</legend>
              <RadioGroup value={kind} onValueChange={(v) => setKind(v as any)} className="flex flex-wrap gap-4">
                {[
                  ["bug", "Something's broken"],
                  ["idea", "An idea"],
                  ["general", "Other"],
                ].map(([value, label]) => (
                  <div key={value} className="flex items-center gap-2">
                    <RadioGroupItem value={value} id={`fb-${value}`} />
                    <Label htmlFor={`fb-${value}`}>{label}</Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="fb-message">Your feedback</Label>
              <Textarea
                id="fb-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={4000}
                required
                aria-invalid={!!error}
                aria-describedby={error ? "fb-error" : undefined}
                data-testid="input-feedback-message"
              />
            </div>
            {!isAuthenticated && (
              <div className="space-y-2">
                <Label htmlFor="fb-email">Email (optional, if you'd like a reply)</Label>
                <Input id="fb-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            )}
            {error && (
              <p id="fb-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={sending} data-testid="button-send-feedback">
                {sending ? "Sending…" : "Send feedback"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
