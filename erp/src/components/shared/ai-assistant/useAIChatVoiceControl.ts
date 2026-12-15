import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { agentVoicePreferenceFormSchema } from '../../../../../shared-utils/agentChatFormSchemas';
import { useZodForm } from '@/hooks/useZodForm';

interface UseAIChatVoiceControlParams {
  isOpen: boolean;
  pathname: string;
  userId?: string;
  initialAutoSpeakEnabled: boolean;
  scopeRef: MutableRefObject<string>;
  inputRef: MutableRefObject<string>;
  busyRef: MutableRefObject<boolean>;
  mountedRef: MutableRefObject<boolean>;
  sendRef: MutableRefObject<(text?: string) => Promise<unknown>>;
  updateInput: (value: string) => void;
  setError: (message: string) => void;
  showError: (message: string) => void;
  validationError: (errors: FieldErrors<{ enabled: boolean }>) => void;
}

/** Gerencia SpeechRecognition, modo ligação contínua e síntese de voz (speechSynthesis). */
export function useAIChatVoiceControl({
  isOpen,
  pathname,
  userId,
  initialAutoSpeakEnabled,
  scopeRef,
  inputRef,
  busyRef,
  mountedRef,
  sendRef,
  updateInput,
  setError,
  showError,
  validationError,
}: UseAIChatVoiceControlParams) {
  const [isListening, setIsListening] = useState(false);
  const [isCallMode, setIsCallMode] = useState(false);
  const [isAutoSpeakEnabled, setIsAutoSpeakEnabled] = useState(initialAutoSpeakEnabled);
  const recognitionRef = useRef<any>(null);
  const speechRef = useRef<{
    utterance: SpeechSynthesisUtterance;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callModeRef = useRef(isCallMode);
  callModeRef.current = isCallMode;
  const updateInputRef = useRef(updateInput);
  updateInputRef.current = updateInput;

  const preferenceForm = useZodForm(agentVoicePreferenceFormSchema, {
    enabled: isAutoSpeakEnabled,
  });

  const updateCallMode = (value: boolean) => {
    callModeRef.current = value;
    setIsCallMode(value);
  };

  const stopVoice = () => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;
    updateCallMode(false);
    if (speechRef.current) clearTimeout(speechRef.current.timer);
    speechRef.current = null;
    recognitionRef.current?.stop();
    setIsListening(false);
    window.speechSynthesis?.cancel();
  };

  const clearPendingSpeech = useCallback(() => {
    if (speechRef.current) clearTimeout(speechRef.current.timer);
    speechRef.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const Recognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) return;
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.lang = 'pt-BR';
    recognition.interimResults = true;
    recognition.onresult = (event: any) => {
      if (busyRef.current || speechRef.current) return;
      window.speechSynthesis?.cancel();
      let text = inputRef.current;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) text = `${text} ${event.results[i][0].transcript}`.trim();
      }
      updateInputRef.current(text);
      if (callModeRef.current && text) {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          void sendRef.current(inputRef.current);
        }, 1200);
      }
    };
    recognition.onstart = () => {
      setIsListening(true);
      window.speechSynthesis?.cancel();
    };
    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech') return;
      callModeRef.current = false;
      setIsCallMode(false);
      setIsListening(false);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      setError('Erro no microfone ou reconhecimento de voz.');
    };
    recognition.onend = () => {
      setIsListening(false);
      if (callModeRef.current && !busyRef.current && !speechRef.current) {
        try {
          recognition.start();
        } catch {
          callModeRef.current = false;
          setIsCallMode(false);
          setError('Não foi possível retomar o microfone.');
        }
      }
    };
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      recognition.onresult = recognition.onstart = recognition.onerror = recognition.onend = null;
      recognition.abort?.();
      recognition.stop();
      recognitionRef.current = null;
      callModeRef.current = false;
      setIsCallMode(false);
      setIsListening(false);
      window.speechSynthesis?.cancel();
    };
  }, [isOpen, pathname, userId, busyRef, inputRef, sendRef, setError]);

  const toggleListening = () => {
    if (busyRef.current) return;
    if (isListening) {
      stopVoice();
      return;
    }
    if (!recognitionRef.current) {
      showError('Reconhecimento de voz não suportado neste navegador.');
      return;
    }
    try {
      recognitionRef.current.start();
    } catch {
      showError('Não foi possível iniciar o microfone.');
    }
  };

  const toggleCallMode = async () => {
    if (busyRef.current) return;
    if (isCallMode) {
      stopVoice();
      return;
    }
    if (!recognitionRef.current) {
      showError('Reconhecimento de voz não suportado neste navegador.');
      return;
    }
    busyRef.current = true;
    const preferenceScope = scopeRef.current;
    try {
      await preferenceForm.validateAndRun(
        { enabled: true },
        ({ enabled }) => {
          if (scopeRef.current !== preferenceScope || !mountedRef.current) return false;
          localStorage.setItem('lisandro_auto_speak', String(enabled));
          if (localStorage.getItem('lisandro_auto_speak') !== String(enabled)) {
            throw new Error('Preferência de voz não confirmada.');
          }
          setIsAutoSpeakEnabled(enabled);
          updateCallMode(true);
          if (!isListening) recognitionRef.current?.start();
          return true;
        },
        validationError
      );
    } catch {
      updateCallMode(false);
      setIsListening(false);
      showError('Não foi possível salvar a preferência de voz ou iniciar o microfone.');
    } finally {
      busyRef.current = false;
    }
  };

  const speak = (text: string) => {
    if (!isAutoSpeakEnabled || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g, '').trim());
      utterance.lang = 'pt-BR';
      utterance.rate = 1.3;
      utterance.pitch = 0.9;
      const naturalVoice = window.speechSynthesis
        .getVoices()
        .find((voice) => voice.lang.includes('pt-BR') && (voice.name.includes('Daniel') || voice.name.includes('Google')));
      if (naturalVoice) utterance.voice = naturalVoice;
      const speakingScope = scopeRef.current;
      const finish = (failed = false) => {
        if (speechRef.current?.utterance !== utterance) return;
        clearTimeout(speechRef.current.timer);
        speechRef.current = null;
        if (!mountedRef.current || scopeRef.current !== speakingScope) return;
        if (failed) {
          updateCallMode(false);
          showError('Resposta recebida, mas a reprodução de voz foi interrompida.');
          return;
        }
        if (callModeRef.current && !busyRef.current) {
          try {
            recognitionRef.current?.start();
          } catch {
            updateCallMode(false);
            showError('Não foi possível retomar o microfone.');
          }
        }
      };
      utterance.onend = () => finish();
      utterance.onerror = () => finish(true);
      speechRef.current = {
        utterance,
        timer: setTimeout(() => {
          finish(true);
          window.speechSynthesis?.cancel();
        }, 60_000),
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      clearPendingSpeech();
      updateCallMode(false);
      showError('Resposta recebida, mas não foi possível reproduzir a voz.');
    }
  };

  const pauseRecognitionForSubmit = () => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const resumeCallAfterSubmit = () => {
    if (callModeRef.current && !speechRef.current) {
      try {
        recognitionRef.current?.start();
      } catch {
        updateCallMode(false);
        showError('Não foi possível retomar o microfone.');
      }
    }
  };

  return {
    isListening,
    isCallMode,
    isAutoSpeakEnabled,
    stopVoice,
    clearPendingSpeech,
    toggleListening,
    toggleCallMode,
    speak,
    pauseRecognitionForSubmit,
    resumeCallAfterSubmit,
    updateCallMode,
  };
}
