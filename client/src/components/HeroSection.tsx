import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import heroImage from "@assets/t4h-hero-dashboard-road.jpg";

export function HeroSection() {
  return (
    <>
      <div className="bg-amber-100 text-amber-950 dark:bg-amber-900 dark:text-amber-50 py-3 px-4 text-center border-b border-amber-300">
        <p className="text-sm md:text-base font-medium">
          <strong>Beta:</strong> Totes4Hire is in testing. No real payments are taken. Spot a problem? Use the{" "}
          <strong>Feedback</strong> button at the bottom of any page.
        </p>
      </div>
      
      <div className="relative h-[600px] flex items-center justify-center overflow-hidden">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${heroImage})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 to-black/50" />
      
      <div className="relative z-10 max-w-4xl mx-auto px-4 text-center">
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-6 tracking-tight">
          Skip the extra drive — someone's already passing by.
        </h1>
        <p className="text-lg md:text-xl text-white/90 mb-8 max-w-2xl mx-auto">
          Totes4Hire connects you with other drivers that can pick up what you need, and when you need it.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/request">
            <Button
              size="lg"
              variant="default"
              className="text-base"
              data-testid="button-need-delivery"
            >
              I Need a Delivery
            </Button>
          </Link>
          <Link href="/driver/register">
            <Button
              size="lg"
              variant="outline"
              className="text-base bg-background/10 backdrop-blur-sm border-white/30 text-white hover:bg-background/20"
              data-testid="button-become-driver"
            >
              Become a Driver
            </Button>
          </Link>
        </div>
      </div>
    </div>
    </>
  );
}

