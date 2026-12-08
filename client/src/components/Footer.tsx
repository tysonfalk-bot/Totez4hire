import { Link } from "wouter";
import logoImage from "@assets/file_0000000061d861f5886ba831b560f9fa_1760687507684.png";

export function Footer() {
  return (
    <footer className="border-t py-12 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <img src={logoImage} alt="Totes4Hire" className="h-12 w-auto object-contain" />
              <span className="font-bold text-lg">Totes4Hire</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Connecting rural communities through shared journeys.
            </p>
          </div>
          
          <div>
            <h3 className="font-semibold mb-3">For Users</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/request" className="hover:text-foreground transition-colors" data-testid="link-footer-post-request">Post Request</Link></li>
              <li><Link href="/drivers" className="hover:text-foreground transition-colors" data-testid="link-footer-find-drivers">Find Drivers</Link></li>
              <li><a href="/#how-it-works" className="hover:text-foreground transition-colors" data-testid="link-footer-how-it-works">How It Works</a></li>
            </ul>
          </div>
          
          <div>
            <h3 className="font-semibold mb-3">For Drivers</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/driver/register" className="hover:text-foreground transition-colors" data-testid="link-footer-driver-signup">Sign Up</Link></li>
              <li><a href="/#for-drivers" className="hover:text-foreground transition-colors" data-testid="link-footer-driver-benefits">Driver Benefits</a></li>
              <li><Link href="/policies" className="hover:text-foreground transition-colors" data-testid="link-footer-safety">Safety Guidelines</Link></li>
            </ul>
          </div>
          
          <div>
            <h3 className="font-semibold mb-3">Company</h3>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link href="/" className="hover:text-foreground transition-colors" data-testid="link-footer-about">About Us</Link></li>
              <li><Link href="/" className="hover:text-foreground transition-colors" data-testid="link-footer-contact">Contact</Link></li>
              <li><Link href="/policies" className="hover:text-foreground transition-colors" data-testid="link-footer-privacy">Privacy Policy</Link></li>
            </ul>
          </div>
        </div>
        
        <div className="mt-12 pt-8 border-t text-center text-sm text-muted-foreground">
          <p>&copy; 2025 Totes4Hire. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}

