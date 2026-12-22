import {
  DocumentData,
  FirestoreError,
  onSnapshot,
  Query,
  QuerySnapshot,
  queryEqual,
  Unsubscribe,
} from 'firebase/firestore';

const IDLE_CACHE_TIME_MS = 60_000;

interface QuerySubscriber {
  next: (snapshot: QuerySnapshot<DocumentData>) => void;
  error?: (error: FirestoreError) => void;
}

interface CachedQuery {
  query: Query<DocumentData>;
  snapshot: QuerySnapshot<DocumentData> | null;
  subscribers: Set<QuerySubscriber>;
  unsubscribe: Unsubscribe | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

const cachedQueries: CachedQuery[] = [];

export function onSnapshotCached(
  queryRef: Query<DocumentData>,
  next: (snapshot: QuerySnapshot<DocumentData>) => void,
  error?: (error: FirestoreError) => void
): Unsubscribe {
  let cachedQuery = cachedQueries.find((entry) => queryEqual(entry.query, queryRef));
  if (!cachedQuery) {
    cachedQuery = {
      query: queryRef,
      snapshot: null,
      subscribers: new Set<QuerySubscriber>(),
      unsubscribe: null,
      idleTimer: null,
    };
    cachedQueries.push(cachedQuery);
  }

  if (cachedQuery.idleTimer) {
    clearTimeout(cachedQuery.idleTimer);
    cachedQuery.idleTimer = null;
  }

  const subscriber = { next, error };
  cachedQuery.subscribers.add(subscriber);
  if (cachedQuery.snapshot) next(cachedQuery.snapshot);

  if (!cachedQuery.unsubscribe) {
    cachedQuery.unsubscribe = onSnapshot(
      cachedQuery.query,
      (snapshot) => {
        cachedQuery!.snapshot = snapshot;
        cachedQuery!.subscribers.forEach((currentSubscriber) => currentSubscriber.next(snapshot));
      },
      (snapshotError) => {
        cachedQuery!.unsubscribe = null;
        cachedQuery!.snapshot = null;
        cachedQuery!.subscribers.forEach((currentSubscriber) => currentSubscriber.error?.(snapshotError));
      }
    );
  }

  return () => {
    cachedQuery!.subscribers.delete(subscriber);
    if (cachedQuery!.subscribers.size > 0 || cachedQuery!.idleTimer) return;

    cachedQuery!.idleTimer = setTimeout(() => {
      if (cachedQuery!.subscribers.size > 0) return;
      cachedQuery!.unsubscribe?.();
      cachedQuery!.unsubscribe = null;
      cachedQuery!.idleTimer = null;
      const cacheIndex = cachedQueries.indexOf(cachedQuery!);
      if (cacheIndex !== -1) cachedQueries.splice(cacheIndex, 1);
    }, IDLE_CACHE_TIME_MS);
  };
}
