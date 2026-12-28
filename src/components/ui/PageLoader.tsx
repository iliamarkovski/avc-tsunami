import { Volleyball } from 'lucide-react';

const PageLoader = () => {
  return (
    <div className="flex h-svh w-full items-center justify-center">
      <Volleyball className="animate-spin" />
    </div>
  );
};

export { PageLoader };
