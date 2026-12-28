import { buttonVariants } from '@/components';
import { Logo } from '@/components/ui/Logo';
import { LATEST_VERSION } from '@/constants';
import { cn } from '@/lib';
import { Instagram, Youtube } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="border-t p-safe">
      <div className="wrapper">
        <div className="flex flex-col items-center gap-4">
          <div className="flex w-full flex-col items-center justify-center gap-4 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-2 text-black">
              <Logo className="h-6 w-6" />
              <p className="text-sm text-foreground">AVC Tsunami &copy; {new Date().getFullYear()}</p>
            </div>
            <div className="flex items-center justify-center gap-4">
              <a
                href="https://www.instagram.com/avc.tsunami/"
                target="_blank"
                className={cn(buttonVariants({ variant: 'outline', size: 'icon' }))}
                title="instagram button">
                <Instagram />
              </a>

              <a
                href="https://www.youtube.com/@avctsunami/"
                target="_blank"
                className={cn(buttonVariants({ variant: 'outline', size: 'icon' }))}
                title="youtube button">
                <Youtube />
              </a>
            </div>
          </div>

          {LATEST_VERSION ? <p className="text-xs">Версия {LATEST_VERSION}</p> : null}
        </div>
      </div>
    </footer>
  );
};

export { Footer };
