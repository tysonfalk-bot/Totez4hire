import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Users as UsersIcon, Package, Route, Bell, Clock, MapPinned } from "lucide-react";

const driverSteps = [
  {
    number: 1,
    icon: UsersIcon,
    title: "Sign Up as a Driver",
    description: "Create your driver profile and add your vehicle information. Complete our quick verification process.",
  },
  {
    number: 2,
    icon: Route,
    title: "Set Your Route Preferences",
    description: "Tell us about your driving patterns - whether you have regular routes, travel frequently with varying destinations, take random long-distance trips, or are just interested for future travel.",
  },
  {
    number: 3,
    icon: Bell,
    title: "Get Matched with Requests",
    description: "Receive notifications when delivery requests match your routes. See estimated detour details (extra miles and time) for each opportunity.",
  },
  {
    number: 4,
    icon: Package,
    title: "Deliver & Earn",
    description: "Accept deliveries that work for you, coordinate pickup and dropoff, and earn money while helping your community.",
  },
];

const requesterSteps = [
  {
    number: 1,
    icon: FileText,
    title: "Request a Tote",
    description: "Describe your item, enter pickup and dropoff locations, and specify when you need it delivered.",
  },
  {
    number: 2,
    icon: UsersIcon,
    title: "Get Matched with Drivers",
    description: "Our system matches you with drivers who might come your way - those already traveling your route, drivers with flexible schedules, or those planning trips in your area.",
  },
  {
    number: 3,
    icon: Clock,
    title: "Review Estimated Delivery Times",
    description: "See estimated delivery dates and times from each matched driver. Choose the option that works best for your schedule.",
  },
  {
    number: 4,
    icon: MapPinned,
    title: "Coordinate Meetup",
    description: "Suggest a convenient meetup location - whether it's a public place, your residence, or a business. Work with your driver to finalize details and receive your delivery.",
  },
];

export function HowItWorksSection() {
  return (
    <div className="py-16 px-4 bg-muted/30">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-4">How It Works</h2>
        <p className="text-center text-muted-foreground mb-12 max-w-2xl mx-auto">
          Whether you're looking to deliver or receive, Totes4Hire makes it simple to connect and coordinate
        </p>
        
        <Tabs defaultValue="requester" className="w-full">
          <TabsList className="grid w-full max-w-md mx-auto grid-cols-2 mb-8">
            <TabsTrigger value="requester" data-testid="tab-requester">For Requesters</TabsTrigger>
            <TabsTrigger value="driver" data-testid="tab-driver">For Drivers</TabsTrigger>
          </TabsList>
          
          <TabsContent value="requester" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {requesterSteps.map((step) => (
                <div key={step.number} className="relative" data-testid={`step-requester-${step.number}`}>
                  <Card className="h-full">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-bold flex-shrink-0">
                          {step.number}
                        </div>
                        <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                          <step.icon className="h-6 w-6 text-primary" />
                        </div>
                      </div>
                      <h3 className="text-xl font-semibold">{step.title}</h3>
                      <p className="text-muted-foreground leading-relaxed">{step.description}</p>
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          </TabsContent>
          
          <TabsContent value="driver" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {driverSteps.map((step) => (
                <div key={step.number} className="relative" data-testid={`step-driver-${step.number}`}>
                  <Card className="h-full">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-chart-2 text-white flex items-center justify-center text-xl font-bold flex-shrink-0">
                          {step.number}
                        </div>
                        <div className="w-12 h-12 bg-chart-2/10 rounded-lg flex items-center justify-center">
                          <step.icon className="h-6 w-6 text-chart-2" />
                        </div>
                      </div>
                      <h3 className="text-xl font-semibold">{step.title}</h3>
                      <p className="text-muted-foreground leading-relaxed">{step.description}</p>
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

