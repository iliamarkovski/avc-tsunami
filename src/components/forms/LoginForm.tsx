import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  PasswordInput,
} from '@/components';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AuthRequestTimeoutError, useAuth } from '@/contexts';
import { UserRegistrationForm } from '@/components';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FirebaseError } from 'firebase/app';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

const formSchema = z.object({
  email: z.string().min(1, { message: 'Задължително поле' }).email({ message: 'Невалиден имейл' }),
  password: z
    .string()
    .min(1, { message: 'Задължително поле' })
    .min(6, { message: 'Паролата трябва да бъде поне 6 символа' }),
});

export type LoginSchema = z.infer<typeof formSchema>;

const LoginForm = () => {
  const { login, checkEmailExists } = useAuth();
  const [showUserForm, setShowUserForm] = useState(false);
  const [isUniPassFlow, setIsUniPassFlow] = useState(false);
  const navigate = useNavigate();
  const { search, hash } = useLocation();

  const form = useForm<LoginSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const emailCheckMutation = useMutation({
    mutationFn: (values: LoginSchema) => checkEmailExists(values.email),
    onSuccess: (exists, values) => {
      if (exists) {
        form.setError('password', {
          type: 'manual',
          message: 'Грешна парола',
        });
      } else if (values.password === import.meta.env.VITE_UNI_PASS) {
        setIsUniPassFlow(true);
        setShowUserForm(true);
      } else {
        form.setError('email', {
          type: 'manual',
          message: 'Потребител с такъв имейл не съществува',
        });
      }
    },
    onError: (error) => {
      console.error('Failed to check whether an account exists:', error);
      form.setError('password', {
        type: 'manual',
        message: 'Грешна парола',
      });
    },
  });

  const loginMutation = useMutation({
    mutationFn: async (data: LoginSchema) => {
      return await login(data.email, data.password);
    },
    onSuccess: () => {
      navigate(hash.startsWith('#event-') ? { pathname: '/', search, hash } : '/');
      localStorage.clear();
    },
    onError: (data: unknown, variables) => {
      if (data instanceof AuthRequestTimeoutError) {
        toast.error(data.message);
        return;
      }

      if (!(data instanceof FirebaseError)) {
        toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
        return;
      }

      switch (data.code) {
        case 'auth/user-not-found':
          if (variables.password === import.meta.env.VITE_UNI_PASS) {
            setIsUniPassFlow(true);
            setShowUserForm(true);
          } else {
            form.setError('email', {
              type: 'manual',
              message: 'Потребител с такъв имейл не съществува',
            });
          }
          break;

        case 'auth/invalid-credential':
          emailCheckMutation.mutate(variables);
          break;

        case 'auth/too-many-requests':
          toast.error('Твърде много опити за влизане. Моля, опитайте отново по-късно.');
          break;

        case 'auth/wrong-password':
          form.setError('password', {
            type: 'manual',
            message: 'Грешна парола',
          });
          break;

        default:
          toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
          break;
      }
    },
  });

  const isLoading = loginMutation.isPending || emailCheckMutation.isPending;

  const handleSubmit = (values: LoginSchema) => {
    setIsUniPassFlow(values.password === import.meta.env.VITE_UNI_PASS);
    loginMutation.mutate(values);
  };

  if (showUserForm) {
    return (
      <UserRegistrationForm
        email={form.watch('email')}
        isUniPassFlow={isUniPassFlow}
        onBack={() => {
          setShowUserForm(false);
          setIsUniPassFlow(false);
        }}
      />
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4" autoComplete="off">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Имейл</FormLabel>
              <FormControl>
                <Input {...field} type="email" autoComplete="off" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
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
        <Button type="submit" disabled={isLoading} className="!mt-8 w-full">
          {isLoading ? <Loader2 className="animate-spin" /> : null}
          Вход
        </Button>

        <div className="flex justify-end">
          <Button asChild variant="link" size="link">
            <Link to="/new-password">Заяви нова парола</Link>
          </Button>
        </div>
      </form>
    </Form>
  );
};

export { LoginForm };
