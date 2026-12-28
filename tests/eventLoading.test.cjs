const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const React = require('react');
const { QueryClient, QueryObserver } = require('@tanstack/react-query');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const today = new Date(2026, 11, 21);
const keys = Object.fromEntries(
  ['teams', 'halls', 'members', 'training', 'ivl', 'volleymania', 'users', 'version'].map((key) => [key.toUpperCase(), key])
);
const component = () => null;
const ui = new Proxy({}, { get: (_target, name) => name === '__esModule' ? true : component });

const load = (file, mocks, globals = {}) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  });
  const context = {
    exports: {},
    require: (name) => Object.hasOwn(mocks, name) ? mocks[name] : require(name),
    console,
    ...globals,
  };
  vm.runInNewContext(outputText, context);
  return context.exports;
};

test('authenticated routes retain route-specific data and load upcoming events with server-side filters', () => {
  for (const pathname of ['/', '/dashboard/teams']) {
    const calls = [];
    const { DataProvider } = load('src/contexts/DataProvider.tsx', {
      react: { ...React, useMemo: (factory) => factory(), useEffect() {} },
      '@/components': ui,
      '@/constants': { QUERY_KEYS: keys },
      '@/contexts': { useAuth: () => ({ user: { id: 'user' } }) },
      '@/hooks': {
        useLiveData: (collection, _id, filters, enabled, options) => {
          calls.push({ collection, filters, enabled, ...options });
          return { data: [], loading: false };
        },
      },
      '@/lib': {
        getDateByTimestamp: (value) => value,
        getDisplayedRole: (role) => role,
        getRoleFormValues: (role) => ({ role, isPlayingCoach: false }),
        getUnconfirmedEventSummary: () => ({ totalCount: 0 }),
        isCoachRole: () => false,
        updateAppBadge: async () => {},
      },
      '@/hooks/useTodayStart': { useTodayStart: () => today },
      'react-router-dom': { useLocation: () => ({ pathname }) },
    });
    DataProvider({ children: null });
    const routeData = calls.filter((call) => ['teams', 'halls'].includes(call.collection));
    for (const call of routeData) {
      assert.equal(call.retainDataWhenDisabled, true);
      assert.equal(call.cacheScope, 'user');
    }

    const events = calls.filter((call) => ['training', 'ivl', 'volleymania'].includes(call.collection));
    assert.equal(events.length, 3);
    for (const call of events) {
      assert.equal(call.enabled, true);
      assert.equal(call.filters.length, 1);
      assert.equal(call.filters[0].field, 'dateTime');
      assert.equal(call.filters[0].operator, '>=');
      assert.equal(call.filters[0].value.getTime(), today.getTime());
      assert.equal(call.retainDataWhenDisabled, true);
    }
  }
});

test('live event data is retained while disabled and reused when its listener restarts', () => {
  let cursor = 0;
  let state = [];
  let refs = [];
  let currentEffect;
  let currentDependencies;
  let cleanup;
  let listeners = [];
  let unsubscribeCount = 0;
  const { useLiveData } = load('src/hooks/useLiveData.ts', {
    react: {
      useState: (initial) => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value) => {
          state[index] = typeof value === 'function' ? value(state[index]) : value;
        }];
      },
      useRef: (initial) => {
        const index = cursor++;
        if (!(index in refs)) refs[index] = { current: initial };
        return refs[index];
      },
      useEffect: (effect, dependencies) => {
        cursor++;
        currentEffect = { effect, dependencies };
      },
    },
    '@/config': { db: {} },
    'firebase/firestore': {
      collection: (_db, name) => name,
      query: (collection) => collection,
      onSnapshot: (_query, _options, callback) => {
        const listener = { callback };
        listeners.push(listener);
        return () => { unsubscribeCount++; };
      },
    },
    sonner: { toast: { error() {} } },
  });

  const render = (enabled, cacheScope = 'user-1') => {
    cursor = 0;
    const result = useLiveData('events', undefined, undefined, enabled, {
      retainDataWhenDisabled: true,
      cacheScope,
    });
    const { effect, dependencies } = currentEffect;
    const changed = !currentDependencies ||
      dependencies.some((dependency, index) => !Object.is(dependency, currentDependencies[index]));
    if (changed) {
      cleanup?.();
      cleanup = effect();
      currentDependencies = dependencies;
    }
    return result;
  };

  render(true);
  listeners[0].callback({
    docs: [{ id: 'event-1', data: () => ({ title: 'Practice' }) }],
    metadata: { fromCache: false },
  });
  const latestSnapshot = render(true).data;
  assert.equal(latestSnapshot.length, 1);
  assert.equal(latestSnapshot[0].id, 'event-1');
  assert.equal(latestSnapshot[0].title, 'Practice');

  const disabled = render(false);
  assert.strictEqual(disabled.data, latestSnapshot);
  assert.equal(disabled.loading, false);
  assert.equal(unsubscribeCount, 1);

  const reenabled = render(true);
  assert.strictEqual(reenabled.data, latestSnapshot);
  assert.equal(reenabled.loading, false);
  assert.equal(listeners.length, 2);

  listeners[1].callback({ docs: [], metadata: { fromCache: true } });
  const cachedRefresh = render(true);
  assert.strictEqual(cachedRefresh.data, latestSnapshot);
  assert.equal(cachedRefresh.loading, false);

  listeners[1].callback({ docs: [], metadata: { fromCache: false } });
  assert.equal(render(true).data.length, 0);

  assert.equal(render(false, 'user-2').data, undefined);
});

test('the archive component is not mounted until the archive button opens it', () => {
  let open = false;
  const Archive = () => null;
  const { EventsMatchesList } = load('src/components/ui/EventsMatchesList.tsx', {
    react: { ...React, useState: () => [open, (value) => { open = value; }] },
    '@/components': { ...Object.fromEntries([
      'Button', 'Collapsible', 'CollapsibleContent', 'CollapsibleTrigger', 'EventMatchItem', 'NotFoundEvents',
    ].map((name) => [name, component])), ArchivedEvents: Archive },
    '@/contexts': { useData: () => ({ data: { halls: [], teams: [], ivl: [] } }) },
    '@/lib': {},
  });
  const containsArchive = (node) => {
    if (!node || typeof node !== 'object') return false;
    if (node.type === Archive) return true;
    return React.Children.toArray(node.props?.children).some(containsArchive);
  };
  let tree = EventsMatchesList({ queryKey: 'ivl' });
  assert.equal(containsArchive(tree), false);
  React.Children.toArray(tree.props.children)[0].props.onOpenChange(true);
  tree = EventsMatchesList({ queryKey: 'ivl' });
  assert.equal(containsArchive(tree), true);
  React.Children.toArray(tree.props.children)[0].props.onOpenChange(false);
  assert.equal(containsArchive(EventsMatchesList({ queryKey: 'ivl' })), false);
});

test('archive queries fetch only past events once and reuse fresh cached results when reopened', async () => {
  let options;
  let reads = 0;
  let constraint;
  const records = [
    { id: 'yesterday', dateTime: new Date(today.getTime() - 1) },
    { id: 'midnight', dateTime: today },
    { id: 'tomorrow', dateTime: new Date(2026, 11, 22) },
  ];
  const { ArchivedEvents } = load('src/components/ui/ArchivedEvents.tsx', {
    '@/components': ui,
    '@/contexts': { useAuth: () => ({ user: { id: 'user' } }) },
    '@/config': { db: {} },
    '@/lib': {},
    '@/hooks/useTodayStart': { useTodayStart: () => today },
    '@tanstack/react-query': { useQuery: (value) => { options = value; return { isLoading: true }; } },
    'firebase/firestore': {
      collection: (_db, name) => name,
      where: (field, operator, value) => ({ field, operator, value }),
      query: (collection, filter) => { constraint = filter; return { collection, filter }; },
      getDocs: async ({ filter }) => {
        reads++;
        return {
          docs: records.filter((record) => record.dateTime < filter.value)
            .map((record) => ({ id: record.id, data: () => record })),
        };
      },
    },
    sonner: { toast: { error() {} } },
  });
  ArchivedEvents({ queryKey: 'ivl', halls: [], teams: [] });
  assert.equal(reads, 0);
  const client = new QueryClient();
  try {
    const events = await client.fetchQuery(options);
    assert.equal(events.map((event) => event.id).join(','), 'yesterday');
    assert.equal(constraint.field, 'dateTime');
    assert.equal(constraint.operator, '<');
    assert.equal(constraint.value.getTime(), today.getTime());
    await client.fetchQuery(options);
    assert.equal(reads, 1);
    assert.equal(options.refetchOnWindowFocus, false);
    assert.equal(options.refetchOnReconnect, false);
  } finally {
    client.clear();
  }
});

test('the day cutoff advances at midnight and catches up after the app resumes', () => {
  let now = new Date(2026, 11, 21, 23, 59, 30).getTime();
  let state;
  let initialized = false;
  let timer;
  let delay;
  let cleanup;
  const listeners = new Map();
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const { useTodayStart } = load('src/hooks/useTodayStart.ts', {
    react: {
      useState: (initial) => {
        if (!initialized) { state = initial(); initialized = true; }
        return [state, (value) => { state = typeof value === 'function' ? value(state) : value; }];
      },
      useEffect: (setup) => { cleanup?.(); cleanup = setup(); },
    },
  }, {
    Date: Clock,
    setTimeout: (callback, milliseconds) => { timer = callback; delay = milliseconds; return 1; },
    clearTimeout() {},
    document: {
      addEventListener: (name, callback) => listeners.set(name, callback),
      removeEventListener: (name) => listeners.delete(name),
    },
  });
  assert.equal(useTodayStart().getTime(), today.getTime());
  assert.equal(delay, 30_000);
  now += 30_000;
  timer();
  assert.equal(useTodayStart().getTime(), new Date(2026, 11, 22).getTime());
  now = new Date(2026, 11, 24, 10).getTime();
  listeners.get('visibilitychange')();
  assert.equal(useTodayStart().getTime(), new Date(2026, 11, 24).getTime());
  cleanup();
});

test('opening the notification menu reuses a fresh status instead of repeating the callable read', async () => {
  const client = new QueryClient();
  let options;
  let requests = 0;
  const { usePushNotifications } = load('src/hooks/usePushNotifications.ts', {
    '@/contexts': { useAuth: () => ({ user: { id: 'user' } }) },
    '@/lib/pushNotifications': {
      getPushNotificationsEnabled: async () => { requests++; return false; },
    },
    '@tanstack/react-query': {
      useIsMutating: () => 0,
      useMutation: () => ({}),
      useQueryClient: () => client,
      useQuery: (value) => { options = value; return { data: true }; },
    },
    sonner: { toast: { error() {} } },
  }, {
    window: { Notification: {} },
    Notification: { permission: 'granted' },
    localStorage: { getItem: () => 'true', setItem() {} },
  });
  usePushNotifications();
  try {
    const stopHomepage = new QueryObserver(client, options).subscribe(() => {});
    await client.fetchQuery(options);
    stopHomepage();
    assert.equal(requests, 1, 'a persisted status must still revalidate on a cold start');
    const stopMenu = new QueryObserver(client, options).subscribe(() => {});
    assert.equal(requests, 1, 'the menu must reuse the newly confirmed status');
    stopMenu();
  } finally {
    client.clear();
  }
});

test('calendar titles preserve team order and scores without rendering React HTML', () => {
  const { EventMatchItem } = load('src/components/ui/EventMatchItem.tsx', {
    '@/components': ui,
    '@/contexts': { useData: () => ({ data: {} }) },
    '@/constants': { TEAM_NAME: 'AVC Tsunami' },
  });
  const props = { id: 'match', opponent: 'Guest & Co', hall: 'Hall', dateTime: today, queryKey: 'ivl' };
  assert.equal(EventMatchItem({ ...props, isHost: true }).props.calendarTitle, 'AVC Tsunami vs Guest & Co');
  assert.equal(EventMatchItem({ ...props, isHost: false }).props.calendarTitle, 'Guest & Co vs AVC Tsunami');
  assert.equal(
    EventMatchItem({ ...props, isHost: true, gamesHost: '3', gamesGuest: '1' }).props.calendarTitle,
    'AVC Tsunami 3:1 Guest & Co'
  );
});

test('upcoming events allow voting even when they are not the current event', () => {
  const EventResponse = () => null;
  const components = new Proxy({}, {
    get: (_target, name) => name === 'EventResponse' ? EventResponse : component,
  });
  const { EventItem } = load('src/components/ui/EventItem.tsx', {
    react: {
      ...React,
      useEffect: () => {},
      useMemo: (factory) => factory(),
      useRef: () => ({ current: null }),
      useState: (initial) => [initial, () => {}],
    },
    '@/components': components,
    '@/contexts': {
      useData: () => ({
        data: { loggedInUser: { id: 'user', role: 'member', isActive: true }, training: [] },
      }),
    },
    '@/hooks': { useUsersByResponse: () => ({ yes: [], no: [] }) },
    '@/lib': {
      cn: (...classes) => classes.filter(Boolean).join(' '),
      getDataById: () => undefined,
      isCoachRole: () => false,
      wrapUrlsInLinks: (value) => value,
    },
    '@/constants': {
      QUERY_KEYS: { TRAINING: 'training', VOLLEYMANIA: 'volleymania' },
      TEAM_NAME: 'AVC Tsunami',
    },
    '@/api': { setDocument() {}, updateDocument() {} },
    '@tanstack/react-query': { useMutation: () => ({ mutate() {} }) },
    'react-router-dom': { useLocation: () => ({ hash: '', key: 'default' }), useNavigate: () => () => {} },
    'calendar-link': { google: () => '#' },
  });
  const tree = EventItem({
    isCurrent: false,
    isFuture: true,
    queryKey: 'training',
    eventId: 'second-training',
    dateTime: new Date(2026, 11, 22, 18),
    title: 'Тренировка',
    calendarTitle: 'Тренировка',
    hall: 'Зала',
  });
  const containsResponse = (node) => {
    if (!node || typeof node !== 'object') return false;
    if (node.type === EventResponse) return true;
    return React.Children.toArray(node.props?.children).some(containsResponse);
  };
  assert.equal(containsResponse(tree), true);
});

test('event cards show the selected hall town without changing the calendar location', () => {
  const CardDescription = () => null;
  const components = new Proxy({}, {
    get: (_target, name) => name === 'CardDescription' ? CardDescription : component,
  });
  let calendarLocation;
  const { EventItem } = load('src/components/ui/EventItem.tsx', {
    react: {
      ...React,
      useEffect: () => {},
      useMemo: (factory) => factory(),
      useRef: () => ({ current: null }),
      useState: (initial) => [initial, () => {}],
    },
    '@/components': components,
    '@/contexts': {
      useData: () => ({
        data: {
          training: [],
          halls: [
            { id: 'sofia', name: 'Зала', town: '217' },
            { id: 'plovdiv', name: 'Зала', town: '176' },
            { id: 'old', name: 'Стара' },
          ],
        },
      }),
    },
    '@/hooks': { useUsersByResponse: () => ({ yes: [], no: [] }) },
    '@/lib': {
      cn: () => '',
      getDataById: () => undefined,
      getTownLabel: (id) => ({ 217: 'София', 176: 'Пловдив' })[id],
      isCoachRole: () => false,
      wrapUrlsInLinks: (value) => value,
    },
    '@/constants': { QUERY_KEYS: { TRAINING: 'training', VOLLEYMANIA: 'volleymania' }, TEAM_NAME: 'AVC Tsunami' },
    '@/api': { setDocument() {}, updateDocument() {} },
    '@tanstack/react-query': { useMutation: () => ({ mutate() {} }) },
    'react-router-dom': { useLocation: () => ({ hash: '', key: 'default' }), useNavigate: () => () => {} },
    'calendar-link': { google: (event) => { calendarLocation = event.location; return '#'; } },
  });
  const text = (node) => {
    if (typeof node === 'string') return node;
    if (!node || typeof node !== 'object') return '';
    return React.Children.toArray(node.props?.children).map(text).join('');
  };
  const descriptions = (node) => {
    if (!node || typeof node !== 'object') return [];
    return [
      ...(node.type === CardDescription ? [text(node)] : []),
      ...React.Children.toArray(node.props?.children).flatMap(descriptions),
    ];
  };
  const render = (hallId, hall = 'Зала') => EventItem({
    queryKey: 'training',
    eventId: 'event',
    dateTime: new Date(2027, 0, 1, 18),
    title: 'Тренировка',
    calendarTitle: 'Тренировка',
    hall,
    hallId,
    isFuture: true,
  });

  assert.ok(descriptions(render('sofia')).includes('зала Зала, София'));
  assert.ok(descriptions(render('plovdiv')).includes('зала Зала, Пловдив'));
  assert.ok(descriptions(render('old', 'Стара')).includes('зала Стара'));
  assert.ok(descriptions(render('missing')).includes('зала Зала'));
  assert.equal(calendarLocation, 'зала Зала');
});

test('the calendar dialog closes after either choice or when the app is hidden', () => {
  const Dialog = () => null;
  const listeners = new Map();
  let downloaded = false;
  let revoked = false;
  const document = {
    hidden: false,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
    createElement: () => ({ click: () => { downloaded = true; }, remove() {} }),
    body: { append() {} },
  };
  const window = {
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
    setTimeout: (callback) => callback(),
  };
  let open = false;
  const cleanups = [];
  const { EventItem } = load('src/components/ui/EventItem.tsx', {
    react: {
      ...React,
      useEffect: (effect) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); },
      useMemo: (factory) => factory(),
      useRef: () => ({ current: null }),
      useState: () => [open, (value) => { open = value; }],
    },
    '@/components': new Proxy({}, {
      get: (_target, name) => name === 'Dialog' ? Dialog : component,
    }),
    '@/contexts': { useData: () => ({ data: { training: [] } }) },
    '@/hooks': { useUsersByResponse: () => ({ yes: [], no: [] }) },
    '@/lib': {
      cn: () => '',
      getDataById: () => undefined,
      isCoachRole: () => false,
      wrapUrlsInLinks: (value) => value,
    },
    '@/constants': { QUERY_KEYS: { TRAINING: 'training', VOLLEYMANIA: 'volleymania' }, TEAM_NAME: 'AVC Tsunami' },
    '@/api': {},
    '@tanstack/react-query': { useMutation: () => ({ mutate() {} }) },
    'react-router-dom': { useLocation: () => ({ hash: '', key: 'default' }), useNavigate: () => () => {} },
    'calendar-link': { google: () => 'https://calendar.google.com/', ics: () => 'data:text/calendar,test' },
  }, {
    document, window, Blob,
    URL: { createObjectURL: () => 'blob:event', revokeObjectURL: () => { revoked = true; } },
    navigator: { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5 },
  });
  const render = () => {
    const tree = EventItem({
      isFuture: true, queryKey: 'training', eventId: '1', dateTime: new Date(2027, 0, 1),
      title: 'Тренировка', calendarTitle: 'Тренировка', hall: 'Зала',
    });
    const findDialog = (node) => {
      if (!node || typeof node !== 'object') return undefined;
      if (node.type === Dialog) return node;
      return React.Children.toArray(node.props?.children).map(findDialog).find(Boolean);
    };
    return findDialog(tree);
  };

  const dialog = render();
  const findChoice = (node, label) => {
    if (!node || typeof node !== 'object') return undefined;
    if (['a', 'button'].includes(node.type) && React.Children.toArray(node.props?.children).includes(label)) return node;
    return React.Children.toArray(node.props?.children).map((child) => findChoice(child, label)).find(Boolean);
  };
  const google = findChoice(dialog, 'Google календар');
  const apple = findChoice(dialog, 'Apple календар');
  assert.equal(google.props.href, 'https://calendar.google.com/');
  assert.equal(google.props.target, '_blank');
  assert.equal(dialog.props.open, false);
  dialog.props.onOpenChange(true);
  assert.equal(render().props.open, true);
  google.props.onClick();
  assert.equal(open, false);
  dialog.props.onOpenChange(true);
  apple.props.onClick();
  assert.equal(open, false);
  assert.equal(downloaded, true);
  assert.equal(revoked, true);
  dialog.props.onOpenChange(true);
  listeners.get('visibilitychange')();
  assert.equal(open, true);
  document.hidden = true;
  listeners.get('visibilitychange')();
  assert.equal(open, false);
  dialog.props.onOpenChange(true);
  listeners.get('pagehide')();
  assert.equal(open, false);
  cleanups.forEach((cleanup) => cleanup());
  assert.equal(listeners.size, 0);
});

test('the schedule badge stays inline regardless of the active navigation item', () => {
  let pathname = '/team';
  let count = 2;
  const { HeaderNav } = load('src/components/ui/HeaderNav.tsx', {
    'react-router-dom': { Link: component, useLocation: () => ({ pathname }) },
    '@/components': { buttonVariants: () => '' },
    '@/contexts': { useData: () => ({ data: { loggedInUser: { id: 'user', isMember: true } } }) },
    '@/lib': {
      cn: (...classes) => classes.filter(Boolean).join(' '),
      getUnconfirmedEventSummary: () => ({ totalCount: count }),
      isCoachRole: () => false,
    },
  });
  const scheduleBadge = () => {
    const wrapper = React.Children.toArray(HeaderNav().props.children)[0];
    const link = wrapper.props.children;
    return React.Children.toArray(link.props.children).find((child) => child.type === 'span');
  };

  assert.equal(scheduleBadge().props.children, 2);
  assert.doesNotMatch(scheduleBadge().props.className, /\babsolute\b/);
  pathname = '/';
  count = 100;
  assert.equal(scheduleBadge().props.children, '99+');
  assert.doesNotMatch(scheduleBadge().props.className, /\babsolute\b/);
  count = 0;
  assert.equal(scheduleBadge(), undefined);
});

test('saving an attendance response removes the URL anchor only on success', async () => {
  const EventResponse = () => null;
  const calls = [];
  let location = { pathname: '/', search: '?view=list', hash: '#event-training-1', state: { source: 'notification' } };
  let shouldFail = false;
  let pending;
  const { EventItem } = load('src/components/ui/EventItem.tsx', {
    react: {
      ...React, useEffect() {}, useMemo: (factory) => factory(), useRef: () => ({ current: null }),
      useState: (initial) => [initial, () => {}],
    },
    '@/components': new Proxy({}, { get: (_target, name) => name === 'EventResponse' ? EventResponse : component }),
    '@/contexts': { useData: () => ({ data: { loggedInUser: { id: 'user', isActive: true }, training: [] } }) },
    '@/hooks': { useUsersByResponse: () => ({ yes: [], no: [] }) },
    '@/lib': {
      cn: () => '',
      getDataById: () => undefined,
      isCoachRole: () => false,
      wrapUrlsInLinks: (value) => value,
    },
    '@/constants': { QUERY_KEYS: { TRAINING: 'training', VOLLEYMANIA: 'volleymania' }, TEAM_NAME: 'AVC Tsunami' },
    '@/api': { setDocument: async () => { if (shouldFail) throw new Error('save failed'); } },
    '@tanstack/react-query': {
      useMutation: (options) => ({
        mutate: (value) => {
          pending = options.mutationFn(value).then(options.onSuccess, options.onError);
        },
      }),
    },
    'react-router-dom': {
      useLocation: () => location,
      useNavigate: () => (...args) => calls.push(args),
    },
    'calendar-link': { google: () => '#' },
    sonner: { toast: { error() {} } },
  }, { console: { error() {} } });

  const respond = (answer) => {
    const tree = EventItem({
      isFuture: true, queryKey: 'training', eventId: '1', dateTime: new Date(2027, 0, 1),
      title: 'Тренировка', calendarTitle: 'Тренировка', hall: 'Зала',
    });
    const findResponse = (node) => {
      if (!node || typeof node !== 'object') return undefined;
      if (node.type === EventResponse) return node;
      return React.Children.toArray(node.props?.children).map(findResponse).find(Boolean);
    };
    findResponse(tree).props.onChange(answer);
    return pending;
  };

  for (const answer of ['yes', 'no']) {
    await respond(answer);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0].pathname, '/');
    assert.equal(calls[0][0].search, '?view=list');
    assert.equal(calls[0][0].hash, '');
    assert.equal(calls[0][1].replace, true);
    assert.strictEqual(calls[0][1].state, location.state);
    calls.length = 0;
  }

  shouldFail = true;
  await respond('yes');
  assert.equal(calls.length, 0);

  shouldFail = false;
  location = { ...location, hash: '' };
  await respond('yes');
  assert.equal(calls.length, 0);
});
