import { Card, CardContent } from "@/components/ui/card";
import { Heart, Wrench, Briefcase, ShoppingBag, PackageSearch, Luggage, Music, Car, FileText, Building } from "lucide-react";

const useCases = [
  {
    icon: Heart,
    title: "Medical Supplies",
    description: "Urgent medications and equipment delivered fast to remote areas.",
  },
  {
    icon: Wrench,
    title: "Equipment Parts",
    description: "Critical farm or ranch equipment parts during harvest season.",
  },
  {
    icon: Car,
    title: "Auto Parts & Tires",
    description: "Car parts and tires when you need them urgently for repairs.",
  },
  {
    icon: ShoppingBag,
    title: "Groceries & Marketplace Items",
    description: "Fresh groceries or items purchased through marketplace apps.",
  },
  {
    icon: Music,
    title: "Music & Hobby Parts",
    description: "Instrument parts and specialty hobby equipment from distant suppliers.",
  },
  {
    icon: FileText,
    title: "Passports & Documents",
    description: "Time-sensitive passports and critical business documents.",
  },
  {
    icon: Luggage,
    title: "Lost Items",
    description: "Forgotten luggage or personal items delivered to remote locations.",
  },
  {
    icon: Building,
    title: "Business Equipment",
    description: "Critical business equipment and tools when downtime costs money.",
  },
];

export function UseCasesSection() {
  return (
    <div className="py-16 px-4">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-4">
          Real-World Scenarios
        </h2>
        <p className="text-center text-muted-foreground mb-12 max-w-2xl mx-auto">
          From medical emergencies to everyday needs, Totes4Hire connects rural communities when it matters most.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {useCases.map((useCase) => (
            <Card key={useCase.title} className="hover-elevate" data-testid={`card-usecase-${useCase.title.toLowerCase().replace(/\s+/g, '-')}`}>
              <CardContent className="p-6 space-y-3">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <useCase.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">{useCase.title}</h3>
                <p className="text-sm text-muted-foreground">{useCase.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

