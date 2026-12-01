import {
  Button,
  buttonVariants,
  Checkbox,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Title,
} from '@/components';
import { QUERY_KEYS } from '@/constants';
import { useData } from '@/contexts';
import { Filter, useLiveData } from '@/hooks';
import { cn, getDateByTimestamp } from '@/lib';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';
import { ArrowLeft, ArrowUp, CircleCheckBig, Info, Loader2, SlidersHorizontal, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

type AttendanceEvent = {
  id: string;
  dateTime: Date;
  responses?: Record<string, { answer: 'yes' | 'no' }>;
};

type AttendanceCounts = {
  training: number;
  volleymania: number;
  ivl: number;
};

type AttendanceDetail = {
  type: keyof AttendanceCounts;
  dateTime: Date;
};

const attendanceLabels: Record<keyof AttendanceCounts, string> = {
  training: 'Тренировки',
  volleymania: 'Volley Mania',
  ivl: 'IVL',
};

const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: format(new Date(2026, index, 1), 'LLLL', { locale: bg }),
}));

type SortColumn = 'names' | 'training' | 'volleymania' | 'ivl' | 'total';
type SortDirection = 'asc' | 'desc';

const AttendancesPage = () => {
  const { data, isLoading: isUsersLoading } = useData();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return String(now.getMonth() + 1);
  });
  const [selectedYear, setSelectedYear] = useState(() => {
    return String(new Date().getFullYear());
  });
  const [registeredPlayersOnly, setRegisteredPlayersOnly] = useState(true);
  const [includedEventTypes, setIncludedEventTypes] = useState<Record<keyof AttendanceCounts, boolean>>({
    training: true,
    volleymania: true,
    ivl: false,
  });
  const selectedEventTypes = useMemo(
    () => (Object.keys(attendanceLabels) as (keyof AttendanceCounts)[]).filter((type) => includedEventTypes[type]),
    [includedEventTypes]
  );
  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return [currentYear - 1, currentYear, currentYear + 1].map(String);
  }, []);
  const [sortConfig, setSortConfig] = useState<{ column: SortColumn; direction: SortDirection }>({
    column: 'names',
    direction: 'asc',
  });

  const dateFilters: Filter[] = useMemo(() => {
    const year = Number(selectedYear);
    const month = Number(selectedMonth);
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 1);

    return [
      { field: 'dateTime', operator: '>=', value: startDate },
      { field: 'dateTime', operator: '<', value: endDate },
    ];
  }, [selectedMonth, selectedYear]);

  const { data: training, loading: isTrainingLoading } = useLiveData<AttendanceEvent[]>(
    QUERY_KEYS.TRAINING,
    undefined,
    dateFilters
  );
  const { data: volleyMania, loading: isVolleyManiaLoading } = useLiveData<AttendanceEvent[]>(
    QUERY_KEYS.VOLLEYMANIA,
    undefined,
    dateFilters
  );
  const { data: ivl, loading: isIvlLoading } = useLiveData<AttendanceEvent[]>(QUERY_KEYS.IVL, undefined, dateFilters);

  const attendance = useMemo(() => {
    const counts = new Map<string, AttendanceCounts>(
      data.users.map((user) => [user.id, { training: 0, volleymania: 0, ivl: 0 }])
    );
    const details = new Map<string, AttendanceDetail[]>(data.users.map((user) => [user.id, []]));
    const countAttendance = (events: AttendanceEvent[] | undefined, type: keyof AttendanceCounts) => {
      events?.forEach((event) => {
        Object.entries(event.responses ?? {}).forEach(([userId, response]) => {
          if (response.answer !== 'yes') return;
          const userCounts = counts.get(userId);
          const userDetails = details.get(userId);
          if (userCounts && userDetails) {
            userCounts[type] += 1;
            userDetails.push({ type, dateTime: getDateByTimestamp(event.dateTime) });
          }
        });
      });
    };

    countAttendance(training, 'training');
    countAttendance(volleyMania, 'volleymania');
    countAttendance(ivl, 'ivl');

    return data.users.map((user) => {
      const countsForUser = counts.get(user.id)!;
      return {
        id: user.id,
        names: user.names,
        ...countsForUser,
        total: selectedEventTypes.reduce((total, type) => total + countsForUser[type], 0),
        details: details.get(user.id) ?? [],
      };
    });
  }, [data.users, training, volleyMania, ivl, selectedEventTypes]);

  const sortedAttendance = useMemo(() => {
    const registeredUserIds = new Set(
      data.users.filter((user) => user.isMember && user.isActive).map((user) => user.id)
    );
    const filteredAttendance = registeredPlayersOnly
      ? attendance.filter((user) => registeredUserIds.has(user.id))
      : attendance;

    return [...filteredAttendance].sort((a, b) => {
      const valueA = a[sortConfig.column];
      const valueB = b[sortConfig.column];
      const comparison =
        typeof valueA === 'string' && typeof valueB === 'string'
          ? valueA.localeCompare(valueB)
          : Number(valueA) - Number(valueB);

      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [attendance, data.users, registeredPlayersOnly, sortConfig]);

  const handleSort = (column: SortColumn) => {
    setSortConfig((previous) => ({
      column,
      direction: previous.column === column && previous.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const isLoading = isUsersLoading || isTrainingLoading || isVolleyManiaLoading || isIvlLoading;
  const columnCount = selectedEventTypes.length + 2;

  const renderSortableHeader = (column: SortColumn, label: string, key?: string) => (
    <TableHead
      key={key}
      className={cn(column !== 'names' && 'text-center')}
      aria-sort={sortConfig.column === column ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        className={cn('flex items-center gap-1 whitespace-nowrap', column !== 'names' && 'mx-auto justify-center')}
        onClick={() => handleSort(column)}>
        {label}
        {sortConfig.column === column ? (
          <ArrowUp
            aria-hidden="true"
            className={cn('size-4 transition-transform', sortConfig.direction === 'desc' && 'rotate-180')}
          />
        ) : null}
      </button>
    </TableHead>
  );

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-4">
        <Link to="/dashboard" className={cn(buttonVariants({ variant: 'outline' }))}>
          <ArrowLeft />
          Назад
        </Link>

        <Title title="Присъствия" />

        <div className="w-full rounded-lg border bg-muted/30 p-3 sm:p-4">
          <div className="mb-3 flex items-center gap-3 border-b pb-3">
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold">Филтри</h3>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="report-month">
                Месец
              </label>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger id="report-month" aria-label="Месец" className="w-40 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {monthOptions.map((month) => (
                    <SelectItem key={month.value} value={month.value}>
                      {month.label.charAt(0).toLocaleUpperCase('bg-BG') + month.label.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="report-year">
                Година
              </label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger id="report-year" aria-label="Година" className="w-28 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(Object.keys(attendanceLabels) as (keyof AttendanceCounts)[]).map((type) => (
              <label
                key={type}
                className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm transition-colors hover:bg-accent">
                <Checkbox
                  checked={includedEventTypes[type]}
                  onCheckedChange={(checked) =>
                    setIncludedEventTypes((previous) => ({ ...previous, [type]: checked === true }))
                  }
                />
                {attendanceLabels[type]}
              </label>
            ))}

            <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm transition-colors hover:bg-accent">
              <Checkbox
                checked={registeredPlayersOnly}
                onCheckedChange={(checked) => setRegisteredPlayersOnly(checked === true)}
              />
              Само картотекирани
            </label>
          </div>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            {renderSortableHeader('names', 'Имена')}
            {renderSortableHeader('total', 'Общо')}
            {selectedEventTypes.map((type) => renderSortableHeader(type, attendanceLabels[type], type))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={columnCount} className="text-center text-muted-foreground">
                <div className="flex justify-center">
                  <Loader2 className="animate-spin" />
                </div>
              </TableCell>
            </TableRow>
          ) : sortedAttendance.length > 0 ? (
            sortedAttendance.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <span>{user.names}</span>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Подробности за присъствията на ${user.names}`}>
                          <Info aria-hidden="true" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="max-h-80 overflow-y-auto">
                        <p className="mb-3 font-semibold">Присъствия на {user.names}</p>
                        <div className="flex flex-col gap-3">
                          {selectedEventTypes.map((type) => {
                            const events = user.details
                              .filter((event) => event.type === type)
                              .sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime());

                            return (
                              <div key={type}>
                                <p className="text-sm font-medium">
                                  {attendanceLabels[type]} ({events.length})
                                </p>
                                {events.length > 0 ? (
                                  <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                                    {events.map((event, index) => (
                                      <li
                                        key={`${type}-${event.dateTime.getTime()}-${index}`}
                                        className="flex items-center gap-1">
                                        {event.dateTime.getTime() > Date.now() ? (
                                          <Timer aria-hidden="true" className="h-4 w-4 shrink-0 text-yellow-500" />
                                        ) : (
                                          <CircleCheckBig
                                            aria-hidden="true"
                                            className="h-4 w-4 shrink-0 text-green-600"
                                          />
                                        )}
                                        {format(event.dateTime, 'dd.MM.yyyy HH:mm')}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-sm text-muted-foreground">Няма присъствия</p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-3 border-t pt-3 text-sm font-semibold">Общо: {user.total}</div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableCell>
                <TableCell className="text-center">{user.total}</TableCell>
                {selectedEventTypes.map((type) => (
                  <TableCell key={type} className="text-center">
                    {user[type]}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={columnCount} className="text-center text-muted-foreground">
                Няма регистрирана активност
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
};

export { AttendancesPage };
