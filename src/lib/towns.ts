export { getTownLabel, getTownOptionLabel } from '../../functions/src/townLabels';
import { getTownLabel } from '../../functions/src/townLabels';

export const getHallLabel = (hall?: { name: string; town?: string }) => {
  if (!hall?.name) return '???';
  return hall.town ? `${hall.name}, ${getTownLabel(hall.town)}` : hall.name;
};
