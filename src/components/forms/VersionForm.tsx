import { addDocument, updateDocument } from '@/api';
import {
  Button,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@/components';
import { LATEST_VERSION } from '@/constants';
import { QueryKeys } from '@/types';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

const formSchema = z.object({
  major: z.string().min(1, { message: 'Задължително поле' }).regex(/^\d+$/, { message: 'Само числа' }),
  minor: z.string().min(1, { message: 'Задължително поле' }).regex(/^\d+$/, { message: 'Само числа' }),
  patch: z.string().min(1, { message: 'Задължително поле' }).regex(/^\d+$/, { message: 'Само числа' }),
});

type FormValues = z.infer<typeof formSchema>;

type Props = {
  queryKey: QueryKeys;
  id?: string;
  version?: string;
  onClose?: () => void;
};

export type Version = {
  id: string;
  version: string;
};

const VersionForm = ({ id, queryKey, version, onClose }: Props) => {
  const [major = '1', minor = '0', patch = '0'] = version?.split('.') ?? [];

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      major,
      minor,
      patch,
    },
  });

  const { mutate, isPending } = useMutation({
    mutationFn: async (data: FormValues) => {
      const combinedVersion = `${data.major}.${data.minor}.${data.patch}`;

      if (id) {
        await updateDocument(queryKey, id, { version: combinedVersion });
      } else {
        await addDocument(queryKey, { version: combinedVersion });
      }
    },
    onSuccess: () => {
      toast.success('Версията е актуализирана успешно.');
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
        <FormDescription>Последна версия: {LATEST_VERSION}</FormDescription>

        <div className="flex gap-4">
          <FormField
            control={form.control}
            name="major"
            render={({ field }) => (
              <FormItem className="w-full">
                <FormLabel>Major</FormLabel>
                <FormControl>
                  <Input {...field} type="number" min={0} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="minor"
            render={({ field }) => (
              <FormItem className="w-full">
                <FormLabel>Minor</FormLabel>
                <FormControl>
                  <Input {...field} type="number" min={0} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="patch"
            render={({ field }) => (
              <FormItem className="w-full">
                <FormLabel>Patch</FormLabel>
                <FormControl>
                  <Input {...field} type="number" min={0} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="!mt-8 grid grid-cols-2 gap-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Отказ
          </Button>

          <Button type="submit" disabled={isPending}>
            {isPending ? <Loader2 className="animate-spin" /> : null}
            {id ? 'Запази' : 'Добави'}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export { VersionForm };
