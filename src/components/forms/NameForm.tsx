import { addDocument, updateDocument } from '@/api';
import { Button, Form, FormControl, FormField, FormItem, FormLabel, FormMessage, Input } from '@/components';
import { TownSelect } from '@/components/ui/TownSelect';
import { QUERY_KEYS } from '@/constants';
import { QueryKeys } from '@/types';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

const formNames = z.object({
  name: z.string().min(1, { message: 'Задължително поле' }),
  id: z.string().optional(),
  town: z.string().optional(),
});

export type Names = z.infer<typeof formNames>;
type FormValues = Omit<Names, 'id'>;

type Props = Partial<Names> & {
  id?: string;
  queryKey: QueryKeys;
  onClose?: () => void;
  addMessage?: string;
  editMessage?: string;
};

const NameForm = ({ id, queryKey, onClose, editMessage, addMessage, ...props }: Props) => {
  const form = useForm<FormValues>({
    resolver: zodResolver(
      formNames.refine((value) => queryKey !== QUERY_KEYS.HALLS || !!value.town?.trim(), {
        path: ['town'],
        message: 'Задължително поле',
      })
    ),
    defaultValues: {
      name: props.name ?? '',
      ...(queryKey === QUERY_KEYS.HALLS ? { town: props.town ?? '' } : {}),
    },
  });

  const { mutate, isPending } = useMutation({
    mutationFn: async (data: FormValues) => {
      if (id) {
        await updateDocument(queryKey, id, data);
      } else {
        await addDocument(queryKey, data);
      }
    },
    onSuccess: () => {
      toast.success(`${id ? editMessage : addMessage}`);
      onClose?.();
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
    },
  });

  const handleSubmit = async (value: FormValues) => {
    mutate(value);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Име</FormLabel>
              <FormControl>
                <Input {...field} type="text" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {queryKey === QUERY_KEYS.HALLS ? (
          <FormField
            control={form.control}
            name="town"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Град</FormLabel>
                <TownSelect fieldValue={field.value} onSelect={field.onChange} />
                <FormMessage />
              </FormItem>
            )}
          />
        ) : null}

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

export { NameForm };
