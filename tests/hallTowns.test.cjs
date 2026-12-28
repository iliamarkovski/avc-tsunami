const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const React = require('react');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const load = (file, mocks = {}) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  });
  const context = {
    exports: {},
    require: (name) => Object.hasOwn(mocks, name) ? mocks[name] : require(name),
  };
  vm.runInNewContext(outputText, context);
  return context.exports;
};

const { TOWNS } = load('functions/src/towns.ts');
const townHelpers = load('functions/src/townLabels.ts', { './towns': { TOWNS } });
const keys = { HALLS: 'halls', TEAMS: 'teams' };
const component = () => null;
const ui = new Proxy({}, { get: (_target, name) => name === '__esModule' ? true : component });

const descendants = (element) => {
  if (!React.isValidElement(element)) return [];
  return [element, ...React.Children.toArray(element.props.children).flatMap(descendants)];
};

test('Sofia is first and the other towns are in Bulgarian alphabetical order', () => {
  assert.equal(TOWNS[0].name, 'София');
  for (let i = 2; i < TOWNS.length; i++) {
    assert.ok(TOWNS[i - 1].name.localeCompare(TOWNS[i].name, 'bg') <= 0);
  }
});

test('town selection distinguishes identically named towns and stores their IDs', () => {
  const command = Object.assign(() => null, {
    Input: () => null,
    List: () => null,
    Empty: () => null,
    Item: () => null,
  });
  const { TownSelect } = load('src/components/ui/TownSelect.tsx', {
    react: { ...React, useState: () => [false, () => {}] },
    cmdk: { Command: command },
    '@/components': ui,
    '@/constants': { TOWNS },
    '@/lib': { cn: (...args) => args.filter(Boolean).join(' ') },
    '@/lib/towns': townHelpers,
  });
  let selected;
  const tree = TownSelect({ onValueChange: (value) => { selected = value; } });
  const byala = descendants(tree).filter((node) => node.type === command.Item && node.props.children[0].startsWith('Бяла ('));
  assert.equal(byala.length, 2);
  assert.notEqual(byala[0].props.value, byala[1].props.value);
  byala[0].props.onSelect();
  assert.equal(townHelpers.getTownLabel(selected), byala[0].props.children[0]);
  byala[1].props.onSelect();
  assert.equal(townHelpers.getTownLabel(selected), byala[1].props.children[0]);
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
