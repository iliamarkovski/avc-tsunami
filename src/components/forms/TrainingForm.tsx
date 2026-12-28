import { addDocument, updateDocument } from '@/api';
import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  DateTimePicker,
  Textarea,
} from '@/components';
import { DEFAULT_HALL_ID } from '@/constants';
import { useAuth, useData } from '@/contexts';
import { getDateByTimestamp, getHallLabel } from '@/lib';
import { QueryKeys } from '@/types';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

const formSchema = z.object({
  dateTime: z.date({
    required_error: 'Задължително поле',
  }),
  hall: z.string().min(1, { message: 'Задължително поле' }),
  id: z.string().optional(),
  message: z.string().optional(),
});

export type Training = z.infer<typeof formSchema>;
type FormValues = Omit<Training, 'id'>;

type Props = Partial<Training> & { id?: string; queryKey: QueryKeys; onClose?: () => void };

const TrainingForm = ({ id, queryKey, onClose, ...props }: Props) => {
  const { user } = useAuth();
  const { data } = useData();
  const { halls } = data;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      dateTime: props.dateTime ? getDateByTimestamp(props.dateTime) : undefined,
      hall: props.hall ?? DEFAULT_HALL_ID,
      message: props.message ?? '',
    },
  });

  const { mutate, isPending } = useMutation({
    mutationFn: async (data: FormValues) => {
      if (id) {
        await updateDocument(queryKey, id, data);
      } else {
        if (!user?.id) {
          throw new Error('Неуспешно установяване на създателя на събитието.');
        }
        await addDocument(queryKey, { ...data, createdBy: user.id });
      }
    },
    onSuccess: () => {
      toast.success(`Тренировката е ${id ? 'актуализирана' : 'добавена'} успешно.`);
      onClose?.();
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error('Възникна грешка. Опитай отново по-късно.');
    },
  });

  const handleSubmit = async (value: FormValues) => {
    mutate(value);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <DateTimePicker<FormValues> formControl={form.control} name="dateTime" />

        <FormField
          control={form.control}
          name="hall"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Зала</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Избери зала" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {halls.map((hall) => {
                    return (
                      <SelectItem key={hall.id} value={hall.id!}>
                        {getHallLabel(hall)}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="message"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Съобщение</FormLabel>
              <FormControl>
                <Textarea {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="!mt-8 grid grid-cols-2 gap-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Отказ
          </Button>

          <Button type="submit" disabled={isPending} className="w-full">
            {isPending ? <Loader2 className="animate-spin" /> : null}
            {id ? 'Запази' : 'Добави'}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export { TrainingForm };
