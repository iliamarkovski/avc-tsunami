import { Alert, AlertDescription, AlertTitle } from '@/components/ui/Alert';
import { CalendarX2 } from 'lucide-react';

type Props = {
  description?: string;
};

const NotFoundEvents = ({ description = 'Няма предстоящи събития' }: Props) => {
  return (
    <Alert>
      <CalendarX2 className="size-5" />
      <AlertTitle>Не са намерени резултати</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  );
};

export { NotFoundEvents };
