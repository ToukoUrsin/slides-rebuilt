// The stage's state in one hook: refs, view state and the coordinate helpers shared by the pointer and key handlers.
import { useRef, useState } from 'react';
import { DeckStore } from './store';
import { type Guide, type Drag } from './stageGeom';

export function useStageState(s: DeckStore) {
  const ws = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [scale, setScale] = useState(1);
  const [off, setOff] = useState({ x: 24, y: 24 });
  const [guides, setGuides] = useState<Guide[]>([]);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [drawBox, setDrawBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [caret, setCaret] = useState<{ x: number; y: number; h: number } | null>(null);
  const [selRects, setSelRects] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  const drag = useRef<Drag | null>(null);
  const lastDown = useRef<{ id: string; t: number; x: number; y: number; n: number } | null>(null);
  const goalX = useRef<number | null>(null);
  const composing = useRef(false);
  const mirror = useRef('');
  const ed = s.editing;
  const slideRect = () => (ws.current!.querySelector('.stage .slide') as HTMLElement).getBoundingClientRect();
  const toSlide = (cx: number, cy: number) => { const r = slideRect(); return { x: (cx - r.left) / scale, y: (cy - r.top) / scale }; };
  const total = () => s.flat().s.length;
  const fitFor = useRef<{ id: string; paras: unknown } | null>(null);
  return { s, ws, ta, scale, setScale, off, setOff, guides, setGuides, marquee, setMarquee, drawBox, setDrawBox, caret, setCaret, selRects, setSelRects, drag, lastDown, goalX, composing, mirror, ed, slideRect, toSlide, total, fitFor };
}
export type StageState = ReturnType<typeof useStageState>;
