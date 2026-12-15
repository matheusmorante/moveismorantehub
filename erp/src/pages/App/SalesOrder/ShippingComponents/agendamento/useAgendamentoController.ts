import React, { useId, useRef, useState } from 'react';
import type Shipping from '../../../../types/Shipping.type';
import type { ValidationErrors } from '../../../../utils/sales/validations';
import {
  AFTERNOON_SHIFT,
  FULL_DAY_SHIFT,
  MORNING_SHIFT,
  extractScheduleTimes,
  getSaoPauloDayInfo,
  normalizeScheduleDate,
} from '../../../../../../../shared-utils/commercialOrderRules';
import {
  type DateScheduleMode,
  type SchedulingSessionMemory,
  type TimeScheduleMode,
  resolveEffectiveDateMode,
  resolveEffectiveTimeMode,
  resolveSummaryDateText,
  resolveSummaryTimeText,
} from './agendamentoSessionMemory';
import { useSchedulingMemoryHydration } from './useSchedulingMemoryHydration';

type ScheduleOptionField = 'date' | 'endDate' | 'dateType' | 'type' | 'startTime' | 'endTime';
type ScheduleOptionFields = Partial<Pick<Shipping['scheduling'], ScheduleOptionField>>;

const TIME_SHIFT_PRESETS: Record<
  'morning' | 'afternoon' | 'full_day',
  { startTime: string; endTime: string }
> = {
  morning: MORNING_SHIFT,
  afternoon: AFTERNOON_SHIFT,
  full_day: FULL_DAY_SHIFT,
};

interface UseAgendamentoControllerParams {
  scheduling: Shipping['scheduling'];
  onChangeScheduling: (
    key: keyof Shipping['scheduling'],
    value: string | Date | boolean | NonNullable<Shipping['scheduling']['alternatives']>
  ) => void;
  errors: ValidationErrors;
  isPickup?: boolean;
  operationNoun?: string;
  primarySectionExpanded?: boolean;
  onTogglePrimarySection?: () => void;
  sessionMemoryRef?: React.MutableRefObject<SchedulingSessionMemory | null>;
}

/** Gerencia memória de sessão, atalhos de data/turno e seleção de alternativas do Agendamento. */
export function useAgendamentoController({
  scheduling,
  onChangeScheduling,
  errors,
  isPickup,
  operationNoun,
  primarySectionExpanded,
  onTogglePrimarySection,
  sessionMemoryRef,
}: UseAgendamentoControllerParams) {
  const fallbackMemoryRef = useRef<SchedulingSessionMemory | null>(null);
  const [expandedAlternativeId, setExpandedAlternativeId] = useState<string | null>(null);
  const [isPrimaryExpanded, setIsPrimaryExpanded] = useState(true);
  const [expandedScheduleSection, setExpandedScheduleSection] = useState<
    'date' | 'time' | 'alternatives' | null
  >(null);

  const isPrimarySectionExpanded = primarySectionExpanded ?? isPrimaryExpanded;
  const togglePrimarySection =
    onTogglePrimarySection ?? (() => setIsPrimaryExpanded((current) => !current));
  const isAlternativesExpanded = expandedScheduleSection === 'alternatives';
  const alternatives = scheduling?.alternatives || [];
  const activeMemoryRef = sessionMemoryRef || fallbackMemoryRef;
  const baseId = useId();
  const forceRender = useSchedulingMemoryHydration(activeMemoryRef, scheduling);

  const isImmediatePickup = Boolean(isPickup && scheduling?.immediatePickup);
  const scheduledOperationNoun = operationNoun || (isPickup ? 'retirada' : 'entrega');
  const isPendingScheduling = Boolean(scheduling?.pendingScheduling && !isImmediatePickup);
  const isScheduleReadOnly = isPendingScheduling || isImmediatePickup;
  const dateError = !isScheduleReadOnly ? errors['shipping_date'] : undefined;
  const timeError = !isScheduleReadOnly ? errors['shipping_time'] : undefined;

  const updateScheduleFields = (fields: ScheduleOptionFields) => {
    onChangeScheduling('immediatePickup', false);
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined) onChangeScheduling(key as ScheduleOptionField, value as string);
    });
  };

  const memory = activeMemoryRef.current;
  const effectiveDateMode = memory ? resolveEffectiveDateMode(memory, scheduling, dateError) : null;
  const effectiveTimeMode = memory ? resolveEffectiveTimeMode(memory, scheduling) : null;

  const handleSelectDateMode = (mode: NonNullable<DateScheduleMode>) => {
    if (isScheduleReadOnly || !memory) return;
    memory.dateMode = mode;
    if (mode === 'today' || mode === 'tomorrow') {
      updateScheduleFields({
        dateType: 'fixed',
        date: getSaoPauloDayInfo(mode === 'today' ? 0 : 1).isoDate,
        endDate: '',
      });
    } else if (mode === 'custom_date') {
      updateScheduleFields({ dateType: 'fixed', date: memory.customDate, endDate: '' });
    } else if (mode === 'custom_date_range') {
      updateScheduleFields({
        dateType: 'range',
        date: memory.customRangeStartDate,
        endDate: memory.customRangeEndDate,
      });
    }
    forceRender();
  };

  const handleCustomDateChange = (value: string) => {
    if (!memory) return;
    memory.dateMode = 'custom_date';
    memory.customDate = value;
    updateScheduleFields({ dateType: 'fixed', date: value, endDate: '' });
    forceRender();
  };

  const handleCustomDateRangeChange = (field: 'date' | 'endDate', value: string) => {
    if (!memory) return;
    memory.dateMode = 'custom_date_range';
    if (field === 'date') memory.customRangeStartDate = value;
    else memory.customRangeEndDate = value;
    updateScheduleFields({ dateType: 'range', [field]: value });
    forceRender();
  };

  const handleSelectTimeMode = (mode: NonNullable<TimeScheduleMode>) => {
    if (isScheduleReadOnly || !memory) return;
    memory.timeMode = mode;
    if (mode === 'morning' || mode === 'afternoon' || mode === 'full_day') {
      const preset = TIME_SHIFT_PRESETS[mode];
      updateScheduleFields({ type: 'range', startTime: preset.startTime, endTime: preset.endTime });
    } else if (mode === 'custom_time') {
      updateScheduleFields({ type: 'fixed', startTime: memory.customTime, endTime: '' });
    } else if (mode === 'custom_time_range') {
      updateScheduleFields({
        type: 'range',
        startTime: memory.customRangeStartTime,
        endTime: memory.customRangeEndTime,
      });
    }
    forceRender();
  };

  const handleCustomTimeChange = (value: string) => {
    if (!memory) return;
    memory.timeMode = 'custom_time';
    memory.customTime = value;
    updateScheduleFields({ type: 'fixed', startTime: value, endTime: '' });
    forceRender();
  };

  const handleCustomTimeRangeChange = (field: 'startTime' | 'endTime', value: string) => {
    if (!memory) return;
    memory.timeMode = 'custom_time_range';
    if (field === 'startTime') memory.customRangeStartTime = value;
    else memory.customRangeEndTime = value;
    updateScheduleFields({ type: 'range', [field]: value });
    forceRender();
  };

  const handleImmediatePickupToggle = () => {
    if (!memory) return;
    if (scheduling.immediatePickup) {
      memory.dateMode = null;
      memory.timeMode = null;
      onChangeScheduling('immediatePickup', false);
      onChangeScheduling('date', '');
      onChangeScheduling('endDate', '');
      onChangeScheduling('startTime', '');
      onChangeScheduling('endTime', '');
      forceRender();
      return;
    }

    const nowInfo = getSaoPauloDayInfo(0);
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    memory.dateMode = 'today';
    memory.timeMode = 'custom_time';
    memory.customTime = time;

    onChangeScheduling('pendingScheduling', false);
    onChangeScheduling('immediatePickup', true);
    onChangeScheduling('notInformed', false);
    onChangeScheduling('date', nowInfo.isoDate);
    onChangeScheduling('endDate', '');
    onChangeScheduling('dateType', 'fixed');
    onChangeScheduling('type', 'fixed');
    onChangeScheduling('startTime', time);
    onChangeScheduling('endTime', '');
    forceRender();
  };

  const handlePendingSchedulingToggle = () => {
    if (!memory) return;
    const isPending = !isPendingScheduling;
    onChangeScheduling('immediatePickup', false);
    onChangeScheduling('pendingScheduling', isPending);
    if (isPending) {
      memory.dateMode = null;
      memory.timeMode = null;
      onChangeScheduling('date', '');
      onChangeScheduling('endDate', '');
      onChangeScheduling('startTime', '');
      onChangeScheduling('endTime', '');
      onChangeScheduling('notInformed', false);
    }
    forceRender();
  };

  const customDateValue = memory
    ? effectiveDateMode === 'custom_date'
      ? normalizeScheduleDate(scheduling.date) || memory.customDate
      : memory.customDate
    : '';
  const customRangeStartDateValue = memory
    ? effectiveDateMode === 'custom_date_range'
      ? normalizeScheduleDate(scheduling.date) || memory.customRangeStartDate
      : memory.customRangeStartDate
    : '';
  const customRangeEndDateValue = memory
    ? effectiveDateMode === 'custom_date_range'
      ? normalizeScheduleDate(scheduling.endDate) || memory.customRangeEndDate
      : memory.customRangeEndDate
    : '';

  const { startTime: currentStartTime, endTime: currentEndTime } = extractScheduleTimes(scheduling);
  const customTimeValue = memory
    ? effectiveTimeMode === 'custom_time'
      ? currentStartTime || memory.customTime
      : memory.customTime
    : '';
  const customRangeStartTimeValue = memory
    ? effectiveTimeMode === 'custom_time_range'
      ? currentStartTime || memory.customRangeStartTime
      : memory.customRangeStartTime
    : '';
  const customRangeEndTimeValue = memory
    ? effectiveTimeMode === 'custom_time_range'
      ? currentEndTime || memory.customRangeEndTime
      : memory.customRangeEndTime
    : '';

  return {
    baseId,
    expandedAlternativeId,
    setExpandedAlternativeId,
    isPrimarySectionExpanded,
    togglePrimarySection,
    expandedScheduleSection,
    setExpandedScheduleSection,
    isAlternativesExpanded,
    alternatives,
    isImmediatePickup,
    scheduledOperationNoun,
    isPendingScheduling,
    isScheduleReadOnly,
    dateError,
    timeError,
    effectiveDateMode,
    effectiveTimeMode,
    customDateValue,
    customRangeStartDateValue,
    customRangeEndDateValue,
    customTimeValue,
    customRangeStartTimeValue,
    customRangeEndTimeValue,
    summaryDateText: resolveSummaryDateText(
      effectiveDateMode,
      customDateValue,
      customRangeStartDateValue,
      customRangeEndDateValue
    ),
    summaryTimeText: resolveSummaryTimeText(
      effectiveTimeMode,
      customTimeValue,
      customRangeStartTimeValue,
      customRangeEndTimeValue
    ),
    handleSelectDateMode,
    handleCustomDateChange,
    handleCustomDateRangeChange,
    handleSelectTimeMode,
    handleCustomTimeChange,
    handleCustomTimeRangeChange,
    handleImmediatePickupToggle,
    handlePendingSchedulingToggle,
  };
}
