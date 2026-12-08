import { useState } from "react";
import { DeliveryRequestCard } from "./DeliveryRequestCard";
import { DeliveryRequestDetail } from "./DeliveryRequestDetail";

// todo: remove mock functionality
const mockRequests = [
  {
    id: "1",
    pickupLocation: "Reno, NV",
    dropoffLocation: "Elko, NV",
    itemDescription: "Medical supplies - urgent insulin",
    size: "Small box",
    weight: "5 lbs",
    timeframe: "Next 24 hours",
    priceRange: "$40-$60",
    status: "posted" as const,
    addedMiles: 10,
    addedTime: 15,
  },
  {
    id: "2",
    pickupLocation: "Carson City, NV",
    dropoffLocation: "Fallon, NV",
    itemDescription: "Tractor part - PTO shaft",
    size: "Medium box",
    weight: "25 lbs",
    timeframe: "Next 48 hours",
    priceRange: "$30-$45",
    status: "matched" as const,
    addedMiles: 12,
    addedTime: 18,
  },
  {
    id: "3",
    pickupLocation: "Las Vegas, NV",
    dropoffLocation: "Tonopah, NV",
    itemDescription: "Wedding suit left behind",
    size: "Garment bag",
    weight: "8 lbs",
    timeframe: "Next 12 hours",
    priceRange: "$60-$80",
    status: "in-transit" as const,
    addedMiles: 20,
    addedTime: 28,
  },
];

export function DeliveryRequestsGrid() {
  const [selectedRequest, setSelectedRequest] = useState<typeof mockRequests[0] | null>(null);

  return (
    <div className="py-16 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold">What delivery requests look like</h2>
            <p className="text-muted-foreground mt-2">
              Sample requests for illustration. <a href="/requests" className="underline text-primary">Browse live requests</a>.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mockRequests.map((request) => (
            <DeliveryRequestCard
              key={request.id}
              {...request}
              onViewDetails={() => setSelectedRequest(request)}
            />
          ))}
        </div>
      </div>

      {selectedRequest && (
        <DeliveryRequestDetail
          open={!!selectedRequest}
          onOpenChange={(open) => !open && setSelectedRequest(null)}
          {...selectedRequest}
        />
      )}
    </div>
  );
}

