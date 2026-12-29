import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, FlipHorizontal2, RotateCw, Trash2, X } from 'lucide-react';
import { z } from 'zod';
import { furniture, meters, names, round, type Shape } from './plan';

const titleSchema = z.object({ name: names });
export function ProjectName({ name, onClose, onSave }: {
  name?: string; onClose: () => void; onSave: (name: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(titleSchema), defaultValues: { name: name ?? '' },
  });
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector('input')?.select();
    return () => dialog.close();
  }, []);
  return <dialog className="rp-dialog" ref={ref} onCancel={onClose} aria-labelledby="rp-title">
    <form onSubmit={handleSubmit(values => onSave(values.name))}>
      <div className="rp-row">
        <h2 id="rp-title">{name ? 'Renomear planta' : 'Nova planta'}</h2>
        <button type="button" aria-label="Fechar" onClick={onClose}><X /></button>
      </div>
      <label>Nome do projeto<input placeholder="Ex. Apartamento 102" maxLength={48} {...register('name')} /></label>
      {errors.name && <p role="alert">{errors.name.message}</p>}
      <div className="rp-row">
        <button type="button" onClick={onClose}>Cancelar</button>
        <button className="rp-primary" type="submit">{name ? 'Renomear' : 'Criar planta'}</button>
      </div>
    </form>
  </dialog>;
}

const measurement = z.string().trim().regex(/^\d+([.,]\d{1,3})?$/, 'Informe uma medida em metros.')
  .transform(value => Number(value.replace(',', '.')))
  .pipe(z.number().min(0.1, 'Use no mínimo 0,10 m.').max(100, 'Use no máximo 100 m.'));
const dimensions = z.object({
  name: names.optional(), w: measurement, d: measurement.optional(),
  rotation: z.number().min(0, 'Use de 0 a 360 graus.').max(360, 'Use de 0 a 360 graus.').optional(),
});
const numberText = (n: number) => String(round(n)).replace('.', ',');

export default function Properties({ shape, close, apply, remove }: {
  shape: Shape; close: () => void; apply: (shape: Shape) => boolean; remove: () => void;
}) {
  const s = shape;
  const width = s.type === 'wall' ? Math.hypot(s.x2 - s.x, s.y2 - s.y) : s.w;
  const { register, handleSubmit, setValue, getValues, formState: { errors } } = useForm({
    resolver: zodResolver(dimensions),
    defaultValues: {
      name: s.type === 'room' ? s.name : undefined, w: numberText(width),
      d: 'd' in s ? numberText(s.d) : undefined, rotation: s.type === 'item' ? s.rotation : undefined,
    },
  });
  const label = s.type === 'room' ? 'Ambiente' : s.type === 'item' ? furniture[s.kind][0] :
    s.type === 'opening' ? (s.kind === 'door' ? 'Porta' : 'Janela') : 'Parede';

  function change({ w, d, name, rotation }: z.output<typeof dimensions>) {
    if (s.type === 'wall') {
      const ratio = w / width;
      return apply({ ...s, x2: round(s.x + (s.x2 - s.x) * ratio), y2: round(s.y + (s.y2 - s.y) * ratio) });
    }
    if (s.type === 'opening') return apply({ ...s, w });
    if (s.type === 'room') return apply({ ...s, name: name!, w, d: d! });
    return apply({ ...s, w, d: d!, rotation: rotation! % 360 });
  }

  return <form className="rp-properties" aria-label="Propriedades" noValidate
    onSubmit={handleSubmit(values => { if (change(values)) close(); })}>
    <div className="rp-row">
      <h2>{label}</h2>
      {s.type === 'room' && <small>{meters(s.w * s.d)} m²</small>}
      <button type="button" onClick={close} aria-label="Fechar propriedades"><X /></button>
    </div>
    {s.type === 'room' && <label>Nome do ambiente<input {...register('name')} maxLength={48} /></label>}
    <div className="rp-row">
      <label>{s.type === 'wall' ? 'Comprimento' : 'Largura'} (m)<input inputMode="decimal" {...register('w')} /></label>
      {'d' in s && <label>Profundidade (m)<input inputMode="decimal" {...register('d')} /></label>}
    </div>
    {s.type === 'item' && <div className="rp-row">
      <label>Rotação (°)<input type="number" min="0" max="360" {...register('rotation', { valueAsNumber: true })} /></label>
      <button type="button" className="rp-secondary" onClick={() => {
        setValue('rotation', ((getValues('rotation') || 0) + 90) % 360);
        void handleSubmit(change)();
      }}><RotateCw /> Girar</button>
    </div>}
    {s.type === 'opening' && s.kind === 'door' &&
      <button type="button" onClick={() => apply({ ...s, flip: !s.flip })}><FlipHorizontal2 /> Inverter abertura</button>}
    {Object.values(errors).map(error => <p key={error.message} role="alert">{error.message}</p>)}
    <div className="rp-row">
      <button type="button" className="rp-remove" onClick={remove}><Trash2 /> Excluir</button>
      <button type="submit" className="rp-primary"><Check /> Aplicar</button>
    </div>
  </form>;
}
