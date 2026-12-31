import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Check, DoorClosed, DoorOpen, FlipHorizontal2, Lightbulb, LightbulbOff, Lock, Magnet, PaintRoller, RotateCw, Trash2, Unlock, X,
} from 'lucide-react';
import { z } from 'zod';
import {
  buildFlorencaModelId, FLORENCA_FINISH_LIST, getFlorencaFinishLabel, getFlorencaFinishNote,
  getFlorencaFinishSwatch, hasFlorencaLed, parseFlorencaModelId,
} from './florencaCatalog';
import { getFloorMaterial, getWallMaterial, materialSwatchStyle } from './materials';
import { openingDefaults, openingModel, openingModels, openingVariantSchema } from './openingCatalog';
import { OpeningThumbnail } from './OpeningGallery';
import { personSize } from './personModel';
import {
  defaultItemElevation, furniture, HEIGHT, isItemSnapEnabled, isStructuralKind, meters, names, round, WALL, wallSideLabel,
  type Shape, type SurfaceSelection, type WallSide,
} from './plan';

const snapOptions: readonly [boolean, string, string][] = [
  [true, 'Ligado', 'Encosta em paredes e outros móveis/objetos'],
  [false, 'Desligado', 'Movimento livre sem atração'],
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
        <h2 id="rp-title">{name ? 'Renomear projeto' : 'Novo projeto'}</h2>
        <button type="button" aria-label="Fechar" onClick={onClose}><X /></button>
      </div>
      <label>Nome do projeto<input placeholder="Ex. Apartamento 102" maxLength={48} {...register('name')} /></label>
      {errors.name && <p role="alert">{errors.name.message}</p>}
      <div className="rp-row">
        <button type="button" onClick={onClose}>Cancelar</button>
        <button className="rp-primary" type="submit">{name ? 'Renomear' : 'Criar projeto'}</button>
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
  variant: openingVariantSchema.optional(),
  name: names.optional(),
  text: z.string().trim().min(1, 'Informe o texto da anotação.').max(120, 'Use até 120 caracteres.').optional(),
  guideLabel: z.string().trim().max(48, 'Use até 48 caracteres.').optional(),
  w: positiveMeasure(0.1, 100).optional(),
  d: positiveMeasure(0.1, 100).optional(),
  h: optionalMeasure(0.01, 8),
  elevation: optionalMeasure(0, 5),
  thickness: optionalMeasure(0.05, 1),
  ceilingHeight: optionalMeasure(1.5, 8),
  sill: optionalMeasure(0, 4),
  rotation: z.number().min(0, 'Use de 0 a 360 graus.').max(360, 'Use de 0 a 360 graus.').optional(),
});

const numberText = (n: number) => String(round(n)).replace('.', ',');

export default function Properties({
  shape, lockedByLayer = false, allowWallEdit = true, focusedWallSide, doorsOpen = false, doorConstrained = false, onToggleDoors,
  close, apply, remove, pickSurface,
}: {
  shape: Shape;
  lockedByLayer?: boolean;
  allowWallEdit?: boolean;
  focusedWallSide?: WallSide;
  doorsOpen?: boolean;
  doorConstrained?: boolean;
  onToggleDoors?: () => void;
  close: () => void;
  apply: (shape: Shape) => boolean;
  remove: () => void;
  pickSurface: (surface: SurfaceSelection) => void;
}) {
  const s = shape;
  const initialOpening = s.type === 'opening' ? openingDefaults(s.kind, s.variant) : undefined;
  const isLocked = Boolean(s.locked || lockedByLayer);
  const length = s.type === 'wall' || s.type === 'guide'
    ? Math.hypot(s.x2 - s.x, s.y2 - s.y)
    : ('w' in s ? s.w : undefined);

  const defaultH = s.type === 'wall'
    ? numberText(s.height ?? HEIGHT)
    : s.type === 'opening' && initialOpening
      ? numberText(s.h ?? initialOpening.h)
      : s.type === 'item' && s.h
        ? numberText(s.h)
        : '';

  const defaultElevation = s.type === 'item'
    ? (s.elevation !== undefined
      ? numberText(s.elevation)
      : defaultItemElevation(s.kind) > 0
        ? numberText(defaultItemElevation(s.kind))
        : '')
    : '';

  const { register, handleSubmit, setValue, getValues, watch, formState: { errors } } = useForm({
    resolver: zodResolver(dimensionsSchema),
    defaultValues: {
      variant: initialOpening?.variant,
      name: s.type === 'room' ? s.name : undefined,
      text: s.type === 'note' ? s.text : undefined,
      guideLabel: s.type === 'guide' ? (s.label ?? '') : undefined,
      w: length !== undefined ? numberText(length) : undefined,
      d: 'd' in s ? numberText(s.d) : undefined,
      h: defaultH,
      elevation: defaultElevation,
      thickness: s.type === 'wall' ? numberText(s.thickness ?? WALL) : undefined,
      ceilingHeight: s.type === 'room' ? numberText(s.ceilingHeight ?? HEIGHT) : undefined,
      sill: s.type === 'opening' && initialOpening?.sill !== undefined ? numberText(s.sill ?? initialOpening.sill) : undefined,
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

  function change(values: z.output<typeof dimensionsSchema>, invertOpening = false) {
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
      const defaults = openingDefaults(s.kind, values.variant);
      return apply({
        ...s,
        variant: values.variant,
        flip: invertOpening ? !s.flip : s.flip,
        w: values.w!,
        h: values.h ?? defaults.h,
        ...(s.kind === 'window' ? { sill: values.sill ?? defaults.sill } : {}),
      });
    }
    if (s.type === 'room') {
      // Posição do piso é fixa (x, y não mudam); medidas são ajustadas apenas pelos campos do modal.
      return apply({
        ...s,
        name: values.name!,
        w: Math.max(0.5, values.w!),
        d: Math.max(0.5, values.d!),
        ceilingHeight: values.ceilingHeight ?? HEIGHT,
      });
    }
    return apply({
      ...s,
      ...(s.kind === 'person' ? personSize(values.h) : { w: values.w!, d: values.d!, h: values.h }),
      elevation: values.elevation,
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

    {s.type === 'room' && <>
      <label>Nome do ambiente<input {...register('name')} maxLength={48} /></label>
      <p className="rp-room-meta" role="note">
        Posição do piso fixa (altere as medidas pelos campos abaixo).
      </p>
    </>}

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

    {s.type === 'opening' && <div className="rp-row rp-opening-picker">
      <OpeningThumbnail model={openingModel(s.kind, watch('variant'))} />
      <label>Modelo
        <select {...register('variant')}>
          {openingModels[s.kind].map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
        </select>
      </label>
    </div>}

    {(s.type === 'room' || (s.type === 'item' && s.kind !== 'person') || s.type === 'wall' || s.type === 'opening') && (
      <div className="rp-row">
        <label>{s.type === 'wall' ? 'Comprimento' : 'Largura'} (m)<input inputMode="decimal" {...register('w')} /></label>
        {'d' in s && <label>Profundidade (m)<input inputMode="decimal" {...register('d')} /></label>}
        {s.type === 'wall' && <label>Espessura (m)<input inputMode="decimal" {...register('thickness')} /></label>}
        {s.type === 'opening' && <label>Altura (m)<input inputMode="decimal" {...register('h')} /></label>}
      </div>
    )}

    {s.type === 'room' && (
      <label>Altura das paredes (m)<input inputMode="decimal" {...register('ceilingHeight')} /></label>
    )}

    {s.type === 'wall' && (
      <label>Altura da parede (m)<input inputMode="decimal" {...register('h')} /></label>
    )}

    {s.type === 'opening' && s.kind === 'window' && (
      <label>Distância do piso (m)<input inputMode="decimal" {...register('sill')} /></label>
    )}

    {s.type === 'item' && <>
      <div className="rp-row">
        <label>{s.kind === 'person' ? 'Estatura sem chapéu (m)' : 'Altura (m)'}<input placeholder="Padrão" inputMode="decimal" {...register('h')} /></label>
        <label>Rotação (°)<input type="number" min="0" max="360" {...register('rotation', { valueAsNumber: true })} /></label>
        <button type="button" className="rp-secondary" onClick={() => {
          setValue('rotation', ((getValues('rotation') || 0) + 90) % 360);
          void handleSubmit(values => change(values))();
        }}><RotateCw /> Girar</button>
      </div>
      {!parseFlorencaModelId(s.modelId) && !isStructuralKind(s.kind) && (
        <label>Altura do piso (m)
          <input
            placeholder={defaultItemElevation(s.kind) > 0 ? numberText(defaultItemElevation(s.kind)) : '0'}
            inputMode="decimal"
            {...register('elevation')}
          />
        </label>
      )}
      {(() => {
        const florenca = parseFlorencaModelId(s.modelId);
        if (!florenca) return null;
        return <div className="rp-snap-control">
          <span className="rp-snap-title">Acabamento Florença</span>
          <div
            className={`rp-scope${florenca.module.aerial ? '' : ' rp-florenca-scope'}`}
            role="group"
            aria-label="Acabamento do módulo Florença"
          >
            {FLORENCA_FINISH_LIST.map(opt => {
              const finishLabel = getFlorencaFinishLabel(florenca.module, opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={florenca.finish === opt.id}
                  onClick={() => {
                    const nextLabel = s.label
                      ? s.label.replace(/\((Canary(?: \/ Off-White)?|Angelin(?: \/ Cinza)?)\)$/, `(${finishLabel})`)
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
                    style={{ background: getFlorencaFinishSwatch(florenca.module, opt.id) }}
                  />
                  <span>{finishLabel}</span>
                </button>
              );
            })}
          </div>
          <small>{getFlorencaFinishNote(florenca.module, florenca.finish)}</small>
          {hasFlorencaLed(s.modelId) && (() => {
            const ledOn = s.ledOn ?? true;
            return (
              <button
                type="button"
                className={`rp-secondary rp-led-toggle${ledOn ? ' rp-led-on' : ''}`}
                aria-pressed={ledOn}
                onClick={() => apply({ ...s, ledOn: !ledOn })}
              >
                {ledOn ? <Lightbulb /> : <LightbulbOff />}
                <span>{ledOn ? 'Desligar LEDs' : 'Ligar LEDs'}</span>
              </button>
            );
          })()}
          {onToggleDoors && (
            <>
              <button
                type="button"
                className="rp-secondary"
                aria-pressed={doorsOpen}
                onClick={onToggleDoors}
              >
                {doorsOpen ? <DoorClosed /> : <DoorOpen />}
                <span>{doorsOpen ? 'Fechar portas e gavetas' : 'Abrir portas e gavetas'}</span>
              </button>
              {doorsOpen && doorConstrained && (
                <small role="status">Abertura ajustada automaticamente para não encostar em parede ou objeto próximo.</small>
              )}
            </>
          )}
        </div>;
      })()}
      {(() => {
        const snapEnabled = isItemSnapEnabled(s.snap);
        const desc = snapOptions.find(([enabled]) => enabled === snapEnabled)?.[2];
        return <div className="rp-snap-control">
          <span className="rp-snap-title"><Magnet /> Encaixe magnético</span>
          <div className="rp-scope" role="group" aria-label="Encaixe magnético">
            {snapOptions.map(([enabled, title]) => (
              <button
                key={title}
                type="button"
                aria-pressed={snapEnabled === enabled}
                onClick={() => apply({ ...s, snap: enabled ? 'all' : 'off' })}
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
      const focusedWallMat = focusedWallSide !== undefined
        ? getWallMaterial(s.wallMaterials?.[String(focusedWallSide) as '0' | '1' | '2' | '3'])
        : undefined;
      return <div className="rp-finish-actions">
        <button type="button" className="rp-finish-btn" onClick={() => pickSurface({ kind: 'floor', roomId: s.id })}>
          <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(floorMat)} />
          <span><small>Piso</small><strong>{floorMat.name}</strong></span>
          <PaintRoller />
        </button>
        {allowWallEdit && focusedWallSide !== undefined && focusedWallMat && (
          <button
            type="button"
            className="rp-finish-btn"
            onClick={() => pickSurface({ kind: 'wall', shapeId: s.id, side: focusedWallSide })}
          >
            <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(focusedWallMat)} />
            <span><small>Parede {wallSideLabel(focusedWallSide)}</small><strong>{focusedWallMat.name}</strong></span>
            <PaintRoller />
          </button>
        )}
        {allowWallEdit && (
          <button type="button" className="rp-finish-btn" onClick={() => pickSurface({ kind: 'room-walls', roomId: s.id })}>
            <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(wallMat)} />
            <span><small>{focusedWallSide !== undefined ? 'Todas as paredes' : 'Paredes'}</small><strong>{wallMat.name}</strong></span>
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

    {s.type === 'opening' && s.kind === 'door' && onToggleDoors && (
      <div className="rp-snap-control">
        <button
          type="button"
          className="rp-secondary"
          aria-pressed={doorsOpen}
          onClick={onToggleDoors}
        >
          {doorsOpen ? <DoorClosed /> : <DoorOpen />}
          <span>{doorsOpen ? 'Fechar porta' : 'Abrir porta'}</span>
        </button>
        {doorsOpen && doorConstrained && (
          <small role="status">Abertura ajustada automaticamente para não encostar em parede ou móvel próximo.</small>
        )}
      </div>
    )}

    {s.type === 'opening' && (s.kind === 'door' || ['awning', 'casement', 'tilt'].includes(watch('variant') ?? '')) &&
      <button type="button" onClick={handleSubmit(values => { change(values, true); })}><FlipHorizontal2 /> Inverter abertura</button>}

    {Object.values(errors).map(error => <p key={error.message} role="alert">{error.message}</p>)}

    <div className="rp-row">
      <button type="button" className="rp-remove" disabled={isLocked} onClick={remove}><Trash2 /> Excluir</button>
      <button type="submit" className="rp-primary"><Check /> Aplicar</button>
    </div>
  </form>;
}
