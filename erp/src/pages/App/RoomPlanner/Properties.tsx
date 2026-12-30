import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, FlipHorizontal2, Lock, Magnet, PaintRoller, RotateCw, Trash2, Unlock, X } from 'lucide-react';
import { z } from 'zod';
import {
  buildFlorencaModelId, FLORENCA_FINISH_LIST, parseFlorencaModelId,
} from './florencaCatalog';
import { getFloorMaterial, getWallMaterial, materialSwatchStyle } from './materials';
import {
  DEFAULT_ITEM_SNAP, DOOR_HEIGHT, furniture, HEIGHT, meters, names, round, WALL, WINDOW_HEIGHT,
  WINDOW_SILL, type ItemSnap, type Shape, type SurfaceSelection,
} from './plan';

const snapOptions: readonly [ItemSnap, string, string][] = [
  ['off', 'Desligado', 'Movimento livre sem atração'],
  ['walls', 'Paredes', 'Encosta apenas nas paredes (médio)'],
  ['all', 'Máximo', 'Encosta em paredes e outros objetos'],
];

const noteColors = ['#1e2f46', '#2563eb', '#059669', '#d97706', '#dc2626'] as const;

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

const positiveMeasure = (min = 0.1, max = 100, msgMin = `Use no mínimo ${meters(min)} m.`) =>
  z.string().trim().regex(/^\d+([.,]\d{1,3})?$/, 'Informe uma medida em metros.')
    .transform(value => Number(value.replace(',', '.')))
    .pipe(z.number().min(min, msgMin).max(max, `Use no máximo ${meters(max)} m.`));

const optionalMeasure = (min: number, max: number) =>
  z.union([
    z.literal(''),
    positiveMeasure(min, max),
  ]).optional().transform(v => (typeof v === 'number' ? v : undefined));

const dimensionsSchema = z.object({
  name: names.optional(),
  text: z.string().trim().min(1, 'Informe o texto da anotação.').max(120, 'Use até 120 caracteres.').optional(),
  guideLabel: z.string().trim().max(48, 'Use até 48 caracteres.').optional(),
  w: positiveMeasure(0.1, 100).optional(),
  d: positiveMeasure(0.1, 100).optional(),
  h: optionalMeasure(0.01, 8),
  thickness: optionalMeasure(0.05, 1),
  ceilingHeight: optionalMeasure(1.5, 8),
  sill: optionalMeasure(0, 4),
  rotation: z.number().min(0, 'Use de 0 a 360 graus.').max(360, 'Use de 0 a 360 graus.').optional(),
});

const numberText = (n: number) => String(round(n)).replace('.', ',');

export default function Properties({
  shape, lockedByLayer = false, allowWallEdit = true, close, apply, remove, pickSurface,
}: {
  shape: Shape;
  lockedByLayer?: boolean;
  allowWallEdit?: boolean;
  close: () => void;
  apply: (shape: Shape) => boolean;
  remove: () => void;
  pickSurface: (surface: SurfaceSelection) => void;
}) {
  const s = shape;
  const isLocked = Boolean(s.locked || lockedByLayer);
  const length = s.type === 'wall' || s.type === 'guide'
    ? Math.hypot(s.x2 - s.x, s.y2 - s.y)
    : ('w' in s ? s.w : undefined);

  const defaultH = s.type === 'wall'
    ? numberText(s.height ?? HEIGHT)
    : s.type === 'opening'
      ? numberText(s.h ?? (s.kind === 'door' ? DOOR_HEIGHT : WINDOW_HEIGHT))
      : s.type === 'item' && s.h
        ? numberText(s.h)
        : '';

  const { register, handleSubmit, setValue, getValues, formState: { errors } } = useForm({
    resolver: zodResolver(dimensionsSchema),
    defaultValues: {
      name: s.type === 'room' ? s.name : undefined,
      text: s.type === 'note' ? s.text : undefined,
      guideLabel: s.type === 'guide' ? (s.label ?? '') : undefined,
      w: length !== undefined ? numberText(length) : undefined,
      d: 'd' in s ? numberText(s.d) : undefined,
      h: defaultH,
      thickness: s.type === 'wall' ? numberText(s.thickness ?? WALL) : undefined,
      ceilingHeight: s.type === 'room' ? numberText(s.ceilingHeight ?? HEIGHT) : undefined,
      sill: s.type === 'opening' && s.kind === 'window' ? numberText(s.sill ?? WINDOW_SILL) : undefined,
      rotation: s.type === 'item' ? s.rotation : undefined,
    },
  });

  const label = s.type === 'room'
    ? 'Ambiente'
    : s.type === 'item'
      ? (s.label || furniture[s.kind][0])
      : s.type === 'opening'
        ? (s.kind === 'door' ? 'Porta' : 'Janela')
        : s.type === 'note'
          ? 'Anotação'
          : s.type === 'guide'
            ? 'Linha auxiliar'
            : 'Parede';

  function change(values: z.output<typeof dimensionsSchema>) {
    if (s.type === 'note') {
      return apply({ ...s, text: values.text! });
    }
    if (s.type === 'guide') {
      const ratio = values.w! / (length || 1);
      return apply({
        ...s,
        label: values.guideLabel?.trim() || undefined,
        x2: round(s.x + (s.x2 - s.x) * ratio),
        y2: round(s.y + (s.y2 - s.y) * ratio),
      });
    }
    if (s.type === 'wall') {
      const ratio = values.w! / (length || 1);
      return apply({
        ...s,
        x2: round(s.x + (s.x2 - s.x) * ratio),
        y2: round(s.y + (s.y2 - s.y) * ratio),
        thickness: values.thickness ?? WALL,
        height: values.h ?? HEIGHT,
      });
    }
    if (s.type === 'opening') {
      return apply({
        ...s,
        w: values.w!,
        h: values.h ?? (s.kind === 'door' ? DOOR_HEIGHT : WINDOW_HEIGHT),
        ...(s.kind === 'window' ? { sill: values.sill ?? WINDOW_SILL } : {}),
      });
    }
    if (s.type === 'room') {
      return apply({
        ...s,
        name: values.name!,
        w: values.w!,
        d: values.d!,
        ceilingHeight: values.ceilingHeight ?? HEIGHT,
      });
    }
    return apply({
      ...s,
      w: values.w!,
      d: values.d!,
      h: values.h,
      rotation: (values.rotation ?? 0) % 360,
    });
  }

  return <form className="rp-properties" aria-label="Propriedades" noValidate
    onSubmit={handleSubmit(values => { if (change(values)) close(); })}>
    <div className="rp-row">
      <h2>{label}</h2>
      {s.type === 'room' && <small>{meters(s.w * s.d)} m²</small>}
      <div className="rp-prop-head-actions">
        <button
          type="button"
          aria-pressed={Boolean(s.locked)}
          aria-label={s.locked ? 'Destravar elemento' : 'Travar elemento'}
          title={s.locked ? 'Destravar elemento' : 'Travar elemento contra movimentação'}
          onClick={() => apply({ ...s, locked: !s.locked })}
        >
          {s.locked ? <Lock /> : <Unlock />}
        </button>
        <button type="button" onClick={close} aria-label="Fechar propriedades"><X /></button>
      </div>
    </div>

    {isLocked && (
      <p className="rp-lock-banner" role="status">
        <Lock /> {lockedByLayer ? 'Camada bloqueada em Camadas.' : 'Elemento travado contra arraste e exclusão.'}
      </p>
    )}

    {s.type === 'room' && <label>Nome do ambiente<input {...register('name')} maxLength={48} /></label>}

    {s.type === 'note' && <>
      <label>Texto da anotação<input {...register('text')} maxLength={120} /></label>
      <div className="rp-color-row" role="group" aria-label="Cor da anotação">
        {noteColors.map(color => (
          <button key={color} type="button" className="rp-color-dot"
            style={{ background: color }} aria-label={`Cor ${color}`}
            aria-pressed={(s.color || '#1e2f46') === color}
            onClick={() => apply({ ...s, color })} />
        ))}
      </div>
    </>}

    {s.type === 'guide' && <>
      <label>Rótulo (opcional)<input placeholder="Ex. Vão livre" {...register('guideLabel')} maxLength={48} /></label>
      <label>Comprimento (m)<input inputMode="decimal" {...register('w')} /></label>
      <div className="rp-color-row" role="group" aria-label="Cor da linha auxiliar">
        {noteColors.map(color => (
          <button key={color} type="button" className="rp-color-dot"
            style={{ background: color }} aria-label={`Cor ${color}`}
            aria-pressed={(s.color || '#2563eb') === color}
            onClick={() => apply({ ...s, color })} />
        ))}
      </div>
    </>}

    {(s.type === 'room' || s.type === 'item' || s.type === 'wall' || s.type === 'opening') && (
      <div className="rp-row">
        <label>{s.type === 'wall' ? 'Comprimento' : 'Largura'} (m)<input inputMode="decimal" {...register('w')} /></label>
        {'d' in s && <label>Profundidade (m)<input inputMode="decimal" {...register('d')} /></label>}
        {s.type === 'wall' && <label>Espessura (m)<input inputMode="decimal" {...register('thickness')} /></label>}
        {s.type === 'opening' && <label>Altura (m)<input inputMode="decimal" {...register('h')} /></label>}
      </div>
    )}

    {s.type === 'room' && (
      <label>Pé-direito (m)<input inputMode="decimal" {...register('ceilingHeight')} /></label>
    )}

    {s.type === 'wall' && (
      <label>Altura da parede (m)<input inputMode="decimal" {...register('h')} /></label>
    )}

    {s.type === 'opening' && s.kind === 'window' && (
      <label>Distância do piso (m)<input inputMode="decimal" {...register('sill')} /></label>
    )}

    {s.type === 'item' && <>
      <div className="rp-row">
        <label>Altura (m)<input placeholder="Padrão" inputMode="decimal" {...register('h')} /></label>
        <label>Rotação (°)<input type="number" min="0" max="360" {...register('rotation', { valueAsNumber: true })} /></label>
        <button type="button" className="rp-secondary" onClick={() => {
          setValue('rotation', ((getValues('rotation') || 0) + 90) % 360);
          void handleSubmit(change)();
        }}><RotateCw /> Girar</button>
      </div>
      {(() => {
        const florenca = parseFlorencaModelId(s.modelId);
        if (!florenca) return null;
        return <div className="rp-snap-control">
          <span className="rp-snap-title">Acabamento Florença</span>
          <div className="rp-scope" role="group" aria-label="Acabamento do módulo Florença">
            {FLORENCA_FINISH_LIST.map(opt => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={florenca.finish === opt.id}
                onClick={() => {
                  const nextLabel = s.label
                    ? s.label.replace(/\((Canary|Angelin)\)$/, `(${opt.shortName})`)
                    : undefined;
                  apply({
                    ...s,
                    modelId: buildFlorencaModelId(florenca.moduleId, opt.id),
                    ...(nextLabel ? { label: nextLabel } : {}),
                  });
                }}
              >
                <span
                  className="rp-florenca-dot"
                  style={{ background: `linear-gradient(135deg, ${opt.woodHex} 50%, ${opt.doorHex} 50%)` }}
                />
                {opt.shortName}
              </button>
            ))}
          </div>
          <small>{florenca.palette.finishNote}</small>
        </div>;
      })()}
      {(() => {
        const currentSnap = s.snap ?? DEFAULT_ITEM_SNAP;
        const desc = snapOptions.find(([key]) => key === currentSnap)?.[2];
        return <div className="rp-snap-control">
          <span className="rp-snap-title"><Magnet /> Encaixe magnético</span>
          <div className="rp-scope" role="group" aria-label="Nível de encaixe magnético">
            {snapOptions.map(([key, title]) => (
              <button
                key={key}
                type="button"
                aria-pressed={currentSnap === key}
                onClick={() => apply({ ...s, snap: key })}
              >
                {title}
              </button>
            ))}
          </div>
          <small>{desc}</small>
        </div>;
      })()}
    </>}

    {s.type === 'room' && (() => {
      const floorMat = getFloorMaterial(s.floorMaterial, s.name);
      const wallMat = getWallMaterial(s.wallMaterials?.['0']);
      return <div className="rp-finish-actions">
        <button type="button" className="rp-finish-btn" onClick={() => pickSurface({ kind: 'floor', roomId: s.id })}>
          <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(floorMat)} />
          <span><small>Piso</small><strong>{floorMat.name}</strong></span>
          <PaintRoller />
        </button>
        {allowWallEdit && (
          <button type="button" className="rp-finish-btn" onClick={() => pickSurface({ kind: 'room-walls', roomId: s.id })}>
            <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(wallMat)} />
            <span><small>Paredes</small><strong>{wallMat.name}</strong></span>
            <PaintRoller />
          </button>
        )}
      </div>;
    })()}

    {allowWallEdit && s.type === 'wall' && (() => {
      const wallMat = getWallMaterial(s.wallMaterial);
      return <button type="button" className="rp-finish-btn" onClick={() => pickSurface({ kind: 'wall', shapeId: s.id, side: 0 })}>
        <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(wallMat)} />
        <span><small>Parede</small><strong>{wallMat.name}</strong></span>
        <PaintRoller />
      </button>;
    })()}

    {s.type === 'opening' && s.kind === 'door' &&
      <button type="button" onClick={() => apply({ ...s, flip: !s.flip })}><FlipHorizontal2 /> Inverter abertura</button>}

    {Object.values(errors).map(error => <p key={error.message} role="alert">{error.message}</p>)}

    <div className="rp-row">
      <button type="button" className="rp-remove" disabled={isLocked} onClick={remove}><Trash2 /> Excluir</button>
      <button type="submit" className="rp-primary"><Check /> Aplicar</button>
    </div>
  </form>;
}
