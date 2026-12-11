import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import backgroundImage from "@assets/t4h-rainbow-highway.jpg";

export function CTASection() {
  return (
    <div className="relative py-20 px-4 overflow-hidden">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${backgroundImage})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 to-black/70" />
      <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
        <h2 className="text-3xl md:text-4xl font-bold text-white">
          Ready to Get Started?
        </h2>
        <p className="text-lg text-white/90 max-w-2xl mx-auto">
          Join our community of drivers and users making rural deliveries faster, 
          more affordable, and more reliable.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
          <Link href="/request">
            <Button
              size="lg"
              variant="default"
              className="text-base"
              data-testid="button-cta-post-request"
            >
              Post a Request
            </Button>
          </Link>
          <Link href="/driver/register">
            <Button
              size="lg"
              variant="outline"
              className="text-base bg-background/10 backdrop-blur-sm border-white/30 text-white hover:bg-background/20"
              data-testid="button-cta-sign-up-driver"
            >
              Sign Up as Driver
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

