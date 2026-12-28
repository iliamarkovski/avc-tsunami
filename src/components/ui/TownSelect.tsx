import { useState } from 'react';
import { Command } from 'cmdk';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { Button, FormControl, Popover, PopoverContent, PopoverTrigger } from '@/components';
import { TOWNS } from '@/constants';
import { cn } from '@/lib';
import { getTownLabel, getTownOptionLabel } from '@/lib/towns';

type Props = {
  value?: string;
  onValueChange: (value: string) => void;
};

const TownSelect = ({ value, onValueChange }: Props) => {
  const [open, setOpen] = useState(false);
  const selectedTown = TOWNS.find((town) => String(town.id) === value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <FormControl>
          <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
            {selectedTown ? getTownLabel(value) : value || 'Избери град'}
            <ChevronsUpDown className="opacity-50" />
          </Button>
        </FormControl>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command className="flex flex-col overflow-hidden rounded-md">
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 opacity-50" />
            <Command.Input
              aria-label="Търси град"
              placeholder="Търси"
              className="h-10 w-full bg-transparent text-base outline-none md:text-sm"
            />
          </div>
          <Command.List className="max-h-[300px] overflow-y-auto p-1">
            <Command.Empty className="py-6 text-center text-sm">Градът не е намерен.</Command.Empty>
            {TOWNS.map((town) => (
              <Command.Item
                key={town.id}
                value={`${town.name} ${town.region} ${town.id}`}
                onSelect={() => {
                  onValueChange(String(town.id));
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center rounded-sm px-2 py-1.5 text-sm outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground">
                {getTownOptionLabel(town)}
                <Check className={cn('ml-auto size-4', String(town.id) === value ? 'opacity-100' : 'opacity-0')} />
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export { TownSelect };
