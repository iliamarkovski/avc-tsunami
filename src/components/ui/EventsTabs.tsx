import { EventsMatchesList, EventsTrainingsList, TabsContent, TabsList, TabsTrigger } from '@/components';
import { LOCAL_STORAGE_TAB, QUERY_KEYS } from '@/constants';
import { useData } from '@/contexts';
import { QueryKeys } from '@/types';
import { Tabs } from '@radix-ui/react-tabs';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

type Tabs = {
  title: string;
  value: QueryKeys;
}[];

const tabs: Tabs = [
  {
    title: 'Volley Mania',
    value: QUERY_KEYS.VOLLEYMANIA,
  },
  {
    title: 'IVL',
    value: QUERY_KEYS.IVL,
  },
  {
    title: 'Тренировки',
    value: QUERY_KEYS.TRAINING,
  },
];

const EventsTabs = () => {
  const { data } = useData();
  const { loggedInUser } = data;
  const location = useLocation();
  const navigate = useNavigate();
  const { hash, key } = location;

  const savedTab = localStorage.getItem(LOCAL_STORAGE_TAB) as QueryKeys | null;
  const targetTab = tabs.find((tab) => hash.startsWith(`#event-${tab.value}-`))?.value;
  const [selectedTab, setSelectedTab] = useState(targetTab || savedTab || tabs[0].value);

  useEffect(() => {
    if (targetTab) {
      setSelectedTab(targetTab);
      localStorage.setItem(LOCAL_STORAGE_TAB, targetTab);
    }
  }, [hash, targetTab, key]);

  const handleTabChange = (value: QueryKeys) => {
    setSelectedTab(value);
    localStorage.setItem(LOCAL_STORAGE_TAB, value);
    if (location.hash) {
      navigate({ pathname: location.pathname, search: location.search, hash: '' }, { replace: true });
    }
  };

  return (
    <Tabs value={selectedTab} onValueChange={(e) => handleTabChange(e as QueryKeys)}>
      <TabsList className="flex w-full">
        {tabs.map((tab) => {
          if (!loggedInUser && tab.value === QUERY_KEYS.TRAINING) {
            return;
          }

          return (
            <TabsTrigger key={`trigger-${tab.value}`} value={tab.value} className="flex-1">
              {tab.title}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {tabs.map((tab) => {
        if (!loggedInUser && tab.value === QUERY_KEYS.TRAINING) {
          return;
        }

        return (
          <TabsContent key={`content-${tab.value}`} value={tab.value}>
            {tab.value === QUERY_KEYS.TRAINING ? <EventsTrainingsList /> : <EventsMatchesList queryKey={tab.value} />}
          </TabsContent>
        );
      })}
    </Tabs>
  );
};

export { EventsTabs };
