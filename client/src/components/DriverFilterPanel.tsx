import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Car, 
  X,
  MapPin,
  Radio,
  Filter,
  ChevronDown,
  ChevronRight
} from 'lucide-react';

export interface DriverFilterState {
  vehicleTypes: string[];
  pickupRadiusRanges: string[];
  statuses: string[];
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}

interface FilterCategory {
  id: string;
  label: string;
  icon: any;
  options: FilterOption[];
}

interface FilterOption {
  id: string;
  label: string;
  value: string;
  count?: number;
}

interface DriverFilterPanelProps {
  filters: DriverFilterState;
  onFiltersChange: (filters: DriverFilterState) => void;
  totalDrivers: number;
  filteredCount: number;
}

const VEHICLE_TYPE_OPTIONS: FilterOption[] = [
  { id: 'sedan', label: 'Sedan', value: 'sedan' },
  { id: 'suv', label: 'SUV', value: 'suv' },
  { id: 'pickup', label: 'Pickup Truck', value: 'pickup' },
  { id: 'van', label: 'Van', value: 'van' },
  { id: 'truck_trailer', label: 'Truck + Trailer', value: 'truck_trailer' },
  { id: 'semi', label: 'Semi Truck', value: 'semi' },
];

const PICKUP_RADIUS_OPTIONS: FilterOption[] = [
  { id: '0-10', label: '0-10 miles', value: '0-10' },
  { id: '10-25', label: '10-25 miles', value: '10-25' },
  { id: '25-50', label: '25-50 miles', value: '25-50' },
  { id: '50-plus', label: '50+ miles', value: '50-plus' },
];

const STATUS_OPTIONS: FilterOption[] = [
  { id: 'open_for_deliveries', label: 'Open for Deliveries', value: 'open_for_deliveries' },
  { id: 'actively_driving', label: 'Actively Driving', value: 'actively_driving' },
];

const SORT_OPTIONS: FilterOption[] = [
  { id: 'radius', label: 'Pickup Radius', value: 'radius' },
];

export function DriverFilterPanel({ 
  filters, 
  onFiltersChange, 
  totalDrivers,
  filteredCount 
}: DriverFilterPanelProps) {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(['vehicle-types', 'pickup-radius'])
  );

  const toggleCategory = (categoryId: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryId)) {
      newExpanded.delete(categoryId);
    } else {
      newExpanded.add(categoryId);
    }
    setExpandedCategories(newExpanded);
  };

  const toggleFilter = (category: 'vehicleTypes' | 'pickupRadiusRanges' | 'statuses', value: string) => {
    const currentValues = filters[category];
    const newValues = currentValues.includes(value)
      ? currentValues.filter(v => v !== value)
      : [...currentValues, value];
    
    onFiltersChange({
      ...filters,
      [category]: newValues
    });
  };

  const clearAllFilters = () => {
    onFiltersChange({
      vehicleTypes: [],
      pickupRadiusRanges: [],
      statuses: [],
      sortBy: 'radius',
      sortOrder: 'asc'
    });
  };

  const activeFilterCount = 
    filters.vehicleTypes.length +
    filters.pickupRadiusRanges.length +
    filters.statuses.length;

  const FilterCategorySection = ({ 
    id, 
    label, 
    icon: Icon, 
    options, 
    filterKey 
  }: { 
    id: string; 
    label: string; 
    icon: any; 
    options: FilterOption[]; 
    filterKey: 'vehicleTypes' | 'pickupRadiusRanges' | 'statuses';
  }) => {
    const isExpanded = expandedCategories.has(id);
    const selectedCount = filters[filterKey].length;

    return (
      <div data-testid={`filter-category-${id}`}>
        <button
          onClick={() => toggleCategory(id)}
          className="flex items-center justify-between w-full py-2 px-1 hover-elevate active-elevate-2 rounded-md"
          data-testid={`button-toggle-${id}`}
        >
          <div className="flex items-center gap-2">
            <Icon className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm font-medium">{label}</span>
            {selectedCount > 0 && (
              <Badge variant="secondary" className="text-xs" data-testid={`badge-count-${id}`}>
                {selectedCount}
              </Badge>
            )}
          </div>
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
        
        {isExpanded && (
          <div className="pl-6 py-2 space-y-2">
            {options.map(option => (
              <div key={option.id} className="flex items-center space-x-2">
                <Checkbox
                  id={`${id}-${option.id}`}
                  checked={filters[filterKey].includes(option.value)}
                  onCheckedChange={() => toggleFilter(filterKey, option.value)}
                  data-testid={`checkbox-${id}-${option.id}`}
                />
                <Label
                  htmlFor={`${id}-${option.id}`}
                  className="text-sm font-normal cursor-pointer flex-1"
                >
                  {option.label}
                  {option.count !== undefined && (
                    <span className="text-muted-foreground ml-1">({option.count})</span>
                  )}
                </Label>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <Card className="h-full flex flex-col" data-testid="driver-filter-panel">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-primary" />
            <CardTitle className="text-lg">Filters</CardTitle>
          </div>
          {activeFilterCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
              className="text-xs"
              data-testid="button-clear-filters"
            >
              <X className="w-3 h-3 mr-1" />
              Clear All
            </Button>
          )}
        </div>
        
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Showing {filteredCount} of {totalDrivers} drivers
          </span>
          {activeFilterCount > 0 && (
            <Badge variant="secondary" data-testid="badge-active-filters">
              {activeFilterCount} active
            </Badge>
          )}
        </div>
      </CardHeader>

      <ScrollArea className="flex-1">
        <CardContent className="space-y-4">
          
          {/* Sort By */}
          <div className="space-y-2">
            <Label className="text-sm font-medium flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Sort By
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Select
                value={filters.sortBy}
                onValueChange={(value) => onFiltersChange({ ...filters, sortBy: value })}
              >
                <SelectTrigger data-testid="select-sort-by" aria-label="Sort drivers by">
                  <SelectValue placeholder="Sort by..." />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map(option => (
                    <SelectItem key={option.id} value={option.value} data-testid={`option-sort-${option.id}`}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Select
                value={filters.sortOrder}
                onValueChange={(value: 'asc' | 'desc') => onFiltersChange({ ...filters, sortOrder: value })}
              >
                <SelectTrigger data-testid="select-sort-order" aria-label="Sort order">
                  <SelectValue placeholder="Order..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc" data-testid="option-order-asc">Ascending</SelectItem>
                  <SelectItem value="desc" data-testid="option-order-desc">Descending</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          {/* Vehicle Types */}
          <FilterCategorySection
            id="vehicle-types"
            label="Vehicle Type"
            icon={Car}
            options={VEHICLE_TYPE_OPTIONS}
            filterKey="vehicleTypes"
          />

          <Separator />

          {/* Pickup Radius */}
          <FilterCategorySection
            id="pickup-radius"
            label="Pickup Radius"
            icon={MapPin}
            options={PICKUP_RADIUS_OPTIONS}
            filterKey="pickupRadiusRanges"
          />

          <Separator />

          {/* Driver Status */}
          <FilterCategorySection
            id="driver-status"
            label="Driver Status"
            icon={Radio}
            options={STATUS_OPTIONS}
            filterKey="statuses"
          />
        </CardContent>
      </ScrollArea>
    </Card>
  );
}

