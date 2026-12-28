import { SearchableSelect } from './SearchableSelect';
import { TOWNS } from '@/constants';
import { getTownLabel } from '@/lib';

type Props = {
  fieldValue: string | undefined;
  onSelect: (value: string) => void;
  disabled?: boolean;
};

const TownSelect = ({ fieldValue, onSelect, disabled }: Props) => {
  return (
    <SearchableSelect
      value={fieldValue}
      onValueChange={onSelect}
      options={TOWNS.map((town) => ({ value: String(town.id), label: town.name }))}
      selectedLabel={fieldValue ? getTownLabel(fieldValue) : undefined}
      placeholder="Избери град"
      searchPlaceholder="Търси"
      emptyText="Градът не е намерен."
      disabled={disabled}
      formControl
    />
  );
};

export { TownSelect };
