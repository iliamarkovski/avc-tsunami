import { deleteDocument } from '@/api';
import {
  buttonVariants,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Title,
  DeleteButton,
  Training,
  TrainingForm,
  EditDialog,
} from '@/components';
import { QUERY_KEYS } from '@/constants';
import { useData } from '@/contexts';
import { useLiveData } from '@/hooks';
import { cn, getDataById, getDateByTimestamp, getHallLabel, getNextEvent } from '@/lib';
import { useMutation } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowLeft, Loader2, Volleyball } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

type Props = {
  title: string;
  addTitle: string;
  editTitle: string;
  parentUrl?: string;
};

const TrainingPage = ({ parentUrl = '/dashboard', title, addTitle, editTitle }: Props) => {
  const queryKey = QUERY_KEYS.TRAINING;

  const { data: training, loading: trainingLoading } = useLiveData<Training[]>(QUERY_KEYS.TRAINING);
  const { data } = useData();
  const { halls } = data;

  const sortedTraining = training?.sort((a, b) => {
    const dateA = getDateByTimestamp(a.dateTime).getTime();
    const dateB = getDateByTimestamp(b.dateTime).getTime();

    return dateB - dateA;
  });

  const nextEvent = getNextEvent(sortedTraining || []);

  const { mutate, isPending } = useMutation({
    mutationFn: async (id: string) => {
      await deleteDocument(queryKey, id);
    },
    onSuccess: () => {
      toast.success('Тренировката беше успешно изтрита.');
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error('Възникна грешка. Опитай отново по-късно.');
    },
  });

  const handleDelete = (id: string) => {
    mutate(id);
  };

  if (trainingLoading) {
    return <Loader2 className="animate-spin" />;
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-4">
        <Link to={parentUrl} className={cn(buttonVariants({ variant: 'outline' }))}>
          <ArrowLeft />
          Назад
        </Link>

        <div className="flex w-full items-center justify-between gap-4">
          <Title title={title} />

          <EditDialog title={addTitle} buttonLabel={addTitle}>
            <TrainingForm queryKey={queryKey} />
          </EditDialog>
        </div>
      </div>

      {sortedTraining && sortedTraining?.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead>Дата</TableHead>
              <TableHead>Час</TableHead>
              <TableHead className="w-full">Зала</TableHead>
              <TableHead className="!px-0"></TableHead>
              <TableHead className="!px-0"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedTraining?.map((item) => {
              const isNextEvent = item.id === nextEvent?.id;
              return (
                <TableRow key={item.id}>
                  <TableCell className="!px-0">{isNextEvent ? <Volleyball /> : null}</TableCell>
                  <TableCell>{format(getDateByTimestamp(item.dateTime), 'dd.MM.yyyy')}</TableCell>
                  <TableCell>{format(getDateByTimestamp(item.dateTime), 'HH:mm')}</TableCell>
                  <TableCell>{halls ? getHallLabel(getDataById(halls, item.hall)) : '-'}</TableCell>
                  <TableCell className="sticky right-0 !px-0">
                    <EditDialog title={editTitle}>
                      <TrainingForm
                        dateTime={item?.dateTime}
                        hall={item?.hall}
                        message={item?.message}
                        id={item.id}
                        queryKey={queryKey}
                      />
                    </EditDialog>
                  </TableCell>
                  <TableCell className="!px-0">
                    <DeleteButton onClick={() => handleDelete(item.id!)} isLoading={isPending} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : null}
    </section>
  );
};

export { TrainingPage };
