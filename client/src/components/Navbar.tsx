import { Button } from "@/components/ui/button";
import { Menu, User as UserIcon, LogOut, Package } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Logo } from "@/components/Logo";

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, isAuthenticated, isLoading } = useAuth();
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const logoutMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/auth/logout", {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/session"] });
      setLocation("/");
    },
  });

  const NavLinks = () => (
    <>
      <Link
        href="/"
        className="text-sm font-medium hover:text-primary transition-colors"
        onClick={() => setOpen(false)}
        data-testid="link-home"
      >
        Home
      </Link>
      <Link
        href="/requests"
        className="text-sm font-medium hover:text-primary transition-colors"
        onClick={() => setOpen(false)}
        data-testid="link-requests"
      >
        Browse Requests
      </Link>
      <Link
        href="/drivers"
        className="text-sm font-medium hover:text-primary transition-colors"
        onClick={() => setOpen(false)}
        data-testid="link-drivers-map"
      >
        Browse Drivers
      </Link>
      <Link
        href="/routes"
        className="text-sm font-medium hover:text-primary transition-colors"
        onClick={() => setOpen(false)}
        data-testid="link-routes-map"
      >
        Drivers on the Road
      </Link>
      {isAuthenticated && (
        <Link
          href="/my-totes"
          className="text-sm font-medium hover:text-primary transition-colors"
          onClick={() => setOpen(false)}
          data-testid="link-my-totes"
        >
          My Totes
        </Link>
      )}
      {isAuthenticated && user?.isDriver && (
        <Link
          href="/driver/dashboard"
          className="text-sm font-medium hover:text-primary transition-colors"
          onClick={() => setOpen(false)}
          data-testid="link-driver-dashboard"
        >
          Driver Dashboard
        </Link>
      )}
      <Link
        href="/policies"
        className="text-sm font-medium hover:text-primary transition-colors"
        onClick={() => setOpen(false)}
        data-testid="link-policies"
      >
        Policies
      </Link>
    </>
  );

  return (
    <nav aria-label="Main" className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity" data-testid="link-logo-home">
          <Logo size={40} />
          <span className="sr-only">Totes4Hire home</span>
        </Link>

        <div className="hidden md:flex items-center gap-6">
          <NavLinks />
        </div>

        <div className="flex items-center gap-2">
          {/* Bright CTA box for posting requests - only visible when not logged in and not on request page */}
          {!isLoading && !isAuthenticated && location !== '/request' && (
            <div className="hidden md:block mr-2">
              <Button
                onClick={() => setLocation("/request")}
                className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-200 gap-2"
                data-testid="button-post-request-cta"
              >
                <Package className="h-4 w-4" />
                Post a Request
              </Button>
            </div>
          )}
          
          <div className="hidden md:flex items-center gap-2">
            {!isLoading && !isAuthenticated && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLocation("/login")}
                  data-testid="button-login"
                >
                  Log In
                </Button>
                <Button
                  size="sm"
                  onClick={() => setLocation("/signup")}
                  data-testid="button-signup"
                >
                  Sign Up
                </Button>
              </>
            )}
            {isAuthenticated && user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2" data-testid="button-user-menu">
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={user.profileImageUrl || undefined} />
                      <AvatarFallback className="text-xs">
                        {user.firstName?.[0] || user.email?.[0] || <UserIcon className="h-4 w-4" />}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden lg:inline font-medium">{user.firstName || user.email}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium">{user.firstName || user.email}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {user.isDriver ? (
                    <DropdownMenuItem asChild>
                      <Link href="/driver/dashboard" className="cursor-pointer" data-testid="menu-item-driver-dashboard">
                        <UserIcon className="h-4 w-4 mr-2" />
                        Driver Dashboard
                      </Link>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem asChild>
                      <Link href="/driver/register" className="cursor-pointer" data-testid="menu-item-become-driver">
                        <UserIcon className="h-4 w-4 mr-2" />
                        Become a Driver
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild>
                    <Link href="/request" className="cursor-pointer" data-testid="menu-item-request-delivery">
                      <Menu className="h-4 w-4 mr-2" />
                      Request Delivery
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive focus:text-destructive"
                    onClick={() => logoutMutation.mutate()}
                    data-testid="menu-item-sign-out"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <ThemeToggle />
          
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild className="md:hidden">
              <Button variant="ghost" size="icon" aria-label="Open menu" data-testid="button-menu">
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64" aria-describedby={undefined}>
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div className="flex flex-col gap-4 mt-8">
                <NavLinks />
                <div className="pt-4 border-t space-y-2">
                  {!isLoading && !isAuthenticated && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-start"
                        onClick={() => { setOpen(false); setLocation("/login"); }}
                        data-testid="button-mobile-login"
                      >
                        Log In
                      </Button>
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => { setOpen(false); setLocation("/signup"); }}
                        data-testid="button-mobile-signup"
                      >
                        Sign Up
                      </Button>
                    </>
                  )}
                  {isAuthenticated && user && (
                    <>
                      <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={user.profileImageUrl || undefined} />
                          <AvatarFallback>
                            {user.firstName?.[0] || user.email?.[0] || <UserIcon className="h-4 w-4" />}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{user.firstName || user.email}</p>
                          <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                        </div>
                      </div>
                      {user.isDriver ? (
                        <Link
                          href="/driver/dashboard"
                          onClick={() => setOpen(false)}
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start gap-2"
                            data-testid="button-mobile-driver-dashboard"
                          >
                            <UserIcon className="h-4 w-4" />
                            Driver Dashboard
                          </Button>
                        </Link>
                      ) : (
                        <Link
                          href="/driver/register"
                          onClick={() => setOpen(false)}
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start gap-2"
                            data-testid="button-mobile-become-driver"
                          >
                            <UserIcon className="h-4 w-4" />
                            Become a Driver
                          </Button>
                        </Link>
                      )}
                      <Link
                        href="/request"
                        onClick={() => setOpen(false)}
                      >
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-start gap-2"
                          data-testid="button-mobile-request-delivery"
                        >
                          <Menu className="h-4 w-4" />
                          Request Delivery
                        </Button>
                      </Link>
                      <div className="pt-2 border-t">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-start gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => { setOpen(false); logoutMutation.mutate(); }}
                          data-testid="button-mobile-sign-out"
                        >
                          <LogOut className="h-4 w-4" />
                          Sign Out
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}

