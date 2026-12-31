import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Crosshair, DoorClosed, DoorOpen, Glasses, LogOut, RotateCcw, Shield, ShieldOff, User } from 'lucide-react';
import { z } from 'zod';
import { MAX_EYE_HEIGHT, meters, MIN_EYE_HEIGHT } from './plan';
import { clampEyeHeight, VR_EYE_HEIGHT_PRESETS } from './vrNavigation';

const eyeHeightSchema = z.object({
  eyeHeightText: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,2})?$/, 'Informe a altura em metros (ex. 1,65).')
    .transform(value => Number(value.replace(',', '.')))
    .pipe(
      z
        .number()
        .min(MIN_EYE_HEIGHT, `Use no mínimo ${meters(MIN_EYE_HEIGHT)} m.`)
        .max(MAX_EYE_HEIGHT, `Use no máximo ${meters(MAX_EYE_HEIGHT)} m.`),
    ),
});

const formatHeight = (h: number) => meters(h);

type Props = {
  eyeHeight: number;
  onChangeEyeHeight: (value: number) => void;
  pointerLocked: boolean;
  wallCollision: boolean;
  onToggleWallCollision: () => void;
  allDoorsOpen?: boolean;
  openDoorsCount?: number;
  florencaCount?: number;
  onToggleAllDoors?: () => void;
  onRequestLock: () => void;
  onResetPosition: () => void;
  onExit: () => void;
};

export default function VrControlsHud({
  eyeHeight,
  onChangeEyeHeight,
  pointerLocked,
  wallCollision,
  onToggleWallCollision,
  allDoorsOpen = false,
  openDoorsCount = 0,
  florencaCount = 0,
  onToggleAllDoors,
  onRequestLock,
  onResetPosition,
  onExit,
}: Props) {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(eyeHeightSchema),
    defaultValues: { eyeHeightText: formatHeight(eyeHeight) },
  });

  useEffect(() => {
    setValue('eyeHeightText', formatHeight(eyeHeight), { shouldValidate: false });
  }, [eyeHeight, setValue]);

  const onSubmit = handleSubmit(values => {
    onChangeEyeHeight(clampEyeHeight(values.eyeHeightText));
  });

  return (
    <>
      {pointerLocked ? (
        <>
          <div className="rp-vr-crosshair" aria-hidden="true">
            <Crosshair />
          </div>
          <div className="rp-vr-locked-banner" role="status">
            <strong>Modo FPS ativo</strong>
            <span>WASD / Setas caminham · Shift corre · Q / E altura ({meters(eyeHeight)} m) · F porta próxima · O portas · Esc libera o mouse</span>
          </div>
        </>
      ) : (
        <div className="rp-vr-prompt">
          <button type="button" className="rp-primary" onClick={onRequestLock}>
            <Glasses /> Controlar câmera com o mouse (FPS)
          </button>
          <p>
            Clique na cena para girar a câmera livremente (ou arraste com o mouse).
            Use <strong>W A S D</strong> ou <strong>Setas</strong> para caminhar, <strong>Shift</strong> para correr e <strong>Esc</strong> para soltar o mouse.
          </p>
        </div>
      )}

      {!pointerLocked && (
        <section className="rp-vr-hud" aria-label="Configurações do modo Realidade Virtual">
          <div className="rp-vr-hud-head">
            <h2><User /> Câmera na cabeça</h2>
            <strong>{meters(eyeHeight)} m</strong>
          </div>

          <label className="rp-vr-slider-label">
            <span>Altura dos olhos</span>
            <input
              type="range"
              aria-label="Altura da câmera na cabeça (m)"
              min={MIN_EYE_HEIGHT}
              max={MAX_EYE_HEIGHT}
              step={0.01}
              value={eyeHeight}
              onChange={e => onChangeEyeHeight(clampEyeHeight(Number(e.target.value)))}
            />
          </label>

          <form className="rp-vr-height-form" onSubmit={onSubmit} noValidate>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Altura exata em metros"
              placeholder="1,65"
              maxLength={5}
              {...register('eyeHeightText')}
            />
            <button type="submit" className="rp-vr-apply-btn">Aplicar</button>
          </form>
          {errors.eyeHeightText && <p className="rp-vr-error" role="alert">{errors.eyeHeightText.message}</p>}

          <div className="rp-vr-presets" role="group" aria-label="Alturas predefinidas">
            {VR_EYE_HEIGHT_PRESETS.map(preset => (
              <button
                key={preset.value}
                type="button"
                title={preset.desc}
                aria-pressed={Math.abs(eyeHeight - preset.value) < 0.015}
                onClick={() => onChangeEyeHeight(preset.value)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="rp-vr-actions">
            <button
              type="button"
              aria-pressed={wallCollision}
              title="Impede atravessar paredes fechadas, permitindo passar por portas"
              onClick={onToggleWallCollision}
            >
              {wallCollision ? <Shield /> : <ShieldOff />}
              <span>{wallCollision ? 'Colisão ativa' : 'Atravessar paredes'}</span>
            </button>
            {onToggleAllDoors && (
              <button
                type="button"
                aria-pressed={allDoorsOpen}
                title="Abrir ou fechar portas e gavetas da Cozinha Florença (tecla O)"
                onClick={onToggleAllDoors}
              >
                {allDoorsOpen ? <DoorClosed /> : <DoorOpen />}
                <span>{allDoorsOpen
                  ? 'Fechar'
                  : openDoorsCount > 0 && florencaCount > 1
                    ? `Abrir (${openDoorsCount}/${florencaCount})`
                    : 'Abrir'}</span>
              </button>
            )}
            <button type="button" title="Voltar ao ponto inicial" onClick={onResetPosition}>
              <RotateCcw /><span>Centralizar</span>
            </button>
            <button type="button" className="rp-vr-exit-btn" onClick={onExit}>
              <LogOut /><span>Sair RV</span>
            </button>
          </div>
        </section>
      )}
    </>
  );
}
