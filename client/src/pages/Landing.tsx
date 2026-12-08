import { useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Navbar } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";
import { BenefitsSection } from "@/components/BenefitsSection";
import { WhyDriversSection } from "@/components/WhyDriversSection";
import { HowItWorksSection } from "@/components/HowItWorksSection";
import { UseCasesSection } from "@/components/UseCasesSection";
import { DeliveryRequestsGrid } from "@/components/DeliveryRequestsGrid";
import { DriversGrid } from "@/components/DriversGrid";
import { CTASection } from "@/components/CTASection";
import { Footer } from "@/components/Footer";

export default function Landing() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  // Check if logged-in user has a driver profile
  const { data: driverProfile } = useQuery({
    queryKey: [`/api/driver/profile/${user?.id}`],
    enabled: isAuthenticated && !!user?.id,
    queryFn: async () => {
      const response = await fetch(`/api/driver/profile/${user?.id}`, {
        credentials: "include",
      });
      // Return null if driver profile doesn't exist (404)
      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        throw new Error(`Failed to fetch driver profile: ${response.statusText}`);
      }
      return response.json();
    },
  });

  useEffect(() => {
    // Redirect authenticated drivers to their dashboard
    if (!isLoading && isAuthenticated && driverProfile) {
      setLocation("/driver/dashboard");
    }
  }, [isAuthenticated, isLoading, driverProfile, setLocation]);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main id="main-content" tabIndex={-1}>
      <HeroSection />
      <BenefitsSection />
      <WhyDriversSection />
      <div id="how-it-works">
        <HowItWorksSection />
      </div>
      <div id="use-cases">
        <UseCasesSection />
      </div>
      <DeliveryRequestsGrid />
      <div id="for-drivers">
        <DriversGrid />
      </div>
      <CTASection />
      </main>
      <Footer />
    </div>
  );
}

