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
  Names,
  NameForm,
  EditDialog,
} from '@/components';
import { DEFAULT_HALL_ID, QUERY_KEYS } from '@/constants';
import { useData } from '@/contexts';
import { cn } from '@/lib';
import { getTownLabel } from '@/lib/towns';
import { QueryKeys } from '@/types';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

type Props = {
  queryKey: QueryKeys;
  title: string;
  addTitle: string;
  addMessage: string;
  editTitle: string;
  editMessage: string;
  parentUrl?: string;
  deleteMessage: string;
};

const NamesPage = ({
  queryKey,
  parentUrl = '/dashboard',
  title,
  addTitle,
  editTitle,
  addMessage,
  editMessage,
  deleteMessage,
}: Props) => {
  const { data } = useData();
  const names = data[queryKey] as Names[];
  const isSuperAdmin = data.loggedInUser?.isSuperAdmin;

  const { mutate, isPending } = useMutation({
    mutationFn: async (id: string) => {
      await deleteDocument(queryKey, id);
    },
    onSuccess: () => {
      toast.success(deleteMessage);
    },
    onError: (error) => {
      console.error('error: ', error);
      toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
    },
  });

  const handleDelete = (id: string) => {
    mutate(id);
  };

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
            <NameForm queryKey={queryKey} addMessage={addMessage} />
          </EditDialog>
        </div>
      </div>

      {names.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Име</TableHead>
              {queryKey === QUERY_KEYS.HALLS ? <TableHead>Град</TableHead> : null}
              {isSuperAdmin ? <TableHead>ID</TableHead> : null}
              <TableHead className="!px-0"></TableHead>
              <TableHead className="!px-0"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {names.map((item) => {
              return (
                <TableRow key={item.id}>
                  <TableCell>{item.name}</TableCell>
                  {queryKey === QUERY_KEYS.HALLS ? (
                    <TableCell className="w-full">{getTownLabel(item.town)}</TableCell>
                  ) : null}
                  {isSuperAdmin ? <TableCell>{item.id}</TableCell> : null}
                  <TableCell className="sticky right-0 !px-0">
                    <EditDialog title={editTitle}>
                      <NameForm
                        queryKey={queryKey}
                        name={item.name}
                        town={item.town}
                        id={item.id}
                        editMessage={editMessage}
                      />
                    </EditDialog>
                  </TableCell>
                  <TableCell className="!px-0">
                    <DeleteButton
                      onClick={() => handleDelete(item.id!)}
                      isLoading={isPending}
                      disabled={queryKey === QUERY_KEYS.HALLS && item.id === DEFAULT_HALL_ID}
                    />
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

export { NamesPage };
