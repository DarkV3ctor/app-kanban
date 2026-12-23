import { useEffect, useState } from 'react';
import { useApp } from '../app-context';
import { t } from '../i18n';
import { MAX_PROJECT } from '../lib/normalize';
import { Select } from './ui';

/** A board's label (its project): Home, Work, one used on your other boards or a new one ('' = none). */
export function ProjectSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { store, user } = useApp();
  const [used, setUsed] = useState<string[]>([]);
  useEffect(() => store.subscribeBoards(user, (boards) => setUsed(boards.map((b) => b.project).filter(Boolean).sort((a, b) => a.localeCompare(b)))), [store, user]);
  return (
    <Select
      options={[...new Set([t('Home'), t('Work'), ...used])].map((x) => ({ value: x, label: x }))}
      value={value}
      onChange={(v) => onChange(((v as string | null) ?? '').slice(0, MAX_PROJECT))}
      placeholder={t('None')}
      allowCreate
      clearable
    />
  );
}
