import { db } from '@/config';
import { doc, collection, onSnapshot, query, where, type WhereFilterOp, Query } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/* ---------------- TYPES ---------------- */

export type Filter = {
  field: string;
  operator: WhereFilterOp;
  value: unknown;
};

type LiveDataResult<T> = {
  data: T | undefined;
  loading: boolean;
};

type LiveDataOptions = {
  retainDataWhenDisabled?: boolean;
  cacheScope?: string;
};

/* ---------------- HOOK ---------------- */

export const useLiveData = <T>(
  collectionName: string,
  eventId?: string,
  filters?: Filter[],
  enabled: boolean = true,
  { retainDataWhenDisabled = false, cacheScope }: LiveDataOptions = {}
): LiveDataResult<T> => {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(enabled);
  const [activeEnabled, setActiveEnabled] = useState(enabled);
  const hasSnapshot = useRef(false);
  const activeCacheScope = useRef(cacheScope);
  const isCacheScopeChanged = activeCacheScope.current !== cacheScope;

  useEffect(() => {
    const cacheScopeChanged = activeCacheScope.current !== cacheScope;
    setActiveEnabled(enabled);
    if (cacheScopeChanged) {
      activeCacheScope.current = cacheScope;
      hasSnapshot.current = false;
      setData(undefined);
    }

    if (!enabled || !collectionName) {
      if (!retainDataWhenDisabled || cacheScopeChanged) {
        hasSnapshot.current = false;
        setData(undefined);
      }
      setLoading(false);
      return;
    }

    setLoading(!hasSnapshot.current || cacheScopeChanged);
    let unsubscribe: (() => void) | undefined;

    const handleError = (error: unknown, message: string) => {
      console.error(message, error);
      toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
      setLoading(false);
    };

    try {
      if (eventId) {
        const docRef = doc(db, collectionName, eventId);

        unsubscribe = onSnapshot(
          docRef,
          { includeMetadataChanges: true },
          (docSnap) => {
            const exists = docSnap.exists();
            hasSnapshot.current = true;
            setData(exists ? (docSnap.data() as T) : undefined);
            setLoading(docSnap.metadata.fromCache && !exists);
          },
          (error) => handleError(error, 'Error fetching single document')
        );
      } else {
        const collectionRef = collection(db, collectionName);
        let q: Query = query(collectionRef);

        if (filters?.length) {
          filters.forEach((filter) => {
            q = query(q, where(filter.field, filter.operator, filter.value));
          });
        }

        unsubscribe = onSnapshot(
          q,
          { includeMetadataChanges: true },
          (querySnapshot) => {
            const docsData = querySnapshot.docs.map((doc) => ({
              ...doc.data(),
              id: doc.id,
            }));
            const isEmptyCacheSnapshot = querySnapshot.metadata.fromCache && docsData.length === 0;
            const hadSnapshot = hasSnapshot.current;
            if (!isEmptyCacheSnapshot || !hadSnapshot) {
              setData(docsData as T);
            }
            hasSnapshot.current = true;
            setLoading(isEmptyCacheSnapshot && !hadSnapshot);
          },
          (error) => handleError(error, 'Error fetching collection')
        );
      }
    } catch (error) {
      handleError(error, 'Unexpected error in useLiveData');
    }

    return () => {
      unsubscribe?.();
    };
  }, [collectionName, eventId, JSON.stringify(filters), enabled, retainDataWhenDisabled, cacheScope]);

  return {
    data: isCacheScopeChanged ? undefined : data,
    loading:
      enabled &&
      (loading || isCacheScopeChanged || (activeEnabled !== enabled && !hasSnapshot.current)),
  };
};
