import { TOWNS } from '@/constants';

type Town = (typeof TOWNS)[number];

export const getTownOptionLabel = (town: Town) =>
  TOWNS.some((other) => other.id !== town.id && other.name === town.name)
    ? `${town.name} (обл. ${town.region})`
    : town.name;

export const getTownLabel = (id?: string) => {
  if (!id) return '-';
  const town = TOWNS.find((item) => String(item.id) === id);
  return town ? getTownOptionLabel(town) : id;
};
