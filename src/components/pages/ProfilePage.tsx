import { ProfileForm, FormCard } from '@/components';

const ProfilePage = () => {
  return (
    <FormCard
      title="Редактиране на профил"
      description='Можеш да качиш или премахнеш снимката си. Тя ще бъде видима на страницата "Отбор".'>
      <ProfileForm />
    </FormCard>
  );
};

export { ProfilePage };
