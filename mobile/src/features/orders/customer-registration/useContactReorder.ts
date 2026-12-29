import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, PanResponder } from 'react-native';

interface UseContactReorderOptions {
  itemCount: number;
  disabled: boolean;
  rowGap?: number;
  onMove: (fromIndex: number, toIndex: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

const DEFAULT_ROW_HEIGHT = 120;

export function useContactReorder({
  itemCount,
  disabled,
  rowGap = 0,
  onMove,
  onDragStateChange,
}: UseContactReorderOptions) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const dragOffsetY = useRef(new Animated.Value(0)).current;
  const rowHeightsRef = useRef<number[]>([]);
  const draggingIndexRef = useRef<number | null>(null);
  const hoverIndexRef = useRef<number | null>(null);
  const itemCountRef = useRef(itemCount);
  const disabledRef = useRef(disabled);
  const rowGapRef = useRef(rowGap);
  const onMoveRef = useRef(onMove);
  const onDragStateChangeRef = useRef(onDragStateChange);
  const respondersRef = useRef<Map<number, ReturnType<typeof PanResponder.create>>>(new Map());

  useEffect(() => {
    itemCountRef.current = itemCount;
    disabledRef.current = disabled;
    rowGapRef.current = rowGap;
    onMoveRef.current = onMove;
    onDragStateChangeRef.current = onDragStateChange;
  }, [itemCount, disabled, rowGap, onMove, onDragStateChange]);

  const registerRowHeight = useCallback((index: number, height: number) => {
    if (height > 0) rowHeightsRef.current[index] = height;
  }, []);

  const getRowHeight = (index: number) => rowHeightsRef.current[index] || DEFAULT_ROW_HEIGHT;

  const computeTargetIndex = (fromIndex: number, dy: number) => {
    const count = itemCountRef.current;
    let offset = 0;
    const midpoints: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const h = getRowHeight(i);
      midpoints.push(offset + h / 2);
      offset += h + rowGapRef.current;
    }
    const draggedCenter = midpoints[fromIndex] + dy;
    let target = fromIndex;
    if (dy > 0) {
      for (let i = fromIndex + 1; i < count; i += 1) {
        if (draggedCenter > midpoints[i]) target = i;
      }
    } else if (dy < 0) {
      for (let i = fromIndex - 1; i >= 0; i -= 1) {
        if (draggedCenter < midpoints[i]) target = i;
      }
    }
    return target;
  };

  const resetDrag = () => {
    draggingIndexRef.current = null;
    hoverIndexRef.current = null;
    dragOffsetY.setValue(0);
    setDraggingIndex(null);
    setHoverIndex(null);
    onDragStateChangeRef.current?.(false);
  };

  const getPanHandlers = (index: number) => {
    let responder = respondersRef.current.get(index);
    if (!responder) {
      responder = PanResponder.create({
        onStartShouldSetPanResponder: () => !disabledRef.current && itemCountRef.current > 1,
        onMoveShouldSetPanResponder: () => !disabledRef.current && itemCountRef.current > 1,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          draggingIndexRef.current = index;
          hoverIndexRef.current = index;
          dragOffsetY.setValue(0);
          setDraggingIndex(index);
          setHoverIndex(index);
          onDragStateChangeRef.current?.(true);
        },
        onPanResponderMove: (_, gesture) => {
          if (draggingIndexRef.current !== index) return;
          dragOffsetY.setValue(gesture.dy);
          const nextTarget = computeTargetIndex(index, gesture.dy);
          if (nextTarget !== hoverIndexRef.current) {
            hoverIndexRef.current = nextTarget;
            setHoverIndex(nextTarget);
          }
        },
        onPanResponderRelease: () => {
          const from = draggingIndexRef.current;
          const to = hoverIndexRef.current;
          resetDrag();
          if (from !== null && to !== null && from !== to) {
            onMoveRef.current(from, to);
          }
        },
        onPanResponderTerminate: () => {
          resetDrag();
        },
      });
      respondersRef.current.set(index, responder);
    }
    return responder.panHandlers;
  };

  const getRowShift = (index: number) => {
    if (draggingIndex === null || hoverIndex === null || index === draggingIndex) return 0;
    const draggedHeight = getRowHeight(draggingIndex) + rowGap;
    if (draggingIndex < hoverIndex && index > draggingIndex && index <= hoverIndex) {
      return -draggedHeight;
    }
    if (draggingIndex > hoverIndex && index >= hoverIndex && index < draggingIndex) {
      return draggedHeight;
    }
    return 0;
  };

  return {
    draggingIndex,
    dragOffsetY,
    registerRowHeight,
    getPanHandlers,
    getRowShift,
  };
}
