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
} from '@/components';
import { useData } from '@/contexts';
import { cn, getRoleLabel } from '@/lib';
import { Roles } from '@/types';
import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

type Props = {
  queryKey: string;
  title: string;
  addTitle: string;
  editTitle: string;
  parentUrl?: string;
};

const MembersPage = ({ parentUrl = '/dashboard', queryKey, title, addTitle, editTitle }: Props) => {
  const { data } = useData();
  const { members } = data;

  const sortedMembers = useMemo(() => {
    if (!members) return [];
    return [...members].sort((a, b) => Number(a.number) - Number(b.number));
  }, [members]);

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
            <MemberForm queryKey={queryKey} parentUrl={parentUrl} />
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
                  <TableCell className="sticky right-0 !px-0">
                    <EditDialog title={editTitle}>
                      <MemberForm
                        queryKey={queryKey}
                        id={member.id}
                        active={member.active}
                        captain={member.captain}
                        image={member.image}
                        names={member.names}
                        number={member.number}
                        role={member.role}
                        parentUrl={parentUrl}
                      />
                    </EditDialog>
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
