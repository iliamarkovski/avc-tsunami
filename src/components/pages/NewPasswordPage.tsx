import { FormCard, NewPasswordForm } from '@/components';

const NewPasswordPage = () => {
  return (
    <FormCard title="Нова парола" description="Въведи имейла, използван при регистрацията ти">
      <NewPasswordForm />
    </FormCard>
  );
};

export { NewPasswordPage };
