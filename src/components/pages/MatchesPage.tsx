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
  Matches,
  MatchTitle,
  EditDialog,
  MatchForm,
} from '@/components';
import { useData } from '@/contexts';
import { useLiveData } from '@/hooks';
import { cn, getDataById, getDateByTimestamp, getHallLabel, getNameById, getNextEvent } from '@/lib';
import { QueryKeys } from '@/types';
import { useMutation } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowLeft, Loader2, Volleyball } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

type Props = {
  queryKey: QueryKeys;
  title: string;
  addTitle: string;
  editTitle: string;
  parentUrl?: string;
};

const MatchesPage = ({ queryKey, parentUrl = '/dashboard', title, addTitle, editTitle }: Props) => {
  const { data } = useData();
  const { halls, teams } = data;

  const { data: matches, loading: matchesLoading } = useLiveData<Matches[]>(queryKey);

  const sortedMatches = matches?.sort((a, b) => {
    const dateA = getDateByTimestamp(a.dateTime).getTime();
    const dateB = getDateByTimestamp(b.dateTime).getTime();

    return dateB - dateA;
  });

  const nextEvent = getNextEvent(sortedMatches || []);

  const { mutate, isPending } = useMutation({
    mutationFn: async (id: string) => {
      await deleteDocument(queryKey, id);
    },
    onSuccess: () => {
      toast.success('Срещата беше успешно изтрита.');
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error('Възникна грешка. Опитай отново по-късно.');
    },
  });

  const handleDelete = (id: string) => {
    mutate(id);
  };

  if (matchesLoading) {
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
            <MatchForm queryKey={queryKey} />
          </EditDialog>
        </div>
      </div>

      {sortedMatches && sortedMatches?.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead>Дата</TableHead>
              <TableHead>Час</TableHead>
              <TableHead>Среща</TableHead>
              <TableHead className="w-full">Зала</TableHead>
              <TableHead>Видео</TableHead>
              <TableHead>Статистика</TableHead>
              <TableHead className="!px-0"></TableHead>
              <TableHead className="!px-0"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedMatches.map((item) => {
              const isNextEvent = item.id === nextEvent?.id;
              return (
                <TableRow key={item.id}>
                  <TableCell className="!px-0">{isNextEvent ? <Volleyball /> : null}</TableCell>
                  <TableCell>{format(getDateByTimestamp(item.dateTime), 'dd.MM.yyyy')}</TableCell>
                  <TableCell>{format(getDateByTimestamp(item.dateTime), 'HH:mm')}</TableCell>
                  <TableCell>
                    <MatchTitle
                      isHost={item.host}
                      opponent={getNameById(teams, item.opponent) || ''}
                      gamesHost={item.gamesHost}
                      gamesGuest={item.gamesGuest}
                    />
                  </TableCell>
                  <TableCell>{halls ? getHallLabel(getDataById(halls, item.hall)) : '???'}</TableCell>
                  <TableCell className="text-center">{item.recordingLink ? 'Да' : 'Не'}</TableCell>
                  <TableCell className="text-center">{item.statisticsDocUrl ? 'Да' : 'Не'}</TableCell>
                  <TableCell className="sticky right-0 !px-0">
                    <EditDialog title={editTitle}>
                      <MatchForm
                        queryKey={queryKey}
                        id={item?.id}
                        dateTime={item?.dateTime}
                        gamesGuest={item?.gamesGuest}
                        gamesHost={item?.gamesHost}
                        hall={item?.hall}
                        host={item?.host}
                        message={item?.message}
                        opponent={item?.opponent}
                        recordingLink={item?.recordingLink}
                        statisticsDocUrl={item?.statisticsDocUrl}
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

export { MatchesPage };
