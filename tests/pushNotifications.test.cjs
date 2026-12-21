const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

const createWorker = (clients = []) => {
  const listeners = new Map();
  const calls = [];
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
  assert.equal(result, displayed);
  finish();
  await result;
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

test('existing windows are focused before navigating, and every click notifies the router even for the same URL', async () => {
  const calls = [];
  const url = 'https://app.test/?source=push#event-volleymania-123';
  const client = {
    url,
    async focus() { calls.push('focus'); return this; },
    async navigate(destination) { calls.push(['navigate', destination]); return this; },
    postMessage(data) { calls.push(['message', data.type, data.url]); },
  };
  const worker = createWorker([client]);
  await worker.click({ url });
  await worker.click({ url });
  assert.deepEqual(calls, [
    'focus', ['navigate', url], ['message', 'PUSH_NOTIFICATION_CLICK', url],
    'focus', ['navigate', url], ['message', 'PUSH_NOTIFICATION_CLICK', url],
  ]);
  assert.equal(worker.calls.some((call) => Array.isArray(call) && call[0] === 'openWindow'), false);
});

test('a failed navigation is logged and falls back to opening the event URL', async () => {
  const worker = createWorker([{
    url: 'https://app.test/',
    focus: async () => {},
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
  const unsubscribe = () => {};
  const mocks = {
    '@/config': { firebaseConfig: {} },
    '@/config/environment': { environment: {} },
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
  onMessage({ data: { title: 'Updated training', url: '/?source=push#event-training-123' } });
  assert.deepEqual(notifications, [{ title: 'Updated training', url: '/?source=push#event-training-123' }]);
  context.Notification.permission = 'denied';
  onMessage({ data: { title: 'Blocked notification' } });
  assert.equal(notifications.length, 1);
});

test('the router receives every click, including identical event URLs, and removes its listener on cleanup', () => {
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
  const click = () => serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'PUSH_NOTIFICATION_CLICK', url: 'https://app.test/?source=push#event-training-123' },
  }));
  click();
  click();
  assert.deepEqual(navigations, [
    '/?source=push#event-training-123',
    '/?source=push#event-training-123',
  ]);
  cleanups.forEach((cleanup) => cleanup?.());
  click();
  assert.equal(navigations.length, 2);
});
