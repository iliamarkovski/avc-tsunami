import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import * as ScrollAreaPrimitive from '@radix-ui/react-scroll-area';
import { SearchIcon } from 'lucide-react';

import { cn } from '@/lib';
import { ScrollBar } from './ScrollArea';

const Command = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) => (
  <CommandPrimitive
    className={cn('flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground', className)}
    {...props}
  />
);

const CommandInput = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) => (
  <div className="flex h-9 items-center gap-2 border-b px-3">
    <SearchIcon className="size-4 shrink-0 opacity-50" />
    <CommandPrimitive.Input
      className={cn(
        'h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  </div>
);

const CommandList = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) => (
  <ScrollAreaPrimitive.Root className="relative overflow-hidden">
    <ScrollAreaPrimitive.Viewport className="max-h-[300px] w-full [&>div]:!block">
      <CommandPrimitive.List className={cn('scroll-py-1', className)} {...props} />
    </ScrollAreaPrimitive.Viewport>
    <ScrollBar />
  </ScrollAreaPrimitive.Root>
);

const CommandEmpty = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) => (
  <CommandPrimitive.Empty className={cn('py-6 text-center text-sm', className)} {...props} />
);

const CommandGroup = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) => (
  <CommandPrimitive.Group
    className={cn('overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:text-muted-foreground', className)}
    {...props}
  />
);

const CommandItem = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) => (
  <CommandPrimitive.Item
    className={cn(
      'relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
      className
    )}
    {...props}
  />
);

export { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem };
