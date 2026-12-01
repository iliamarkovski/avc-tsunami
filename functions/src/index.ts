import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();

const FUNCTION_REGION = 'us-central1';
const ALL_EVENTS_TOPIC = 'all-events';
const REGISTERED_USERS_TOPIC = 'registered-users';
const PUSH_SUBSCRIPTIONS = 'pushSubscriptions';
const db = getFirestore();

type PushSubscriptionRequest = {
  token?: unknown;
  enabled?: unknown;
};

const getTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

const isRegisteredUser = async (userId: string) => {
  const userSnapshot = await db.collection('users').doc(userId).get();
  const memberId = userSnapshot.get('memberId');

  if (typeof memberId !== 'string' || memberId.length === 0) {
    return false;
  }

  const memberSnapshot = await db.collection('members').doc(memberId).get();
  return memberSnapshot.exists;
};

const syncUserTopic = async (userId: string, isMember: boolean) => {
  const subscriptions = await db.collection(PUSH_SUBSCRIPTIONS).where('userId', '==', userId).get();
  const tokens = subscriptions.docs
    .map((subscription) => ({ ref: subscription.ref, token: subscription.get('token') }))
    .filter((subscription): subscription is { ref: FirebaseFirestore.DocumentReference; token: string } =>
      typeof subscription.token === 'string'
    );

  for (let start = 0; start < tokens.length; start += 1000) {
    const batch = tokens.slice(start, start + 1000);
    const result = isMember
      ? await getMessaging().subscribeToTopic(
          batch.map(({ token }) => token),
          REGISTERED_USERS_TOPIC
        )
      : await getMessaging().unsubscribeFromTopic(
          batch.map(({ token }) => token),
          REGISTERED_USERS_TOPIC
        );

    if (result.failureCount > 0) {
      const invalidTokenCodes = new Set(['messaging/invalid-registration-token', 'messaging/registration-token-not-registered']);
      const invalidTokens = result.errors
        .filter((item) => invalidTokenCodes.has(item.error.code))
        .map((item) => batch[item.index]);

      await Promise.all(invalidTokens.map(({ ref }) => ref.delete()));

      const retryableErrors = result.errors.filter((item) => !invalidTokenCodes.has(item.error.code));
      logger.error('Failed to sync registered-user push subscriptions.', {
        userId,
        failedCount: result.failureCount,
        retryableErrors: retryableErrors.map(({ error }) => error.code),
      });

      if (retryableErrors.length > 0) {
        throw new Error('Failed to sync registered-user push subscriptions.');
      }
    }
  }
};

export const setPushSubscription = onCall<PushSubscriptionRequest>(
  { region: FUNCTION_REGION },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Трябва да сте влезли в профила си.');
    }

    const { token, enabled } = request.data;
    if (typeof token !== 'string' || token.length < 20 || token.length > 4096) {
      throw new HttpsError('invalid-argument', 'Невалиден push token.');
    }
    if (typeof enabled !== 'boolean') {
      throw new HttpsError('invalid-argument', 'Липсва състоянието на push абонамента.');
    }

    const subscriptionRef = db.collection(PUSH_SUBSCRIPTIONS).doc(getTokenHash(token));

    try {
      if (!enabled) {
        const existingSubscription = await subscriptionRef.get();
        if (existingSubscription.exists && existingSubscription.get('userId') !== request.auth.uid) {
          throw new HttpsError('permission-denied', 'Този push token е свързан с друг профил.');
        }

        await getMessaging().unsubscribeFromTopic(token, ALL_EVENTS_TOPIC);
        await getMessaging().unsubscribeFromTopic(token, REGISTERED_USERS_TOPIC);
        await subscriptionRef.delete();
        return { enabled: false };
      }

      const isMember = await isRegisteredUser(request.auth.uid);
      await getMessaging().subscribeToTopic(token, ALL_EVENTS_TOPIC);
      if (isMember) {
        await getMessaging().subscribeToTopic(token, REGISTERED_USERS_TOPIC);
      } else {
        await getMessaging().unsubscribeFromTopic(token, REGISTERED_USERS_TOPIC);
      }

      await subscriptionRef.set({
        userId: request.auth.uid,
        token,
        updatedAt: Timestamp.now(),
      });

      return { enabled: true };
    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }

      logger.error('Failed to update a push subscription.', {
        uid: request.auth.uid,
        enabled,
        error,
      });
      throw new HttpsError('internal', 'Неуспешна промяна на абонамента за известия.');
    }
  }
);

export const getPushSubscriptionStatus = onCall<{ token?: unknown }>(
  { region: FUNCTION_REGION },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Трябва да сте влезли в профила си.');
    }

    const { token } = request.data;
    if (typeof token !== 'string' || token.length < 20 || token.length > 4096) {
      throw new HttpsError('invalid-argument', 'Невалиден push token.');
    }

    const subscription = await db.collection(PUSH_SUBSCRIPTIONS).doc(getTokenHash(token)).get();
    return { enabled: subscription.exists && subscription.get('userId') === request.auth.uid };
  }
);

const formatEventDate = (dateTime: unknown) => {
  if (!(dateTime instanceof Timestamp)) {
    return '';
  }

  return dateTime.toDate().toLocaleString('bg-BG', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const notifyNewEvent = async (
  eventType: 'training' | 'ivl' | 'volleymania',
  eventId: string,
  dateTime: unknown
) => {
  const notificationTitle = {
    training: 'Нова тренировка',
    ivl: 'Нова среща от IVL',
    volleymania: 'Нова среща от Volley Mania',
  }[eventType];
  const formattedDate = formatEventDate(dateTime);
  const notificationBody = formattedDate
    ? `Добавено е събитие на ${formattedDate}.`
    : 'Добавено е ново събитие.';
  const topic = eventType === 'volleymania' ? REGISTERED_USERS_TOPIC : ALL_EVENTS_TOPIC;

  try {
    await getMessaging().send({
      topic,
      data: {
        title: notificationTitle,
        body: notificationBody,
        url: '/?source=push',
      },
    });
    logger.info('Sent new-event push notification.', { eventType, eventId, topic });
  } catch (error) {
    logger.error('Failed to send new-event push notification.', { eventType, eventId, topic, error });
    throw error;
  }
};

export const notifyNewTraining = onDocumentCreated(
  { document: 'training/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    const data = event.data?.data();
    await notifyNewEvent('training', event.params.eventId, data?.dateTime);
  }
);

export const notifyNewIvlMatch = onDocumentCreated(
  { document: 'ivl/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    const data = event.data?.data();
    await notifyNewEvent('ivl', event.params.eventId, data?.dateTime);
  }
);

export const notifyNewVolleyManiaMatch = onDocumentCreated(
  { document: 'volleymania/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    const data = event.data?.data();
    await notifyNewEvent('volleymania', event.params.eventId, data?.dateTime);
  }
);

export const syncPushSubscriptionOnUserChange = onDocumentWritten(
  { document: 'users/{userId}', region: FUNCTION_REGION },
  async (event) => {
    const before = event.data?.before;
    const after = event.data?.after;

    if (!after?.exists) {
      await syncUserTopic(event.params.userId, false);
      const subscriptions = await db.collection(PUSH_SUBSCRIPTIONS).where('userId', '==', event.params.userId).get();
      await Promise.all(
        subscriptions.docs.map(async (subscription) => {
          const token = subscription.get('token');
          if (typeof token === 'string') {
            await getMessaging().unsubscribeFromTopic(token, ALL_EVENTS_TOPIC);
          }
          await subscription.ref.delete();
        })
      );
      return;
    }

    const previousMemberId = before?.exists ? before.get('memberId') : undefined;
    const memberId = after.get('memberId');
    if (previousMemberId === memberId) {
      return;
    }

    await syncUserTopic(event.params.userId, await isRegisteredUser(event.params.userId));
  }
);

export const syncPushSubscriptionsOnMemberChange = onDocumentWritten(
  { document: 'members/{memberId}', region: FUNCTION_REGION },
  async (event) => {
    if (event.data?.before.exists === event.data?.after.exists) {
      return;
    }

    const users = await db.collection('users').where('memberId', '==', event.params.memberId).get();
    await Promise.all(users.docs.map((user) => syncUserTopic(user.id, event.data?.after.exists ?? false)));
  }
);
