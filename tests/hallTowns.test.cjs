const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const vm = require('node:vm');
const React = require('react');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const load = (file, mocks = {}, globals = {}) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  });
  const context = {
    exports: {},
    require: (name) => Object.hasOwn(mocks, name) ? mocks[name] : require(name),
    ...globals,
  };
  vm.runInNewContext(outputText, context);
  return context.exports;
};

const { TOWNS } = load('functions/src/towns.ts');
const townHelpers = load('functions/src/townLabels.ts', { './towns': { TOWNS } });
const { getHallLabel } = load('src/lib/towns.ts', { '../../functions/src/townLabels': townHelpers });
const keys = { HALLS: 'halls', TEAMS: 'teams' };
const component = () => null;
const ui = new Proxy({}, { get: (_target, name) => name === '__esModule' ? true : component });

const descendants = (element) => {
  if (!React.isValidElement(element)) return [];
  return [element, ...React.Children.toArray(element.props.children).flatMap(descendants)];
};

test('dialog and town popover share Radix focus and dismissal layers', () => {
  const dialog = createRequire(require.resolve('@radix-ui/react-dialog'));
  const popover = createRequire(require.resolve('@radix-ui/react-popover'));
  for (const dependency of ['@radix-ui/react-focus-scope', '@radix-ui/react-dismissable-layer']) {
    assert.equal(dialog.resolve(dependency), popover.resolve(dependency));
  }
});

test('Sofia is first and the other towns are in Bulgarian alphabetical order', () => {
  assert.equal(TOWNS[0].name, 'София');
  for (let i = 2; i < TOWNS.length; i++) {
    assert.ok(TOWNS[i - 1].name.localeCompare(TOWNS[i].name, 'bg') <= 0);
  }
});

test('town selection distinguishes identically named towns and stores their IDs', () => {
  let selectProps;
  const SearchableSelect = (props) => {
    selectProps = props;
    return null;
  };
  const { TownSelect } = load('src/components/ui/TownSelect.tsx', {
    './SearchableSelect': { SearchableSelect },
    '@/constants': { TOWNS },
    '@/lib': { getTownLabel: townHelpers.getTownLabel },
  });
  let selected;
  const tree = TownSelect({ fieldValue: '38', onSelect: (value) => { selected = value; } });
  selectProps = descendants(tree).find((node) => node.type === SearchableSelect)?.props;
  const byala = selectProps.options.filter((option) => option.label === 'Бяла');
  assert.equal(byala.length, 2);
  assert.notEqual(byala[0].value, byala[1].value);
  assert.equal(selectProps.value, '38');
  assert.equal(selectProps.selectedLabel, 'Бяла (обл. Варна)');
  assert.equal(selectProps.placeholder, 'Избери град');
  assert.equal(selectProps.formControl, true);
  selectProps.onValueChange(byala[0].value);
  assert.equal(selected, byala[0].value);
});

test('searchable select uses a modal popover with a searchable scroll list', () => {
  let isMobile = false;
  let focused = false;
  const primitives = Object.fromEntries(
    ['Button', 'Command', 'CommandEmpty', 'CommandGroup', 'CommandInput', 'CommandItem', 'CommandList',
      'FormControl', 'Popover', 'PopoverContent', 'PopoverTrigger'].map((name) => [name, () => null])
  );
  const { SearchableSelect } = load('src/components/ui/SearchableSelect.tsx', {
    react: {
      ...React,
      useMemo: (factory) => factory(),
      useRef: () => ({ current: { focus: () => { focused = true; } } }),
      useState: () => [false, () => {}],
    },
    '@/lib': { cn: (...args) => args.filter(Boolean).join(' ') },
    '@/hooks': { useIsMobile: () => isMobile },
    './Button': { Button: primitives.Button },
    './Command': {
      Command: primitives.Command,
      CommandEmpty: primitives.CommandEmpty,
      CommandGroup: primitives.CommandGroup,
      CommandInput: primitives.CommandInput,
      CommandItem: primitives.CommandItem,
      CommandList: primitives.CommandList,
    },
    './Form': { FormControl: primitives.FormControl },
    './Popover': {
      Popover: primitives.Popover,
      PopoverContent: primitives.PopoverContent,
      PopoverTrigger: primitives.PopoverTrigger,
    },
  });
  const options = TOWNS.map((town) => ({ value: String(town.id), label: town.name }));
  const tree = SearchableSelect({ options, onValueChange() {} });
  const nodes = descendants(tree);
  const popover = nodes.find((node) => node.type === primitives.Popover);
  const content = nodes.find((node) => node.type === primitives.PopoverContent);
  const input = nodes.find((node) => node.type === primitives.CommandInput);
  const list = nodes.find((node) => node.type === primitives.CommandList);
  assert.equal(popover.props.modal, true);
  assert.equal(typeof content.props.onOpenAutoFocus, 'function');
  assert.equal(input.props.placeholder, 'Търси');
  assert.ok(list);
  assert.equal(nodes.filter((node) => node.type === primitives.CommandItem).length, TOWNS.length);

  isMobile = true;
  let prevented = false;
  const mobileContent = descendants(SearchableSelect({ options, onValueChange() {} }))
    .find((node) => node.type === primitives.PopoverContent);
  mobileContent.props.onOpenAutoFocus({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(focused, true);
});

test('searchable lists use an overlay scrollbar without changing option width', () => {
  const ScrollRoot = () => null;
  const ScrollViewport = () => null;
  const ScrollBar = () => null;
  const List = () => null;
  const command = Object.assign(() => null, { Input: component, List, Empty: component, Group: component, Item: component });
  const { CommandList } = load('src/components/ui/Command.tsx', {
    cmdk: { Command: command },
    '@radix-ui/react-scroll-area': { Root: ScrollRoot, Viewport: ScrollViewport },
    './ScrollArea': { ScrollBar },
    '@/lib': { cn: (...args) => args.filter(Boolean).join(' ') },
  });
  const nodes = descendants(CommandList({ children: 'options' }));
  const viewport = nodes.find((node) => node.type === ScrollViewport);
  const list = nodes.find((node) => node.type === List);
  assert.ok(viewport.props.className.includes('max-h-[300px]'));
  assert.equal(list.props.children, 'options');
  assert.ok(nodes.some((node) => node.type === ScrollBar));
});

test('hall forms retain and save town IDs while team forms remain unchanged', async () => {
  let defaults;
  let mutation;
  const writes = [];
  const { NameForm } = load('src/components/forms/NameForm.tsx', {
    '@/api': {
      addDocument: async (...args) => { writes.push(args); },
      updateDocument: async (...args) => { writes.push(args); },
    },
    '@/components': ui,
    '@/components/ui/TownSelect': { TownSelect: component },
    '@/constants': { QUERY_KEYS: keys },
    '@hookform/resolvers/zod': { zodResolver: () => () => {} },
    '@tanstack/react-query': { useMutation: (options) => { mutation = options.mutationFn; return { mutate: mutation }; } },
    'react-hook-form': {
      useForm: (options) => {
        defaults = options.defaultValues;
        return { control: {}, handleSubmit: (callback) => callback };
      },
    },
  });

  const hall = NameForm({ queryKey: keys.HALLS, id: 'hall-1', name: 'Зала', town: '217' });
  assert.equal(defaults.town, '217');
  await descendants(hall).find((node) => node.type === 'form').props.onSubmit({ name: 'Зала', town: '217' });
  assert.equal(writes[0][0], 'halls');
  assert.equal(writes[0][1], 'hall-1');
  assert.equal(writes[0][2].town, '217');

  const newHall = NameForm({ queryKey: keys.HALLS });
  assert.equal(defaults.town, '');
  await descendants(newHall).find((node) => node.type === 'form').props.onSubmit({ name: 'Нова', town: '176' });
  assert.equal(writes[1][0], 'halls');
  assert.equal(writes[1][1].town, '176');

  NameForm({ queryKey: keys.TEAMS, name: 'Отбор' });
  assert.equal(Object.hasOwn(defaults, 'town'), false);
  assert.equal(townHelpers.getTownLabel(), '-');
});

test('a town is required for new and existing halls, but not for teams', async () => {
  let resolver;
  const { NameForm } = load('src/components/forms/NameForm.tsx', {
    '@/api': {},
    '@/components': ui,
    '@/components/ui/TownSelect': { TownSelect: component },
    '@/constants': { QUERY_KEYS: keys },
    '@tanstack/react-query': { useMutation: () => ({}) },
    'react-hook-form': {
      useForm: (options) => {
        resolver = options.resolver;
        return { control: {}, handleSubmit: (callback) => callback };
      },
    },
  });
  const validate = (values) => resolver(values, undefined, { fields: {}, shouldUseNativeValidation: false });

  for (const id of [undefined, 'existing-hall']) {
    NameForm({ queryKey: keys.HALLS, id });
    for (const town of [undefined, '', '  ']) {
      const result = await validate({ name: 'Зала', town });
      assert.equal(result.errors.town.message, 'Задължително поле');
    }
    assert.equal((await validate({ name: 'Зала', town: '217' })).errors.town, undefined);
  }

  NameForm({ queryKey: keys.TEAMS });
  assert.equal((await validate({ name: 'Отбор' })).errors.town, undefined);
});

test('halls table displays towns and preserves them for editing; teams have no town column', () => {
  const cells = () => null;
  const heads = () => null;
  const nameForm = () => null;
  const pageUi = new Proxy({}, {
    get: (_target, name) => ({
      __esModule: true,
      TableCell: cells,
      TableHead: heads,
      NameForm: nameForm,
      buttonVariants: () => '',
    })[name] ?? component,
  });
  const { NamesPage } = load('src/components/pages/NamesPage.tsx', {
    '@/api': { deleteDocument: async () => {} },
    '@/components': pageUi,
    '@/constants': { QUERY_KEYS: keys },
    '@/contexts': {
      useData: () => ({
        data: {
          halls: [{ id: '1', name: 'Зала', town: '217' }, { id: '2', name: 'Стара' }],
          teams: [{ id: '3', name: 'Отбор' }],
        },
      }),
    },
    '@/lib': { cn: () => '' },
    '@/lib/towns': townHelpers,
    '@tanstack/react-query': { useMutation: () => ({}) },
    'react-router-dom': { Link: component },
  });
  const hallNodes = descendants(NamesPage({ queryKey: keys.HALLS }));
  const values = hallNodes.filter((node) => node.type === cells).map((node) => node.props.children);
  assert.ok(values.includes('София'));
  assert.ok(values.includes('-'));
  assert.equal(hallNodes.find((node) => node.type === nameForm && node.props.id === '1').props.town, '217');
  assert.ok(hallNodes.some((node) => node.type === heads && node.props.children === 'Град'));

  const teamNodes = descendants(NamesPage({ queryKey: keys.TEAMS }));
  assert.equal(teamNodes.some((node) => node.type === heads && node.props.children === 'Град'), false);
});

test('event management tables show hall towns and handle halls without towns', () => {
  const TableCell = () => null;
  const pageUi = new Proxy({}, {
    get: (_target, name) => ({ __esModule: true, TableCell, buttonVariants: () => '' })[name] ?? component,
  });
  const halls = [
    { id: 'sofia', name: 'Арена', town: '217' },
    { id: 'old', name: 'Стара' },
    { id: 'byala', name: 'Зала', town: '38' },
  ];
  const events = ['sofia', 'old', 'byala', 'missing'].map((hall) => ({
    id: hall, hall, dateTime: new Date(2027, 0, 1), opponent: 'team',
  }));
  const mocks = {
    '@/api': { deleteDocument: async () => {} },
    '@/components': pageUi,
    '@/constants': { QUERY_KEYS: { TRAINING: 'training' } },
    '@/contexts': { useData: () => ({ data: { halls, teams: [] } }) },
    '@/hooks': { useLiveData: () => ({ data: [...events], loading: false }) },
    '@/lib': {
      cn: () => '',
      getDataById: (items, id) => items.find((item) => item.id === id),
      getDateByTimestamp: (date) => date,
      getHallLabel,
      getNameById: () => 'Отбор',
      getNextEvent: () => undefined,
    },
    '@tanstack/react-query': { useMutation: () => ({}) },
    'react-router-dom': { Link: component },
  };
  const { TrainingPage } = load('src/components/pages/TrainingPage.tsx', mocks);
  const { MatchesPage } = load('src/components/pages/MatchesPage.tsx', mocks);
  for (const tree of [
    TrainingPage({}),
    MatchesPage({ queryKey: 'ivl' }),
    MatchesPage({ queryKey: 'volleymania' }),
  ]) {
    const values = descendants(tree).filter((node) => node.type === TableCell).map((node) => node.props.children);
    for (const label of ['Арена, София', 'Стара', 'Зала, Бяла (обл. Варна)', '???']) {
      assert.ok(values.includes(label), `Missing hall label: ${label}`);
    }
  }
});

test('training and match hall selectors show towns without changing hall IDs', () => {
  const FormField = () => null;
  const SelectItem = () => null;
  const formUi = new Proxy({}, {
    get: (_target, name) => ({ __esModule: true, FormField, SelectItem })[name] ?? component,
  });
  const halls = [
    { id: 'sofia', name: 'Арена', town: '217' },
    { id: 'old', name: 'Стара' },
    { id: 'byala', name: 'Зала', town: '38' },
  ];
  const mocks = {
    react: { ...React, useState: (initial) => [initial, () => {}] },
    '@/api': {},
    '@/components': formUi,
    '@/components/ui/SearchableSelect': { SearchableSelect: component },
    '@/constants': { TEAM_NAME: 'Отбор', DEFAULT_HALL_ID: 'sofia' },
    '@/contexts': { useAuth: () => ({}), useData: () => ({ data: { halls, teams: [] } }) },
    '@/lib': { getDateByTimestamp: (date) => date, getFileNameFromUrl: () => '', getHallLabel },
    '@hookform/resolvers/zod': { zodResolver: () => () => {} },
    '@tanstack/react-query': { useMutation: () => ({}) },
    'react-hook-form': { useForm: () => ({ control: {}, handleSubmit: (callback) => callback }) },
    'firebase/storage': { getStorage: () => ({}) },
  };
  const { TrainingForm } = load('src/components/forms/TrainingForm.tsx', mocks);
  const { MatchForm } = load('src/components/forms/MatchForm.tsx', mocks, { File: class File {} });
  for (const form of [TrainingForm({ queryKey: 'training' }), MatchForm({ queryKey: 'ivl' })]) {
    const field = descendants(form).find((node) => node.type === FormField && node.props.name === 'hall');
    const selector = field.props.render({ field: { value: 'sofia', onChange: () => {} } });
    const options = descendants(selector).filter((node) => node.type === SelectItem);
    assert.deepEqual(options.map((option) => [option.props.value, option.props.children]), [
      ['sofia', 'Арена, София'],
      ['old', 'Стара'],
      ['byala', 'Зала, Бяла (обл. Варна)'],
    ]);
  }
});

test('opponent selection searches teams and preserves the selected ID', () => {
  const FormField = () => null;
  const SearchableSelect = () => null;
  const formUi = new Proxy({}, {
    get: (_target, name) => ({ __esModule: true, FormField })[name] ?? component,
  });
  const teams = [
    { id: 'team-1', name: 'Волей' },
    { id: 'team-2', name: 'Волей' },
    { id: 'team-3', name: 'Торнадо' },
  ];
  const { MatchForm } = load('src/components/forms/MatchForm.tsx', {
    react: { ...React, useState: (initial) => [initial, () => {}] },
    '@/api': {},
    '@/components': formUi,
    '@/components/ui/SearchableSelect': { SearchableSelect },
    '@/constants': { TEAM_NAME: 'Отбор' },
    '@/contexts': { useAuth: () => ({}), useData: () => ({ data: { halls: [], teams } }) },
    '@/lib': { getDateByTimestamp: (date) => date, getFileNameFromUrl: () => '' },
    '@hookform/resolvers/zod': { zodResolver: () => () => {} },
    '@tanstack/react-query': { useMutation: () => ({}) },
    'react-hook-form': { useForm: () => ({ control: {}, handleSubmit: (callback) => callback }) },
    'firebase/storage': { getStorage: () => ({}) },
  }, { File: class File {} });
  const form = MatchForm({ queryKey: 'ivl' });
  const field = descendants(form).find((node) => node.type === FormField && node.props.name === 'opponent');
  let selected;
  const rendered = field.props.render({ field: { value: 'team-2', onChange: (value) => { selected = value; } } });
  const select = descendants(rendered).find((node) => node.type === SearchableSelect);
  assert.equal(select.props.value, 'team-2');
  assert.equal(select.props.formControl, true);
  assert.equal(select.props.searchPlaceholder, 'Търси противник');
  assert.notEqual(select.props.options[0].searchValue, select.props.options[1].searchValue);
  select.props.onValueChange('team-3');
  assert.equal(selected, 'team-3');
});

test('time selection searches quarter-hour options and preserves the chosen date', () => {
  const FormField = () => null;
  const SearchableSelect = () => null;
  const components = new Proxy({}, {
    get: (_target, name) => ({ __esModule: true, FormField })[name] ?? component,
  });
  const { DateTimePicker } = load('src/components/ui/DateTimePicker.tsx', {
    react: { ...React, useState: () => [false, () => {}] },
    '@/components': components,
    './SearchableSelect': { SearchableSelect },
    '@/lib': { cn: () => '' },
  });
  const formField = descendants(DateTimePicker({ name: 'dateTime', formControl: {} }))
    .find((node) => node.type === FormField);
  const render = (value, onChange = () => {}) =>
    descendants(formField.props.render({ field: { value, onChange } }))
      .find((node) => node.type === SearchableSelect);

  const empty = render(undefined);
  assert.equal(empty.props.disabled, true);
  assert.equal(empty.props.value, '00:00');
  assert.equal(empty.props.options.length, 96);
  assert.equal(empty.props.options[0].value, '00:00');
  assert.equal(empty.props.options[95].value, '23:45');
  assert.equal(empty.props.searchPlaceholder, 'Търси час');

  const original = new Date(2027, 4, 17, 8, 15, 20, 300);
  let selected;
  const select = render(original, (value) => { selected = value; });
  assert.equal(select.props.disabled, false);
  assert.equal(select.props.value, '08:15');
  select.props.onValueChange('19:45');
  assert.equal(selected.getFullYear(), 2027);
  assert.equal(selected.getMonth(), 4);
  assert.equal(selected.getDate(), 17);
  assert.equal(selected.getHours(), 19);
  assert.equal(selected.getMinutes(), 45);
  assert.equal(selected.getSeconds(), 20);
  assert.equal(selected.getMilliseconds(), 300);
  assert.equal(original.getHours(), 8);
  assert.equal(render(new Date(2027, 4, 17, 10, 7)).props.selectedLabel, '10:07');
});

test('all schedule views pass the hall ID to event cards', () => {
  const Match = () => null;
  const Training = () => null;
  const listUi = new Proxy({}, {
    get: (_target, name) => ({
      __esModule: true,
      EventMatchItem: Match,
      EventTrainingItem: Training,
    })[name] ?? component,
  });
  const event = { id: 'event', hall: 'hall-id', opponent: 'team', dateTime: new Date() };
  const data = { ivl: [event], volleymania: [], training: [event], halls: [], teams: [] };
  const mocks = {
    react: { ...React, useMemo: (factory) => factory(), useState: () => [false, () => {}] },
    '@/components': listUi,
    '@/constants': { QUERY_KEYS: { IVL: 'ivl', VOLLEYMANIA: 'volleymania', TRAINING: 'training' } },
    '@/contexts': { useData: () => ({ data }), useAuth: () => ({ user: { id: 'user' } }) },
    '@/lib': { getDateByTimestamp: (date) => date, getNameById: () => 'Name' },
    '@/config': { db: {} },
    '@/hooks/useTodayStart': { useTodayStart: () => new Date() },
    '@tanstack/react-query': { useQuery: () => ({ data: [event] }) },
  };
  const { FutureEventsList } = load('src/components/ui/FutureEventsList.tsx', mocks);
  const { EventsMatchesList } = load('src/components/ui/EventsMatchesList.tsx', mocks);
  const { EventsTrainingsList } = load('src/components/ui/EventsTrainingsList.tsx', mocks);
  const { ArchivedEvents } = load('src/components/ui/ArchivedEvents.tsx', mocks);
  for (const tree of [
    FutureEventsList(),
    EventsMatchesList({ queryKey: 'ivl' }),
    EventsTrainingsList(),
    ArchivedEvents({ queryKey: 'ivl', halls: [], teams: [] }),
  ]) {
    const cards = descendants(tree).filter((node) => node.type === Match || node.type === Training);
    assert.ok(cards.length > 0);
    for (const card of cards) assert.equal(card.props.hallId, 'hall-id');
  }
});
