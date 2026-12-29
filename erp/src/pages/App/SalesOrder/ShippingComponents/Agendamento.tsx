import React from 'react';
import Shipping from '../../../types/Shipping.type';
import { ValidationErrors } from '../../../utils/sales/validations';
import type { WeatherCoordsInput } from '../../../../../../shared-utils/weather/dailyWeatherService';
import {
  DateScheduleMode,
  SchedulingSessionMemory,
  TimeScheduleMode,
  createEmptySchedulingSessionMemory,
  deriveSchedulingSessionMemory,
} from './agendamento/agendamentoSessionMemory';
import { ScheduledDateCardsSection } from './agendamento/ScheduledDateCardsSection';
import { ScheduledTimeCardsSection } from './agendamento/ScheduledTimeCardsSection';
import { AlternativesAccordion } from './agendamento/AlternativesAccordion';
import { SchedulingSummaryBox } from './agendamento/SchedulingSummaryBox';
import { SchedulingControls } from './agendamento/SchedulingControls';
import { useAgendamentoController } from './agendamento/useAgendamentoController';

export {
  createEmptySchedulingSessionMemory,
  deriveSchedulingSessionMemory,
  type DateScheduleMode,
  type SchedulingSessionMemory,
  type TimeScheduleMode,
};

const emptyAlternative = (): NonNullable<Shipping['scheduling']['alternatives']>[number] => ({
  id: crypto.randomUUID(),
  date: '',
  endDate: '',
  dateType: 'fixed',
  time: '',
  startTime: '',
  endTime: '',
  type: 'fixed',
});

interface AgendamentoProps {
  scheduling: Shipping['scheduling'];
  onChangeScheduling: (
    key: keyof Shipping['scheduling'],
    value: string | Date | boolean | NonNullable<Shipping['scheduling']['alternatives']>
  ) => void;
  errors: ValidationErrors;
  isPickup?: boolean;
  hideSchedulingShortcuts?: boolean;
  hideNotice?: boolean;
  hideTitle?: boolean;
  title?: string;
  operationNoun?: string;
  headerActions?: React.ReactNode;
  modeSelector?: React.ReactNode;
  groupPrimarySections?: boolean;
  primarySectionExpanded?: boolean;
  onTogglePrimarySection?: () => void;
  weatherCoords?: WeatherCoordsInput;
  sessionMemoryRef?: React.MutableRefObject<SchedulingSessionMemory | null>;
}

const Agendamento = ({
  scheduling,
  onChangeScheduling,
  errors,
  isPickup,
  hideSchedulingShortcuts,
  hideNotice,
  hideTitle,
  title,
  operationNoun,
  headerActions,
  modeSelector,
  groupPrimarySections,
  primarySectionExpanded,
  onTogglePrimarySection,
  weatherCoords,
  sessionMemoryRef,
}: AgendamentoProps) => {
  const controller = useAgendamentoController({
    scheduling,
    onChangeScheduling,
    errors,
    isPickup,
    operationNoun,
    primarySectionExpanded,
    onTogglePrimarySection,
    sessionMemoryRef,
  });

  if (!scheduling) return null;

  const hasExplicitModeSelector = modeSelector !== undefined;

  return (
    <div className="flex-1 flex flex-col min-w-0 gap-3">
      <SchedulingControls
        title={hideTitle ? '' : title || (isPickup ? 'Agendamento da Retirada' : 'Agendamento da Entrega')}
        headerActions={headerActions}
        isPickup={isPickup}
        hideSchedulingShortcuts={hideSchedulingShortcuts}
        isImmediatePickup={controller.isImmediatePickup}
        isPendingScheduling={controller.isPendingScheduling}
        onTogglePending={controller.handlePendingSchedulingToggle}
        onToggleImmediatePickup={controller.handleImmediatePickupToggle}
        isPrimaryExpanded={groupPrimarySections ? controller.isPrimarySectionExpanded : undefined}
        onTogglePrimary={groupPrimarySections ? controller.togglePrimarySection : undefined}
      />

      {(!groupPrimarySections || controller.isPrimarySectionExpanded) && modeSelector}

      {(!groupPrimarySections || controller.isPrimarySectionExpanded) && (
        hasExplicitModeSelector && controller.isImmediatePickup ? (
          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 dark:border-purple-900/50 dark:bg-purple-900/10">
            <span className="inline-flex shrink-0 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">
              Retirada imediata
            </span>
          </div>
        ) : controller.isPendingScheduling ? (
          hasExplicitModeSelector ? (
            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/50 dark:bg-amber-900/10">
              <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                Agendamento pendente
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-4 rounded-2xl border border-dashed border-orange-200 bg-orange-50/50 px-4 py-4 animate-fade-in dark:border-orange-800 dark:bg-orange-900/10">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400">
                <i className="bi bi-clock-history text-xl" />
              </div>
              <div className="flex flex-col">
                <h4 className="mb-1 text-[11px] font-black uppercase leading-none tracking-widest text-orange-700 dark:text-orange-400">
                  Agendamento em Aberto
                </h4>
                <p className="text-[9px] font-bold uppercase leading-tight text-orange-600/70 dark:text-orange-500/70">
                  Este pedido será agendado em breve.
                </p>
              </div>
            </div>
          )
        ) : !scheduling.notInformed || hideNotice ? (
          <div
            className={`flex w-full flex-col gap-6 transition-all duration-300 ${
              controller.isScheduleReadOnly ? 'pointer-events-none opacity-40 grayscale-[0.5]' : ''
            }`}
          >
            <ScheduledDateCardsSection
              baseId={controller.baseId}
              isExpanded={controller.expandedScheduleSection === 'date'}
              onToggleExpanded={() =>
                controller.setExpandedScheduleSection((current) => (current === 'date' ? null : 'date'))
              }
              isScheduleReadOnly={controller.isScheduleReadOnly}
              isRequired={!controller.isScheduleReadOnly}
              effectiveDateMode={controller.effectiveDateMode}
              dateError={controller.dateError}
              customDateValue={controller.customDateValue}
              customRangeStartDateValue={controller.customRangeStartDateValue}
              customRangeEndDateValue={controller.customRangeEndDateValue}
              onSelectDateMode={controller.handleSelectDateMode}
              onCustomDateChange={controller.handleCustomDateChange}
              onCustomDateRangeChange={controller.handleCustomDateRangeChange}
              weatherCoords={weatherCoords}
              weatherTimeSelection={{
                mode: controller.effectiveTimeMode,
                time: controller.customTimeValue,
                startTime: controller.customRangeStartTimeValue,
                endTime: controller.customRangeEndTimeValue,
              }}
            />

            <ScheduledTimeCardsSection
              baseId={controller.baseId}
              isExpanded={controller.expandedScheduleSection === 'time'}
              onToggleExpanded={() =>
                controller.setExpandedScheduleSection((current) => (current === 'time' ? null : 'time'))
              }
              isScheduleReadOnly={controller.isScheduleReadOnly}
              isRequired={!controller.isScheduleReadOnly}
              effectiveTimeMode={controller.effectiveTimeMode}
              timeError={controller.timeError}
              customTimeValue={controller.customTimeValue}
              customRangeStartTimeValue={controller.customRangeStartTimeValue}
              customRangeEndTimeValue={controller.customRangeEndTimeValue}
              onSelectTimeMode={controller.handleSelectTimeMode}
              onCustomTimeChange={controller.handleCustomTimeChange}
              onCustomTimeRangeChange={controller.handleCustomTimeRangeChange}
            />
          </div>
        ) : (
          <div className="flex flex-1 items-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-amber-50/50 px-6 py-4 dark:border-amber-900/30 dark:bg-amber-900/10">
            <div className="flex h-10 w-10 shrink-0 grow-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-500">
              <i className="bi bi-exclamation-triangle-fill text-xl" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-black uppercase tracking-widest text-amber-700 dark:text-amber-400">
                Aviso de Agendamento
              </span>
              <span className="text-[11px] font-medium uppercase tracking-tight text-amber-600/80 dark:text-amber-500/80">
                Data e horário não serão informados para esta {controller.scheduledOperationNoun}
              </span>
            </div>
          </div>
        )
      )}

      {(!groupPrimarySections || controller.isPrimarySectionExpanded) &&
        (!hasExplicitModeSelector || (!controller.isPendingScheduling && !controller.isImmediatePickup)) && (
          <AlternativesAccordion
            alternatives={controller.alternatives}
            isExpanded={controller.isAlternativesExpanded}
            expandedAlternativeId={controller.expandedAlternativeId}
            errors={errors}
            isScheduleReadOnly={controller.isScheduleReadOnly}
            onToggleExpanded={() =>
              controller.setExpandedScheduleSection((current) =>
                current === 'alternatives' ? null : 'alternatives'
              )
            }
            onToggleAlternative={(id) =>
              controller.setExpandedAlternativeId((current) => (current === id ? null : id))
            }
            onRemoveAlternative={(id) => {
              onChangeScheduling(
                'alternatives',
                controller.alternatives.filter((item) => item.id !== id)
              );
              if (controller.expandedAlternativeId === id) controller.setExpandedAlternativeId(null);
            }}
            onAddAlternative={() => {
              const alternative = emptyAlternative();
              onChangeScheduling('alternatives', [...controller.alternatives, alternative]);
              controller.setExpandedAlternativeId(alternative.id);
              controller.setExpandedScheduleSection('alternatives');
            }}
            onChangeAlternative={(id, fields) =>
              onChangeScheduling(
                'alternatives',
                controller.alternatives.map((option) =>
                  option.id === id ? { ...option, ...fields } : option
                )
              )
            }
          />
        )}

      {!controller.isPendingScheduling &&
        (!scheduling.notInformed || hideNotice) &&
        (!hasExplicitModeSelector || !controller.isImmediatePickup) && (
          <SchedulingSummaryBox
            summaryDateText={controller.summaryDateText}
            summaryTimeText={controller.summaryTimeText}
          />
        )}
    </div>
  );
};

export default Agendamento;
