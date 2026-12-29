import {
  SquareDashed, PencilRuler, MousePointer2, DoorOpen, PanelsTopLeft, Hand, Eye, EyeOff, Layers,
  Ruler, Grid2X2, Sofa, Type, Box, Scan, Mouse, Move3D, X,
} from 'lucide-react';
import { furniture, kinds, meters, type Room, type Tool } from './plan';
import { FurnitureSymbol } from './FurnitureSymbol';
import type { Layers as Visibility } from './Drawing';

const tools = [
  ['select', 'Selecionar', MousePointer2, 'V'],
  ['wall', 'Desenhar parede', PencilRuler, 'P'],
  ['room', 'Criar ambiente', SquareDashed, 'A'],
  ['door', 'Porta', DoorOpen, 'D'],
  ['window', 'Janela', PanelsTopLeft, 'J'],
  ['pan', 'Mover vista', Hand, 'M'],
] as const;
const layerOptions = [
  ['items', 'Móveis', Sofa], ['dimensions', 'Cotas', Ruler],
  ['labels', 'Nomes', Type], ['grid', 'Grade', Grid2X2],
] as const;

type Props = {
  open: boolean; close: () => void; tool: Tool; choose: (tool: Tool) => void;
  layers: Visibility; toggle: (layer: keyof Visibility) => void;
  rooms: Room[]; three: boolean; fullHeight: boolean; setFullHeight: (v: boolean) => void;
};

export default function Sidebar({ open, close, tool, choose, layers, toggle, rooms, three, fullHeight, setFullHeight }: Props) {
  return <>
    {open && <button className="rp-shade" aria-label="Fechar painel" onClick={close} />}
    <aside className={'rp-sidebar' + (open ? ' rp-visible' : '')} aria-label={three ? 'Visualização' : 'Ferramentas'}>
      <section>
        <div className="rp-row">
          <h2>{three ? 'Paredes' : 'Ferramentas'}</h2>
          <button className="rp-mobile" aria-label="Fechar ferramentas" onClick={close}><X /></button>
        </div>
        {three ? <>
          <button className="rp-tool" aria-pressed={!fullHeight} onClick={() => { setFullHeight(false); close(); }}>
            <Scan /> Em corte
          </button>
          <button className="rp-tool" aria-pressed={fullHeight} onClick={() => { setFullHeight(true); close(); }}>
            <Box /> Altura total
          </button>
        </> : tools.map(([key, title, Icon, shortcut]) =>
          <button key={key} className="rp-tool" aria-pressed={tool === key} onClick={() => choose(key)}>
            <Icon /> {title} <kbd aria-hidden="true">{shortcut}</kbd>
          </button>)}
      </section>
      {three ? <>
        <section>
          <h2>Ambientes</h2>
          {rooms.map(room => <div className="rp-room" key={room.id}>
            <span>{room.name}</span><span>{meters(room.w * room.d)} m²</span>
          </div>)}
          {!rooms.length && <p>Crie ambientes na planta 2D.</p>}
        </section>
        <section>
          <h2>Navegação</h2>
          <p><Move3D /> Arraste para girar.</p><p><Mouse /> Role para ampliar.</p>
          <p><Hand /> Arraste com o botão direito para mover.</p>
        </section>
      </> : <section>
        <h2>Biblioteca de móveis</h2>
        <div className="rp-library">
          {kinds.map(kind => {
            const [name, w, d] = furniture[kind];
            const ratio = Math.min(43 / w, 29 / d);
            return <button key={kind} title={name} aria-label={name} aria-pressed={tool === kind} onClick={() => choose(kind)}>
              <span style={{ width: w * ratio, height: d * ratio }}><FurnitureSymbol kind={kind} /></span>
              <span>{kind === 'coffee' ? 'Centro' : kind === 'toilet' ? 'Vaso' : name}</span>
            </button>;
          })}
        </div>
      </section>}
      <section className="rp-layers">
        <h2><Layers /> Camadas</h2>
        {layerOptions.map(([key, title, Icon]) => (!three || key === 'items') &&
          <button className="rp-layer" key={key} onClick={() => toggle(key)} aria-pressed={layers[key]} aria-label={'Exibir ' + title.toLowerCase()}>
            <Icon />{title}{layers[key] ? <Eye /> : <EyeOff />}
          </button>)}
      </section>
    </aside>
  </>;
}
