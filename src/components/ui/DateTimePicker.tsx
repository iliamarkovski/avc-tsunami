import {
  Button,
  Calendar,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components';
import { SearchableSelect } from './SearchableSelect';
import { cn } from '@/lib';
import { format } from 'date-fns';
import { useState } from 'react';
import { Control, FieldValues, Path } from 'react-hook-form';

type Props<T extends FieldValues> = {
  formControl: Control<T>;
  name: Path<T>;
};

const INITIAL_TIME = '00:00';
const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const hour = Math.floor(i / 4).toString().padStart(2, '0');
  const minute = ((i % 4) * 15).toString().padStart(2, '0');
  const time = `${hour}:${minute}`;
  return { value: time, label: time };
});

const DateTimePicker = <T extends FieldValues>({ formControl, name }: Props<T>) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <FormField
      control={formControl}
      name={name}
      render={({ field }) => {
        const defaultTime = field.value ? format(new Date(field.value), 'HH:mm') : INITIAL_TIME;

        return (
          <FormItem className="w-full">
            <FormLabel>Дата и час</FormLabel>
            <div className="flex gap-1">
              <Popover open={isOpen} onOpenChange={setIsOpen} modal={true}>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      variant={'outline'}
                      className={cn('w-full justify-start px-3 font-normal', !field.value && 'text-muted-foreground')}>
                      {field.value ? `${format(field.value, 'dd.MM.yyyy')}` : <span>Избери първо дата</span>}
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent>
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={(selectedDate) => {
                      const time = field.value ? format(new Date(field.value), 'HH:mm') : INITIAL_TIME;
                      const [hours, minutes] = time?.split(':');
                      selectedDate?.setHours(parseInt(hours), parseInt(minutes));
                      setIsOpen(false);
                      field.onChange(selectedDate);
                    }}
                    defaultMonth={field.value}
                  />
                </PopoverContent>
              </Popover>

              <SearchableSelect
                disabled={!field.value}
                value={defaultTime}
                selectedLabel={defaultTime}
                options={TIME_OPTIONS}
                ariaLabel="Час"
                className="w-28 shrink-0 px-2"
                placeholder="Избери час"
                searchPlaceholder="Търси час"
                emptyText="Часът не е намерен."
                onValueChange={(e) => {
                  const date = field.value;
                  const [hours, minutes] = e.split(':');
                  const newDate = new Date(date!.getTime());
                  newDate.setHours(parseInt(hours), parseInt(minutes));
                  field.onChange(newDate);
                }}
              />
            </div>

            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
};

export { DateTimePicker };
