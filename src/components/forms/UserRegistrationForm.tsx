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
  Members,
  PasswordInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthRequestTimeoutError, useAuth } from '@/contexts';
import { OTHER_VALUE, QUERY_KEYS } from '@/constants';
import { useLiveData } from '@/hooks';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getRoleLabel, isPlayerRole } from '@/lib';
import { PLAYER_ROLES } from '@/types';
import { toast } from 'sonner';

type Props = {
  email: string;
  isUniPassFlow: boolean;
  onBack: () => void;
};

const formSchema = z
  .object({
    member: z.string({ required_error: 'Задължително поле' }),
    customName: z.string().optional(),
    selectedRole: z.enum(PLAYER_ROLES).optional(),
    isPlayingCoach: z.boolean().default(false),
    password: z
      .string()
      .min(1, { message: 'Задължително поле' })
      .min(6, { message: 'Паролата трябва да бъде поне 6 символа' }),
    confirmPassword: z
      .string()
      .min(1, { message: 'Задължително поле' })
      .min(6, { message: 'Паролата трябва да бъде поне 6 символа' }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Паролите не съвпадат',
    path: ['confirmPassword'],
  })
  .refine(
    (data) => {
      if (data.member === OTHER_VALUE) {
        // Ensure customName is non-empty
        return typeof data.customName === 'string' && data.customName.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Задължително поле',
      path: ['customName'],
    }
  )
  .refine(
    (data) => {
      if (data.member === OTHER_VALUE) {
        // Ensure selectedRole is non-empty
        return typeof data.selectedRole === 'string' && data.selectedRole.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Задължително поле',
      path: ['selectedRole'],
    }
  )
  .refine((data) => !data.isPlayingCoach || data.member !== OTHER_VALUE || isPlayerRole(data.selectedRole ?? ''), {
    message: 'Играещ треньор трябва да има игрова позиция',
    path: ['isPlayingCoach'],
  })
  .refine((data) => data.password !== import.meta.env.VITE_UNI_PASS, {
    message: 'Моля, изберете друга парола',
    path: ['password'],
  });

export type FormSchema = z.infer<typeof formSchema>;

const UserRegistrationForm = ({ email, isUniPassFlow, onBack }: Props) => {
  const { createUser, login, user } = useAuth();
  const { data: members = [], loading: isMembersLoading } = useLiveData<Members[]>(
    QUERY_KEYS.MEMBERS,
    undefined,
    undefined,
    !user
  );
  const sortedMembers = [...members].sort((a, b) => a.names.localeCompare(b.names, 'bg'));

  const navigate = useNavigate();

  const createUserMutation = useMutation({
    mutationFn: async (data: FormSchema) => {
      const { password, member, customName, selectedRole, isPlayingCoach } = data;

      return await createUser(
        email,
        password,
        member,
        member === OTHER_VALUE ? selectedRole : undefined,
        customName,
        isUniPassFlow ? false : isPlayingCoach
      );
    },
    onSuccess: (_, variables) => {
      loginMutation.mutate(variables);
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
    },
  });

  const loginMutation = useMutation({
    mutationFn: async (data: FormSchema) => {
      return await login(email, data.password);
    },
    onSuccess: () => {
      navigate('/');
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error(
        error instanceof AuthRequestTimeoutError
          ? error.message
          : 'Възникна грешка. Моля, опитайте отново по-късно.'
      );
    },
  });

  const isLoading = createUserMutation.isPending || loginMutation.isPending;

  const form = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      member: undefined,
      password: '',
      confirmPassword: '',
      customName: '',
      isPlayingCoach: false,
    },
  });
  const handleSubmit = (values: FormSchema) => {
    createUserMutation.mutate(values);
  };

  if (isMembersLoading) {
    return (
      <div className="flex justify-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4" autoComplete="off">
        <div className="space-y-2">
          <Button variant="link" size="link" onClick={onBack}>
            <ArrowLeft />
            Назад към вход
          </Button>
          <p className="text-sm text-muted-foreground">
            Имейл: <span className="font-medium text-foreground">{email}</span>
          </p>
        </div>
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
                    if (value !== OTHER_VALUE) {
                      form.setValue('selectedRole', undefined);
                      form.setValue('isPlayingCoach', false);
                    }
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
              name="customName"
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
              name="selectedRole"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Позиция</FormLabel>
                  <Select
                    onValueChange={(value) => {
                      field.onChange(value);
                      if (!isPlayerRole(value)) form.setValue('isPlayingCoach', false);
                    }}
                    value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Изберете позиция" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PLAYER_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {getRoleLabel(role)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!isUniPassFlow && isPlayerRole(form.watch('selectedRole') ?? '') ? (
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
        {!isUniPassFlow &&
        form.watch('member') !== OTHER_VALUE &&
        isPlayerRole(sortedMembers.find((member) => member.id === form.watch('member'))?.role ?? '') ? (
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
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Парола</FormLabel>
              <FormControl>
                <PasswordInput {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Повтори парола</FormLabel>
              <FormControl>
                <PasswordInput {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={isLoading} className="!mt-8 w-full">
          {isLoading ? <Loader2 className="animate-spin" /> : null}
          Вход
        </Button>
      </form>
    </Form>
  );
};

export { UserRegistrationForm };
