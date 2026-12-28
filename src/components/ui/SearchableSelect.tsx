import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';

import { cn } from '@/lib';
import { useIsMobile } from '@/hooks';
import { Button } from './Button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './Command';
import { FormControl } from './Form';
import { Popover, PopoverContent, PopoverTrigger } from './Popover';

export type SearchableSelectOption = {
  value: string;
  label: string;
  searchValue?: string;
  groupLabel?: string;
  disabled?: boolean;
};

type Props = {
  value?: string;
  onValueChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  selectedLabel?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  size?: 'default' | 'sm';
  formControl?: boolean;
  renderOption?: (option: SearchableSelectOption) => ReactNode;
};

const SearchableSelect = ({
  value,
  onValueChange,
  options,
  placeholder = 'Избери...',
  searchPlaceholder = 'Търси',
  emptyText = 'Няма намерени резултати.',
  selectedLabel,
  disabled = false,
  className,
  ariaLabel,
  size = 'default',
  formControl = false,
  renderOption,
}: Props) => {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const contentRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find((option) => option.value === value);
  const groupedOptions = useMemo(() => {
    const groups = new Map<string, SearchableSelectOption[]>();
    options.forEach((option) => {
      const key = option.groupLabel ?? '';
      const group = groups.get(key);
      if (group) group.push(option);
      else groups.set(key, [option]);
    });
    return Array.from(groups.entries());
  }, [options]);

  const trigger = (
    <Button
      variant="outline"
      size={size}
      role="combobox"
      aria-label={ariaLabel}
      aria-expanded={open}
      disabled={disabled}
      className={cn(
        'w-full justify-between font-normal',
        className,
        !selectedOption &&
          !selectedLabel &&
          'text-muted-foreground hover:text-muted-foreground [-webkit-text-fill-color:var(--muted-foreground)]'
      )}>
      <span className="truncate">{selectedLabel ?? selectedOption?.label ?? placeholder}</span>
      <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
    </Button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>{formControl ? <FormControl>{trigger}</FormControl> : trigger}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        onOpenAutoFocus={(event) => {
          if (isMobile) {
            event.preventDefault();
            contentRef.current?.focus();
          }
        }}
        className="w-fit max-w-[var(--radix-popover-content-available-width)] [min-width:min(var(--radix-popover-trigger-width),var(--radix-popover-content-available-width))] p-0">
        <Command>
          <CommandInput placeholder={searchPlaceholder} className="text-base md:text-sm" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {groupedOptions.map(([groupLabel, groupOptions]) => {
              const items = groupOptions.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.searchValue ?? option.label}
                  disabled={option.disabled}
                  onSelect={() => {
                    onValueChange(option.value);
                    setOpen(false);
                  }}>
                  {renderOption ? renderOption(option) : <span className="break-words">{option.label}</span>}
                  <Check className={cn('ml-auto size-4', option.value === value ? 'opacity-100' : 'opacity-0')} />
                </CommandItem>
              ));
              return groupLabel ? (
                <CommandGroup key={groupLabel} heading={groupLabel}>
                  {items}
                </CommandGroup>
              ) : (
                <CommandGroup key="options">{items}</CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export { SearchableSelect };
