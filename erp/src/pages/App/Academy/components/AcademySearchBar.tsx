import React, { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const academySearchSchema = z.object({
  query: z.string().max(120, 'Use até 120 caracteres na busca.'),
});

type AcademySearchValues = z.infer<typeof academySearchSchema>;

interface AcademySearchBarProps {
  value: string;
  onQueryChange: (query: string) => void;
}

export const AcademySearchBar: React.FC<AcademySearchBarProps> = ({ value, onQueryChange }) => {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<AcademySearchValues>({
    resolver: zodResolver(academySearchSchema),
    defaultValues: { query: value },
  });

  const watchedQuery = watch('query');
  const lastEmittedRef = useRef(value);

  useEffect(() => {
    lastEmittedRef.current = value;
    setValue('query', value);
  }, [value, setValue]);

  useEffect(() => {
    const next = watchedQuery ?? '';
    if (next.length <= 120 && next !== lastEmittedRef.current) {
      lastEmittedRef.current = next;
      onQueryChange(next);
    }
  }, [watchedQuery, onQueryChange]);

  const onSubmit = handleSubmit((data) => {
    const trimmed = data.query.trim();
    lastEmittedRef.current = trimmed;
    onQueryChange(trimmed);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="w-full">
      <label htmlFor="academy-search-input" className="sr-only">
        Buscar dúvidas, temas, módulos ou tópicos na Academia Morante
      </label>
      <div className="relative">
        <i
          className="bi bi-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 dark:text-slate-400"
          aria-hidden="true"
        />
        <input
          id="academy-search-input"
          type="search"
          {...register('query')}
          maxLength={120}
          placeholder="Buscar dúvidas, temas ou tópicos"
          aria-invalid={Boolean(errors.query)}
          aria-describedby={errors.query ? 'academy-search-error' : undefined}
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-9 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-blue-900/40"
        />
        {watchedQuery && (
          <button
            type="button"
            onClick={() => {
              lastEmittedRef.current = '';
              setValue('query', '');
              onQueryChange('');
            }}
            aria-label="Limpar busca"
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <i className="bi bi-x-lg text-[10px]" aria-hidden="true" />
          </button>
        )}
      </div>
      {errors.query && (
        <p id="academy-search-error" role="alert" className="mt-1 text-xs font-semibold text-rose-600">
          {errors.query.message}
        </p>
      )}
    </form>
  );
};

export default AcademySearchBar;
