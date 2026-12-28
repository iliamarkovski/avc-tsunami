import { createHash } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import {
  onDocumentCreated,
  onDocumentDeleted,
  onDocumentUpdated,
  onDocumentWritten,
} from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { getTownLabel } from './townLabels';

initializeApp();

const FUNCTION_REGION = 'us-central1';
const ALL_EVENTS_TOPIC = 'all-events';
const REGISTERED_USERS_TOPIC = 'registered-users';
const PUSH_SUBSCRIPTIONS = 'pushSubscriptions';
const db = getFirestore();

type CheckEmailRequest = {
  email?: unknown;
};

type PushSubscriptionRequest = {
  token?: unknown;
  enabled?: unknown;
};

export const checkEmailRegistered = onCall<CheckEmailRequest>({ region: FUNCTION_REGION }, async (request) => {
  const { email } = request.data;
  if (typeof email !== 'string' || email.length > 254 || !email.includes('@') || email !== email.trim()) {
    throw new HttpsError('invalid-argument', 'Невалиден имейл адрес.');
  }

  try {
    await getAuth().getUserByEmail(email);
    return { exists: true };
  } catch (error) {
    const errorCode =
      typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'unknown';
    if (errorCode === 'auth/user-not-found') {
      return { exists: false };
    }

    logger.error('Failed to check whether an account exists.', { code: errorCode });
    throw new HttpsError('internal', 'Неуспешна проверка на профила.');
  }
});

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
    .filter(
      (subscription): subscription is { ref: FirebaseFirestore.DocumentReference; token: string } =>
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
      const invalidTokenCodes = new Set([
        'messaging/invalid-registration-token',
        'messaging/registration-token-not-registered',
      ]);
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

export const setPushSubscription = onCall<PushSubscriptionRequest>({ region: FUNCTION_REGION }, async (request) => {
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
});

export const getPushSubscriptionStatus = onCall<{ token?: unknown }>({ region: FUNCTION_REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Трябва да сте влезли в профила си.');
  }

  const { token } = request.data;
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) {
    throw new HttpsError('invalid-argument', 'Невалиден push token.');
  }

  const subscription = await db.collection(PUSH_SUBSCRIPTIONS).doc(getTokenHash(token)).get();
  return { enabled: subscription.exists && subscription.get('userId') === request.auth.uid };
});

const formatEventDate = (dateTime: unknown) => {
  if (!(dateTime instanceof Timestamp)) {
    return '';
  }

  const date = dateTime.toDate();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Sofia',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;

  return `${value('day')}.${value('month')}.${value('year')}г., ${value('hour')}:${value('minute')}ч.`;
};

const getDocumentName = async (collectionName: 'teams', documentId: unknown) => {
  if (typeof documentId !== 'string' || documentId.length === 0) {
    return '';
  }

  const document = await db.collection(collectionName).doc(documentId).get();
  const name = document.get('name');
  return typeof name === 'string' ? name : '';
};

const getHallLabel = async (documentId: unknown) => {
  if (typeof documentId !== 'string' || documentId.length === 0) {
    return '';
  }

  const document = await db.collection('halls').doc(documentId).get();
  const name = document.get('name');
  const town = document.get('town');
  if (typeof name !== 'string' || !name) return '';
  return typeof town === 'string' && town ? `${name}, ${getTownLabel(town)}` : name;
};

const getEventDetails = async (eventType: 'training' | 'ivl' | 'volleymania', data: FirebaseFirestore.DocumentData) => {
  const formattedDate = formatEventDate(data.dateTime);
  const hallName = await getHallLabel(data.hall);
  const eventDetails = formattedDate ? `На ${formattedDate}` : 'Дата не е зададена';

  if (eventType === 'training') {
    return `${eventDetails}, AVC Tsunami${hallName ? `, зала ${hallName}` : ''}`;
  }

  const opponentName = await getDocumentName('teams', data.opponent);
  const teams = data.host
    ? `AVC Tsunami срещу ${opponentName || 'съперник'}`
    : `${opponentName || 'съперник'} срещу AVC Tsunami`;
  return `${eventDetails}, ${teams}${hallName ? `, зала ${hallName}` : ''}`;
};

const getChangedFields = async (
  eventType: 'training' | 'ivl' | 'volleymania',
  before: FirebaseFirestore.DocumentData,
  after: FirebaseFirestore.DocumentData
) => {
  const changes: string[] = [];

  if (before.dateTime?.toMillis?.() !== after.dateTime?.toMillis?.()) {
    const beforeDate = formatEventDate(before.dateTime);
    const afterDate = formatEventDate(after.dateTime);
    changes.push(`${beforeDate || 'не е зададено'} → ${afterDate || 'не е зададено'}`);
  }
  if (before.hall !== after.hall) {
    const beforeHall = await getHallLabel(before.hall);
    const afterHall = await getHallLabel(after.hall);
    changes.push(`зала ${beforeHall || 'не е зададена'} → ${afterHall || 'не е зададена'}`);
  }

  if (eventType !== 'training') {
    if (before.opponent !== after.opponent) {
      const beforeOpponent = await getDocumentName('teams', before.opponent);
      const afterOpponent = await getDocumentName('teams', after.opponent);
      changes.push(`${beforeOpponent || 'съперник'} → ${afterOpponent || 'съперник'}`);
    }
  } else if ((before.message || '') !== (after.message || '')) {
    changes.push(before.message ? `${before.message} → ${after.message || 'отменено'}` : `добавено: ${after.message}`);
  }

  return changes;
};

const getTodayStartSofia = () => {
  const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Sofia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Sofia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const getPart = (parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const today = dateFormatter.formatToParts(new Date());
  const utcMidnight = Date.UTC(getPart(today, 'year'), getPart(today, 'month') - 1, getPart(today, 'day'));
  const sofiaAtUtcMidnight = dateTimeFormatter.formatToParts(new Date(utcMidnight));
  const localTimeAsUtc = Date.UTC(
    getPart(sofiaAtUtcMidnight, 'year'),
    getPart(sofiaAtUtcMidnight, 'month') - 1,
    getPart(sofiaAtUtcMidnight, 'day'),
    getPart(sofiaAtUtcMidnight, 'hour'),
    getPart(sofiaAtUtcMidnight, 'minute'),
    getPart(sofiaAtUtcMidnight, 'second')
  );
  const timezoneOffset = localTimeAsUtc - utcMidnight;

  return Timestamp.fromMillis(utcMidnight - timezoneOffset);
};

const getUpcomingEventSnapshots = async () => {
  const todayStart = getTodayStartSofia();
  const [training, ivl, volleymania] = await Promise.all(
    ['training', 'ivl', 'volleymania'].map((collectionName) =>
      db.collection(collectionName).where('dateTime', '>=', todayStart).get()
    )
  );

  return { training: training.docs, ivl: ivl.docs, volleymania: volleymania.docs };
};

const isPlayerRole = (role: unknown) =>
  role === 'setter' || role === 'receiver' || role === 'opposite' || role === 'blocker' || role === 'libero';

const getUserUnconfirmedEventCount = async (
  userId: string,
  events: Awaited<ReturnType<typeof getUpcomingEventSnapshots>>
) => {
  const user = await db.collection('users').doc(userId).get();
  const memberId = user.get('memberId');
  if (typeof memberId !== 'string' || memberId.length === 0) return 0;

  const member = await db.collection('members').doc(memberId).get();
  if (!member.exists) return 0;

  const role = member.get('role') || user.get('role');
  const isPlayingCoach = member.get('isPlayingCoach') ?? user.get('isPlayingCoach');
  const isCoach =
    role === 'coach' ||
    (typeof role === 'string' && role.startsWith('playingCoach:')) ||
    (isPlayingCoach === true && isPlayerRole(role));
  const canVoteVolleyMania = Boolean(member.get('active')) || isCoach;
  const countUnanswered = (eventDocs: FirebaseFirestore.QueryDocumentSnapshot[]) =>
    eventDocs.filter((event) => {
      const responses = event.get('responses');
      return !responses?.[userId]?.answer;
    }).length;

  return (
    countUnanswered(events.training) +
    countUnanswered(events.ivl) +
    (canVoteVolleyMania ? countUnanswered(events.volleymania) : 0)
  );
};

const notifyNewEvent = async (
  eventType: 'training' | 'ivl' | 'volleymania',
  eventId: string,
  data: FirebaseFirestore.DocumentData,
  changeType: 'created' | 'updated' | 'deleted' = 'created',
  changedFields: string[] = []
) => {
  const eventName = {
    training: 'тренировка',
    ivl: 'среща от IVL',
    volleymania: 'среща от Volley Mania',
  }[eventType];
  const notificationTitle =
    changeType === 'created'
      ? `✨ Нова ${eventName}`
      : changeType === 'updated'
        ? `📝 Променена ${eventName}`
        : `❌ Отменена ${eventName}`;
  const eventDetails = await getEventDetails(eventType, data);

  const notificationBody =
    changeType === 'created'
      ? eventDetails
      : changeType === 'updated'
        ? changedFields.length > 0
          ? `${eventDetails}\n${changedFields.map((change) => `📝 ${change}`).join('\n')}`
          : eventDetails
        : eventDetails;

  try {
    const subscriptions = await db.collection(PUSH_SUBSCRIPTIONS).get();
    const eligibleSubscriptions = subscriptions.docs.filter(
      (subscription) => subscription.get('userId') !== data.createdBy
    );
    let recipientSubscriptions = eligibleSubscriptions;

    if (eventType === 'volleymania') {
      const subscribedUserIds = new Set(
        eligibleSubscriptions
          .map((subscription) => subscription.get('userId'))
          .filter((userId): userId is string => typeof userId === 'string')
      );
      const registeredUserIds = new Set(
        (
          await Promise.all(
            [...subscribedUserIds].map(async (userId) => ((await isRegisteredUser(userId)) ? userId : null))
          )
        ).filter((userId): userId is string => userId !== null)
      );
      recipientSubscriptions = eligibleSubscriptions.filter((subscription) =>
        registeredUserIds.has(subscription.get('userId'))
      );
    }

    const tokens = recipientSubscriptions
      .map((subscription) => ({
        token: subscription.get('token'),
        subscription: subscription.ref,
        userId: subscription.get('userId'),
      }))
      .filter(
        (item): item is { token: string; subscription: FirebaseFirestore.DocumentReference; userId: string } =>
          typeof item.token === 'string' && typeof item.userId === 'string'
      );

    const upcomingEvents = tokens.length > 0 ? await getUpcomingEventSnapshots() : undefined;
    const badgeCountByUser = new Map<string, Promise<number>>();
    const tokensWithBadgeCount = await Promise.all(
      tokens.map(async (item) => {
        if (!upcomingEvents) return { ...item, badgeCount: 0 };

        let badgeCount = badgeCountByUser.get(item.userId);
        if (!badgeCount) {
          badgeCount = getUserUnconfirmedEventCount(item.userId, upcomingEvents);
          badgeCountByUser.set(item.userId, badgeCount);
        }

        return { ...item, badgeCount: await badgeCount };
      })
    );
    const tokensByBadgeCount = new Map<number, typeof tokensWithBadgeCount>();
    for (const item of tokensWithBadgeCount) {
      const group = tokensByBadgeCount.get(item.badgeCount) ?? [];
      group.push(item);
      tokensByBadgeCount.set(item.badgeCount, group);
    }

    let invalidTokensRemoved = 0;
    const invalidTokenCodes = new Set([
      'messaging/invalid-registration-token',
      'messaging/registration-token-not-registered',
    ]);
    for (const [badgeCount, groupedTokens] of tokensByBadgeCount) {
      for (let start = 0; start < groupedTokens.length; start += 500) {
        const batch = groupedTokens.slice(start, start + 500);
        const response = await getMessaging().sendEachForMulticast({
          tokens: batch.map(({ token }) => token),
          data: {
            title: notificationTitle,
            body: notificationBody,
            badgeCount: String(badgeCount),
            url:
              changeType === 'deleted'
                ? '/?source=push'
                : `/?source=push#event-${eventType}-${encodeURIComponent(eventId)}`,
          },
        });

        const invalidSubscriptions = response.responses.flatMap((item, index) =>
          item.error && invalidTokenCodes.has(item.error.code) ? [batch[index].subscription] : []
        );
        await Promise.all(invalidSubscriptions.map((subscription) => subscription.delete()));
        invalidTokensRemoved += invalidSubscriptions.length;

        const retryableErrors = response.responses.filter(
          (item) => item.error && !invalidTokenCodes.has(item.error.code)
        );
        if (retryableErrors.length > 0) {
          logger.error('Failed to send some new-event push notifications.', {
            eventType,
            eventId,
            failedCount: retryableErrors.length,
          });
          throw new Error('Failed to send some new-event push notifications.');
        }
      }
    }

    logger.info('Sent new-event push notification.', {
      eventType,
      eventId,
      recipientCount: tokens.length,
      invalidTokensRemoved,
    });
  } catch (error) {
    logger.error('Failed to send new-event push notification.', { eventType, eventId, error });
    throw error;
  }
};

export const notifyNewTraining = onDocumentCreated(
  { document: 'training/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    await notifyNewEvent('training', event.params.eventId, event.data?.data() ?? {}, 'created');
  }
);

export const notifyUpdatedTraining = onDocumentUpdated(
  { document: 'training/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    const before = event.data?.before.data() ?? {};
    const after = event.data?.after.data() ?? {};
    const changedFields = await getChangedFields('training', before, after);
    if (changedFields.length === 0) return;
    await notifyNewEvent('training', event.params.eventId, after, 'updated', changedFields);
  }
);

export const notifyDeletedTraining = onDocumentDeleted(
  { document: 'training/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    await notifyNewEvent('training', event.params.eventId, event.data?.data() ?? {}, 'deleted');
  }
);

export const notifyNewIvlMatch = onDocumentCreated(
  { document: 'ivl/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    await notifyNewEvent('ivl', event.params.eventId, event.data?.data() ?? {}, 'created');
  }
);

export const notifyUpdatedIvlMatch = onDocumentUpdated(
  { document: 'ivl/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    const before = event.data?.before.data() ?? {};
    const after = event.data?.after.data() ?? {};
    const changedFields = await getChangedFields('ivl', before, after);
    if (changedFields.length === 0) return;
    await notifyNewEvent('ivl', event.params.eventId, after, 'updated', changedFields);
  }
);

export const notifyDeletedIvlMatch = onDocumentDeleted(
  { document: 'ivl/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    await notifyNewEvent('ivl', event.params.eventId, event.data?.data() ?? {}, 'deleted');
  }
);

export const notifyNewVolleyManiaMatch = onDocumentCreated(
  { document: 'volleymania/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    await notifyNewEvent('volleymania', event.params.eventId, event.data?.data() ?? {}, 'created');
  }
);

export const notifyUpdatedVolleyManiaMatch = onDocumentUpdated(
  { document: 'volleymania/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    const before = event.data?.before.data() ?? {};
    const after = event.data?.after.data() ?? {};
    const changedFields = await getChangedFields('volleymania', before, after);
    if (changedFields.length === 0) return;
    await notifyNewEvent('volleymania', event.params.eventId, after, 'updated', changedFields);
  }
);

export const notifyDeletedVolleyManiaMatch = onDocumentDeleted(
  { document: 'volleymania/{eventId}', region: FUNCTION_REGION },
  async (event) => {
    await notifyNewEvent('volleymania', event.params.eventId, event.data?.data() ?? {}, 'deleted');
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
