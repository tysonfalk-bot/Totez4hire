import { DollarSign, Car, Heart } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import backgroundImage from "@assets/nevada-mountain-curve.jpg";

const driverBenefits = [
  {
    icon: DollarSign,
    title: "Offset Your Travel Costs",
    description: "Turn your regular commute or road trip into extra income. Deliver items along routes you're already driving and cover gas, tolls, and more.",
  },
  {
    icon: Car,
    title: "Reduce Traffic & Emissions",
    description: "Fill empty seats and cargo space instead of adding more vehicles to the road. Make your trip more efficient and eco-friendly.",
  },
  {
    icon: Heart,
    title: "Help Your Neighbors",
    description: "Be part of a smarter, more helpful community. Support rural neighbors who need urgent deliveries when traditional services fall short.",
  },
];

export function WhyDriversSection() {
  return (
    <div className="relative py-16 px-4 overflow-hidden">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${backgroundImage})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-background/95 via-background/90 to-background/95" />
      <div className="relative z-10 max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold mb-4">
            Why Drivers Choose Totes4Hire
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Join thousands of drivers who are earning extra income while making a difference in their communities
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {driverBenefits.map((benefit) => (
            <Card key={benefit.title} className="hover-elevate" data-testid={`card-driver-benefit-${benefit.title.toLowerCase().replace(/\s+/g, '-')}`}>
              <CardContent className="p-6 text-center space-y-4">
                <div className="mx-auto w-14 h-14 bg-chart-2/10 rounded-lg flex items-center justify-center">
                  <benefit.icon className="h-7 w-7 text-chart-2" />
                </div>
                <h3 className="text-xl font-semibold">{benefit.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{benefit.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="text-center">
          <Link href="/driver/register">
            <Button size="lg" className="text-base" data-testid="button-why-drivers-cta">
              Start Earning Today
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

