import { Zap, DollarSign, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const benefits = [
  {
    icon: Zap,
    title: "Fast",
    description: "Get deliveries within hours, not days. Connect with drivers already on your route.",
  },
  {
    icon: DollarSign,
    title: "Affordable",
    description: "Save money by sharing rides with items. Pay a fraction of traditional courier costs.",
  },
  {
    icon: Users,
    title: "Community-Driven",
    description: "Support local drivers and build trust within your rural community.",
  },
];

export function BenefitsSection() {
  return (
    <div className="py-16 px-4">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-12">
          Why Choose Totes4Hire?
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {benefits.map((benefit) => (
            <Card key={benefit.title} data-testid={`card-benefit-${benefit.title.toLowerCase()}`}>
              <CardContent className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                  <benefit.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">{benefit.title}</h3>
                <p className="text-muted-foreground">{benefit.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

