import { DriverCard } from "./DriverCard";

// todo: remove mock functionality
const mockDrivers = [
  {
    id: "1",
    name: "Sarah Johnson",
    verified: true,
    rating: 4.8,
    reviewCount: 24,
    vehicleInfo: "2020 Ford F-150 Pickup",
    routeFrom: "Reno, NV",
    routeTo: "Elko, NV",
    availability: "Available today",
    addedMiles: 8,
    addedTime: 12,
  },
  {
    id: "2",
    name: "Mike Davis",
    verified: true,
    rating: 4.9,
    reviewCount: 38,
    vehicleInfo: "2019 Chevy Silverado",
    routeFrom: "Las Vegas, NV",
    routeTo: "Tonopah, NV",
    availability: "Available tomorrow",
    addedMiles: 15,
    addedTime: 22,
  },
  {
    id: "3",
    name: "Emily Rodriguez",
    verified: false,
    rating: 4.6,
    reviewCount: 12,
    vehicleInfo: "2021 Ram 1500",
    routeFrom: "Carson City, NV",
    routeTo: "Fallon, NV",
    availability: "Available this week",
    addedMiles: 5,
    addedTime: 8,
  },
];

export function DriversGrid() {
  return (
    <div className="py-16 px-4 bg-muted/30">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold">What driver profiles look like</h2>
            <p className="text-muted-foreground mt-2">
              Sample profiles for illustration. <a href="/drivers" className="underline text-primary">See real drivers on the map</a>.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mockDrivers.map((driver) => (
            <DriverCard
              key={driver.id}
              {...driver}
              onMessage={() => { window.location.href = "/drivers"; }}
              onRequestDelivery={() => { window.location.href = "/request"; }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

