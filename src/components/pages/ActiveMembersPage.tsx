import { Avatar, AvatarFallback, AvatarImage, Card, CardHeader } from '@/components';
import { useData } from '@/contexts';
import { getRoleLabel } from '@/lib';
import { Roles } from '@/types';
import { User } from 'lucide-react';
import { useMemo } from 'react';

const ActiveMembersPage = () => {
  const { data } = useData();
  const { members } = data;

  const filteredMembers = useMemo(() => {
    if (!members) return [];
    return [...members].filter((item) => item.active).sort((a, b) => Number(a.number) - Number(b.number));
  }, [members]);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
      {filteredMembers.map((member) => {
        return (
          <Card key={member.id} className="flex flex-col overflow-hidden">
            <Avatar className="aspect-square h-auto w-full rounded-none border-b border-border">
              <AvatarImage src={member.image} className="object-cover" />
              <AvatarFallback className="rounded-none">
                <User className="h-3/5 w-3/5 text-background" />
              </AvatarFallback>
            </Avatar>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 p-2 sm:gap-3 sm:p-3">
              <div className="flex shrink-0 flex-col items-center rounded-lg bg-muted/70 px-2 py-1.5 leading-none sm:px-3 sm:py-2">
                <span className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground">№</span>
                <span className="mt-1 text-2xl font-bold tabular-nums tracking-tight">{member.number}</span>
              </div>
              <div className="min-w-0 flex-1 text-right">
                <h2 className="text-lg font-bold leading-tight tracking-tight">
                  {member.names} {member.captain ? '(к)' : null}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{getRoleLabel(member.role as Roles)}</p>
              </div>
            </CardHeader>
          </Card>
        );
      })}
    </div>
  );
};

export { ActiveMembersPage };
