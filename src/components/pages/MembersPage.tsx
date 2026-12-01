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
  EditDialog,
  MemberForm,
  DeleteButton,
} from '@/components';
import { QUERY_KEYS } from '@/constants';
import { useData } from '@/contexts';
import { cn, getRoleLabel } from '@/lib';
import { Roles } from '@/types';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

type Props = {
  title: string;
  addTitle: string;
  editTitle: string;
  parentUrl?: string;
};

const MembersPage = ({ parentUrl = '/dashboard', title, addTitle, editTitle }: Props) => {
  const queryKey = QUERY_KEYS.MEMBERS;
  const { data } = useData();
  const { members } = data;

  const sortedMembers = useMemo(() => {
    if (!members) return [];
    return [...members].sort((a, b) => Number(a.number) - Number(b.number));
  }, [members]);

  const { mutate, isPending } = useMutation({
    mutationFn: async (id: string) => {
      await deleteDocument(queryKey, id);
    },
    onSuccess: () => {
      toast.success('Потребителят беше успешно изтрит.');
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
            <MemberForm queryKey={queryKey} />
          </EditDialog>
        </div>
      </div>

      {members.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Номер</TableHead>
              <TableHead>Имена</TableHead>
              <TableHead>Позиция</TableHead>
              <TableHead>Картотекиран</TableHead>
              <TableHead>Играещ треньор</TableHead>
              <TableHead className="!px-0"></TableHead>
              <TableHead className="!px-0"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedMembers.map((member) => {
              return (
                <TableRow key={member.id}>
                  <TableCell className="w-min text-center">{+member.number < 0 ? '-' : member.number}</TableCell>
                  <TableCell className="w-full">
                    {member.names} {member.captain ? '(к)' : null}
                  </TableCell>
                  <TableCell className="w-max">{getRoleLabel(member.role as Roles)}</TableCell>
                  <TableCell className="w-min text-center">{member.active ? 'Да' : 'Не'}</TableCell>
                  <TableCell className="w-min text-center">{member.isPlayingCoach ? 'Да' : 'Не'}</TableCell>
                  <TableCell className="sticky right-0 !px-0">
                    <EditDialog title={editTitle}>
                      <MemberForm
                        queryKey={queryKey}
                        id={member.id}
                        active={member.active}
                        isPlayingCoach={member.isPlayingCoach}
                        captain={member.captain}
                        image={member.image}
                        names={member.names}
                        number={member.number}
                        role={member.role}
                      />
                    </EditDialog>
                  </TableCell>
                  <TableCell className="!px-0">
                    <DeleteButton onClick={() => handleDelete(member.id!)} isLoading={isPending} />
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

export { MembersPage };
