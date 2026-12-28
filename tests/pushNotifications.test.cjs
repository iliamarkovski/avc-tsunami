const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

test('push event details and hall changes include towns, while older halls remain unchanged', async () => {
  const sent = [];
  const documents = {
    halls: {
      sofia: { name: 'Арена', town: '217' },
      byala: { name: 'Зала', town: '38' },
      old: { name: 'Стара' },
    },
    teams: { opponent: { name: 'Съперник' } },
    users: { user: {} },
  };
  const snapshot = (data = {}) => ({ get: (field) => data[field] });
  const collection = (name) => ({
    doc: (id) => ({ get: async () => snapshot(documents[name]?.[id]) }),
    where: () => ({ get: async () => ({ docs: [] }) }),
    get: async () => ({
      docs: name === 'pushSubscriptions'
        ? [{ ...snapshot({ userId: 'user', token: 'token' }), ref: { delete: async () => {} } }]
        : [],
    }),
  });
  class Timestamp {
    static fromMillis(value) { return value; }
  }
  const passthrough = (_options, callback) => callback;
  const mocks = {
    'firebase-admin/auth': { getAuth: () => ({}) },
    'firebase-admin/app': { initializeApp() {} },
    'firebase-admin/firestore': { getFirestore: () => ({ collection }), Timestamp },
    'firebase-admin/messaging': {
      getMessaging: () => ({
        sendEachForMulticast: async (message) => {
          sent.push(message.data);
          return { responses: [{ success: true }] };
        },
      }),
    },
    'firebase-functions': { logger: { info() {}, error() {} } },
    'firebase-functions/v2/firestore': {
      onDocumentCreated: passthrough,
      onDocumentDeleted: passthrough,
      onDocumentUpdated: passthrough,
      onDocumentWritten: passthrough,
    },
    'firebase-functions/v2/https': { onCall: passthrough, HttpsError: class extends Error {} },
  };
  const load = (file, dependencies = {}) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const context = {
      exports: {},
      require: (name) => dependencies[name] ?? mocks[name] ?? require(name),
      console,
    };
    vm.runInNewContext(outputText, context);
    return context.exports;
  };
  const towns = load('functions/src/towns.ts');
  const labels = load('functions/src/townLabels.ts', { './towns': towns });
  const functions = load('functions/src/index.ts', { './townLabels': labels });
  const created = (data) => ({ params: { eventId: 'event' }, data: { data: () => data } });
  const changed = (before, after) => ({
    params: { eventId: 'event' },
    data: { before: { data: () => before }, after: { data: () => after } },
  });

  await functions.notifyNewTraining(created({ hall: 'sofia' }));
  await functions.notifyUpdatedIvlMatch(changed(
    { hall: 'sofia', opponent: 'opponent', host: true },
    { hall: 'byala', opponent: 'opponent', host: true }
  ));
  await functions.notifyDeletedTraining(created({ hall: 'old' }));
  assert.equal(sent[0].body, 'Дата не е зададена, AVC Tsunami, зала Арена, София');
  assert.equal(
    sent[1].body,
    'Дата не е зададена, AVC Tsunami срещу Съперник, зала Зала, Бяла (обл. Варна)\n' +
      '📝 зала Арена, София → Зала, Бяла (обл. Варна)'
  );
  assert.equal(sent[2].body, 'Дата не е зададена, AVC Tsunami, зала Стара');
});

const createWorker = (clients = []) => {
  const listeners = new Map();
  const calls = [];
  const badgeUpdates = [];
  let backgroundHandler;
  const notifications = [];
  const registration = {
    showNotification: (title, options) => {
      notifications.push({ title, options });
      return Promise.resolve();
    },
  };
  const self = {
    location: {
      href: 'https://app.test/firebase-messaging-sw.js?config=%7B%7D',
      origin: 'https://app.test',
    },
    navigator: {
      setAppBadge: async (count) => { badgeUpdates.push(count); },
      clearAppBadge: async () => { badgeUpdates.push(0); },
    },
    registration,
    skipWaiting: async () => { calls.push('skipWaiting'); },
    addEventListener: (type, handler) => {
      listeners.set(type, [...(listeners.get(type) || []), handler]);
    },
    clients: {
      matchAll: async () => clients,
      openWindow: async (url) => { calls.push(['openWindow', url]); },
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/firebase-messaging-sw.js'), 'utf8'), {
    URL,
    self,
    setTimeout: (callback) => setTimeout(callback, 0),
    clearTimeout,
    MessageChannel: class {
      constructor() {
        this.port1 = { onmessage: null, close() {} };
        this.port2 = {
          postMessage: (data) => this.port1.onmessage?.({ data }),
          close() {},
        };
      }
    },
    console: { error: (...args) => calls.push(['error', ...args]) },
    importScripts() {},
    firebase: {
      initializeApp() {},
      messaging: () => {
        self.addEventListener('notificationclick', (event) => {
          if (event.notification.data?.FCM_MSG) {
            calls.push('firebaseConsumedClick');
            event.stopImmediatePropagation();
          }
        });
        return { onBackgroundMessage: (handler) => { backgroundHandler = handler; } };
      },
    },
  });
  return {
    calls,
    badgeUpdates,
    notifications,
    registration,
    background: (payload) => backgroundHandler(payload),
    async dispatch(type, data = {}) {
      const work = [];
      let stopped = false;
      const event = {
        ...data,
        stopImmediatePropagation: () => { stopped = true; },
        waitUntil: (promise) => work.push(promise),
      };
      for (const handler of listeners.get(type) || []) {
        handler(event);
        if (stopped) break;
      }
      await Promise.all(work);
    },
    click(data) {
      return this.dispatch('notificationclick', {
        notification: { data, close: () => calls.push('close') },
      });
    },
  };
};

test('the worker stays alive until the background notification has been displayed', async () => {
  const worker = createWorker();
  let finish;
  const displayed = new Promise((resolve) => { finish = resolve; });
  worker.registration.showNotification = () => displayed;
  const result = worker.background({ data: { title: 'Training', url: '/?source=push#event-training-123' } });
  let isResolved = false;
  void result.then(() => { isResolved = true; });
  await Promise.resolve();
  assert.equal(isResolved, false);
  finish();
  await result;
  assert.equal(isResolved, true);
});

test('background pushes set and clear the installed app badge', async () => {
  const worker = createWorker();
  await worker.background({ data: { title: 'Training', badgeCount: '4' } });
  await worker.background({ data: { title: 'Training', badgeCount: '0' } });
  assert.deepEqual(worker.badgeUpdates, [4, 0]);
});

test('a cold notification click opens the event URL with its fragment', async () => {
  const worker = createWorker();
  await worker.click({ url: '/?source=push#event-training-123' });
  assert.deepEqual(worker.calls, ['close', ['openWindow', 'https://app.test/?source=push#event-training-123']]);
});

test('the custom click handler runs before Firebase and understands Firebase-wrapped notification data', async () => {
  const worker = createWorker();
  await worker.click({ FCM_MSG: { data: { url: '/?source=push#event-ivl-123' } } });
  assert.equal(worker.calls.includes('firebaseConsumedClick'), false);
  assert.deepEqual(worker.calls.at(-1), ['openWindow', 'https://app.test/?source=push#event-ivl-123']);
});

test('acknowledged clicks reuse the router without reloading, even for the same event URL', async () => {
  const calls = [];
  const url = 'https://app.test/?source=push#event-volleymania-123';
  const client = {
    url,
    async focus() { calls.push('focus'); return this; },
    async navigate(destination) { calls.push(['navigate', destination]); return this; },
    postMessage(data, ports) {
      calls.push(['message', data.type, data.url]);
      ports[0].postMessage('PUSH_NOTIFICATION_CLICK_HANDLED');
    },
  };
  const worker = createWorker([client]);
  await worker.click({ url });
  await worker.click({ url });
  assert.deepEqual(calls, [
    'focus', ['message', 'PUSH_NOTIFICATION_CLICK', url],
    'focus', ['message', 'PUSH_NOTIFICATION_CLICK', url],
  ]);
  assert.equal(worker.calls.some((call) => Array.isArray(call) && call[0] === 'openWindow'), false);
});

test('a page that does not acknowledge the click still receives the full-navigation fallback', async () => {
  const calls = [];
  const url = 'https://app.test/?source=push#event-ivl-123';
  const client = {
    url: 'https://app.test/',
    async focus() { calls.push('focus'); },
    postMessage() { calls.push('message'); },
    async navigate(destination) { calls.push(['navigate', destination]); return this; },
  };
  const worker = createWorker([client]);
  await worker.click({ url });
  assert.deepEqual(calls, ['focus', 'message', ['navigate', url], 'message']);
});

test('a failed navigation is logged and falls back to opening the event URL', async () => {
  const worker = createWorker([{
    url: 'https://app.test/',
    focus: async () => {},
    postMessage() {},
    navigate: async () => { throw new Error('Client closed'); },
  }]);
  await worker.click({ url: '/?source=push#event-ivl-123' });
  assert.equal(worker.calls.some((call) => Array.isArray(call) && call[0] === 'error'), true);
  assert.deepEqual(worker.calls.at(-1), ['openWindow', 'https://app.test/?source=push#event-ivl-123']);
});

test('worker updates activate without waiting for all app windows to close', async () => {
  const worker = createWorker();
  await worker.dispatch('install');
  assert.deepEqual(worker.calls, ['skipWaiting']);
});

test('foreground delivery displays a device notification carrying the event URL', async () => {
  let onMessage;
  const notifications = [];
  const badgeUpdates = [];
  const unsubscribe = () => {};
  const mocks = {
    '@/config': { firebaseConfig: {} },
    '@/config/environment': { environment: {} },
    '@/lib/updateAppBadge': { updateAppBadge: async (count) => { badgeUpdates.push(count); } },
    'firebase/app': { getApp: () => ({}) },
    'firebase/functions': { getFunctions: () => ({}), httpsCallable: () => () => {} },
    'firebase/messaging': {
      isSupported: async () => true,
      getMessaging: () => ({}),
      onMessage: (_messaging, handler) => { onMessage = handler; return unsubscribe; },
    },
  };
  const context = {
    exports: {},
    require: (name) => {
      if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
      return mocks[name];
    },
    console,
    Notification: { permission: 'granted' },
    navigator: {
      serviceWorker: {
        register: async () => ({
          showNotification: async (title, options) => {
            notifications.push({ title, url: options.data.url });
          },
        }),
      },
    },
  };
  const source = fs.readFileSync(path.join(root, 'src/lib/pushNotifications.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  vm.runInNewContext(outputText, context);
  assert.equal(await context.exports.listenForForegroundPushNotifications(), unsubscribe);
  onMessage({ data: { title: 'Updated training', url: '/?source=push#event-training-123', badgeCount: '3' } });
  assert.deepEqual(notifications, [{ title: 'Updated training', url: '/?source=push#event-training-123' }]);
  assert.deepEqual(badgeUpdates, [3]);
  context.Notification.permission = 'denied';
  onMessage({ data: { title: 'Blocked notification' } });
  assert.equal(notifications.length, 1);
});

test('the router acknowledges clicks, handles identical event URLs, and removes its listener on cleanup', async () => {
  const navigations = [];
  const cleanups = [];
  const serviceWorker = new EventTarget();
  const mocks = {
    react: { useEffect: (setup) => cleanups.push(setup()) },
    'react-router-dom': { useNavigate: () => (url) => navigations.push(url) },
    '@/contexts': { useAuth: () => ({ user: null }) },
    '@/lib/pushNotifications': {},
  };
  const context = {
    exports: {},
    require: (name) => {
      if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
      return mocks[name];
    },
    console,
    URL,
    navigator: { serviceWorker },
    window: { location: { origin: 'https://app.test' } },
  };
  const source = fs.readFileSync(path.join(root, 'src/hooks/usePushNotificationNavigation.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  vm.runInNewContext(outputText, context);
  context.exports.usePushNotificationNavigation();
  const click = (ports = []) => serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'PUSH_NOTIFICATION_CLICK', url: 'https://app.test/?source=push#event-training-123' },
    ports,
  }));
  const channel = new MessageChannel();
  const acknowledged = new Promise((resolve) => { channel.port1.onmessage = (event) => resolve(event.data); });
  click([channel.port2]);
  assert.equal(await acknowledged, 'PUSH_NOTIFICATION_CLICK_HANDLED');
  channel.port1.close();
  click();
  assert.deepEqual(navigations, [
    '/?source=push#event-training-123',
    '/?source=push#event-training-123',
  ]);
  cleanups.forEach((cleanup) => cleanup?.());
  click();
  assert.equal(navigations.length, 2);
});
