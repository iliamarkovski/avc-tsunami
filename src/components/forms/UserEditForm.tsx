import { updateDocument } from '@/api';
import {
  Button,
  Checkbox,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components';
import { OTHER_VALUE, SUPER_ADMIN_ID } from '@/constants';
import { useData } from '@/contexts';
import { getRoleFormValues, getRoleLabel, isPlayerRole } from '@/lib';
import { QueryKeys, Roles, USER_ROLE_SELECTIONS } from '@/types';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { FieldValue, serverTimestamp } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

type MappedData = {
  customName: string | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  role: Roles | null;
  isPlayingCoach: boolean;
  memberId: string;
  modifiedAt: {
    isEqual: (other: FieldValue) => boolean;
  };
};

const formNames = z
  .object({
    member: z.string({ required_error: 'Задължително поле' }),
    names: z.string().optional(),
    role: z.enum(USER_ROLE_SELECTIONS).optional(),
    isPlayingCoach: z.boolean().default(false),
    isAdmin: z.boolean().default(false),
    isSuperAdmin: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.member === OTHER_VALUE) {
        // Ensure names is non-empty
        return typeof data.names === 'string' && data.names.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Задължително поле',
      path: ['names'],
    }
  )
  .refine(
    (data) => {
      if (data.member === OTHER_VALUE) {
        // Ensure role is non-empty
        return typeof data.role === 'string' && data.role.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Задължително поле',
      path: ['role'],
    }
  )
  .refine(
    (data) => !data.isPlayingCoach || data.member !== OTHER_VALUE || isPlayerRole(data.role ?? ''),
    {
      message: 'Играещ треньор трябва да има игрова позиция',
      path: ['isPlayingCoach'],
    }
  );

export type Users = z.infer<typeof formNames>;
type FormValues = Omit<Users, 'id'>;

type Props = {
  id?: string;
  queryKey: QueryKeys;
  onClose?: () => void;
  member?: string;
  names?: string;
  role?: Roles | null;
  isPlayingCoach?: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
};

const UserEditForm = ({
  id,
  queryKey,
  onClose,
  member,
  names,
  role,
  isPlayingCoach,
  isAdmin,
  isSuperAdmin,
}: Props) => {
  const { data } = useData();
  const { members } = data;
  const sortedMembers = [...members].sort((a, b) => a.names.localeCompare(b.names, 'bg'));
  const roleFormValues = getRoleFormValues(role, isPlayingCoach);

  const form = useForm<FormValues>({
    resolver: zodResolver(formNames),
    defaultValues: {
      member: member ?? '',
      names: names ?? '',
      role: roleFormValues.role,
      isPlayingCoach: roleFormValues.isPlayingCoach,
      isAdmin: isAdmin ?? false,
      isSuperAdmin: isSuperAdmin ?? false,
    },
  });

  const { mutate, isPending } = useMutation({
    mutationFn: async (data: FormValues) => {
      if (id) {
        const mappedData: MappedData = {
          customName: data.names || null,
          isAdmin: data.isAdmin,
          isSuperAdmin: data.isSuperAdmin,
          role: (data.role as Roles) || null,
          isPlayingCoach: data.isPlayingCoach,
          memberId: data.member,
          modifiedAt: serverTimestamp(),
        };

        await updateDocument(queryKey, id, mappedData);
      }
    },
    onSuccess: () => {
      toast.success(`Потребителят е редактиран успешно.`);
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
          name="member"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Име</FormLabel>
              <FormControl>
                <Select
                  onValueChange={(value) => {
                    field.onChange(value);
                    form.setValue('names', '');
                    form.setValue('role', undefined);
                    form.setValue('isPlayingCoach', false);
                  }}
                  value={field.value}
                  name={field.name}>
                  <SelectTrigger id="member">
                    <SelectValue placeholder="Избери име" />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedMembers.map((member) => (
                      <SelectItem key={member.id} value={member.id!}>
                        {member.names}
                      </SelectItem>
                    ))}
                    <SelectItem value={OTHER_VALUE}>Друг</SelectItem>
                  </SelectContent>
                </Select>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {form.watch('member') === OTHER_VALUE ? (
          <>
            <FormField
              control={form.control}
              name="names"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Име и фамилия</FormLabel>
                  <FormControl>
                    <Input {...field} type="text" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Роля</FormLabel>
                  <Select
                    onValueChange={(value) => {
                      field.onChange(value);
                      if (!isPlayerRole(value)) form.setValue('isPlayingCoach', false);
                    }}
                    value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Изберете роля" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="blocker">{getRoleLabel('blocker')}</SelectItem>
                      <SelectItem value="opposite">{getRoleLabel('opposite')}</SelectItem>
                      <SelectItem value="libero">{getRoleLabel('libero')}</SelectItem>
                      <SelectItem value="receiver">{getRoleLabel('receiver')}</SelectItem>
                      <SelectItem value="setter">{getRoleLabel('setter')}</SelectItem>
                      <SelectItem value="coach">Треньор</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {isPlayerRole(form.watch('role') ?? '') ? (
              <FormField
                control={form.control}
                name="isPlayingCoach"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2 rounded-md border p-4">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="!mt-0 cursor-pointer">Играещ треньор</FormLabel>
                  </FormItem>
                )}
              />
            ) : null}
          </>
        ) : null}
        {form.watch('member') === OTHER_VALUE &&
        isPlayerRole(form.watch('role') ?? '') ? (
          <FormField
            control={form.control}
            name="isPlayingCoach"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center gap-2 rounded-md border p-4">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="!mt-0 cursor-pointer">Играещ треньор</FormLabel>
              </FormItem>
            )}
          />
        ) : null}

        <FormField
          control={form.control}
          name="isAdmin"
          render={({ field }) => (
            <Label className="flex cursor-pointer flex-row items-center gap-2 rounded-md border p-4">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} disabled={id === SUPER_ADMIN_ID} />
              Админ
            </Label>
          )}
        />

        <FormField
          control={form.control}
          name="isSuperAdmin"
          render={({ field }) => (
            <Label className="flex cursor-pointer flex-row items-center gap-2 rounded-md border p-4">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} disabled={id === SUPER_ADMIN_ID} />
              Суперадмин
            </Label>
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

export { UserEditForm };
