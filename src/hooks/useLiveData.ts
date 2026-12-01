import { db } from '@/config';
import { doc, collection, onSnapshot, query, where, type WhereFilterOp, Query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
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

/* ---------------- HOOK ---------------- */

export const useLiveData = <T>(
  collectionName: string,
  eventId?: string,
  filters?: Filter[],
  enabled: boolean = true
): LiveDataResult<T> => {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(enabled);
  const [activeEnabled, setActiveEnabled] = useState(enabled);

  useEffect(() => {
    setActiveEnabled(enabled);

    if (!enabled || !collectionName) {
      setData(undefined);
      setLoading(false);
      return;
    }

    setLoading(true);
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
            setData(docSnap.exists() ? (docSnap.data() as T) : undefined);
            setLoading(docSnap.metadata.fromCache && !docSnap.exists());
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
            setData(docsData as T);
            setLoading(querySnapshot.metadata.fromCache && docsData.length === 0);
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
  }, [collectionName, eventId, JSON.stringify(filters), enabled]);

  return { data, loading: enabled && (loading || activeEnabled !== enabled) };
};
