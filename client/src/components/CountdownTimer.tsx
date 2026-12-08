import { useState, useEffect } from "react";
import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface CountdownTimerProps {
  targetDate: Date | string;
  label?: string;
  variant?: "default" | "urgent" | "warning";
  showIcon?: boolean;
}

interface TimeRemaining {
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  total: number; // Total milliseconds
}

function calculateTimeRemaining(targetDate: Date): TimeRemaining {
  const now = new Date();
  const target = new Date(targetDate);
  const total = target.getTime() - now.getTime();

  if (total <= 0) {
    return { months: 0, days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 };
  }

  const seconds = Math.floor(total / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 31);

  return {
    months,
    days: days % 31,
    hours: hours % 24,
    minutes: minutes % 60,
    seconds: seconds % 60,
    total,
  };
}

function formatCountdown(time: TimeRemaining): string {
  if (time.total <= 0) {
    return "Pickup time passed";
  }

  // More than 31 days: show months
  if (time.months > 0) {
    return `${time.months}mo ${time.days}d`;
  }

  // 31 days down to 48 hours: show days
  if (time.days > 2 || (time.days === 2 && time.hours === 0)) {
    return `${time.days}d ${time.hours}h`;
  }

  // Less than 48 hours: show hours and minutes
  if (time.days > 0 || time.hours >= 1) {
    return `${time.days * 24 + time.hours}h ${time.minutes}m`;
  }

  // Less than 1 hour: show minutes
  return `${time.minutes}m`;
}

function getVariantForTime(time: TimeRemaining): "default" | "urgent" | "warning" {
  if (time.total <= 0) return "urgent";
  
  const hoursRemaining = time.total / (1000 * 60 * 60);
  
  if (hoursRemaining < 2) return "urgent"; // Red
  if (hoursRemaining < 12) return "warning"; // Yellow
  return "default"; // Normal
}

export function CountdownTimer({
  targetDate,
  label = "Pickup in",
  variant,
  showIcon = true,
}: CountdownTimerProps) {
  const [timeRemaining, setTimeRemaining] = useState<TimeRemaining>(() =>
    calculateTimeRemaining(new Date(targetDate))
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeRemaining(calculateTimeRemaining(new Date(targetDate)));
    }, 1000); // Update every second

    return () => clearInterval(interval);
  }, [targetDate]);

  const displayVariant = variant || getVariantForTime(timeRemaining);
  const formattedTime = formatCountdown(timeRemaining);

  // Map variant to badge variant
  const badgeVariant = displayVariant === "urgent" 
    ? "destructive" 
    : displayVariant === "warning"
    ? "secondary"
    : "default";

  return (
    <div className="flex items-center gap-1.5" data-testid="countdown-timer">
      {showIcon && <Clock className="h-3.5 w-3.5 text-muted-foreground" />}
      <Badge variant={badgeVariant} className="text-xs font-medium">
        {label}: {formattedTime}
      </Badge>
    </div>
  );
}

