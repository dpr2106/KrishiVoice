import { useState, useRef, useCallback, useEffect } from 'react';

const LANG_CODES = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN'
};

export function useSpeech(language = 'en', { onAutoSilence } = {}) {
  const [isSupported, setIsSupported] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [noiseFilterActive, setNoiseFilterActive] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');

  const recognitionRef = useRef(null);
  const finalTranscriptRef = useRef('');
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const onAutoSilenceRef = useRef(onAutoSilence);

  useEffect(() => {
    onAutoSilenceRef.current = onAutoSilence;
  }, [onAutoSilence]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = LANG_CODES[language] || 'en-IN';

    recognition.onresult = (event) => {
      let interim = '';
      let finalStr = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalStr += res[0].transcript + ' ';
        } else {
          interim += res[0].transcript;
        }
      }
      const combined = (finalStr + interim).trim();
      finalTranscriptRef.current = combined;
      setLiveTranscript(combined);

      // Auto-silence detection: 1.8s after last spoken word, auto-submit for elderly farmers
      if (combined.length > 0) {
        clearSilenceTimer();
        silenceTimerRef.current = setTimeout(() => {
          if (onAutoSilenceRef.current) {
            onAutoSilenceRef.current();
          }
        }, 1800);
      }
    };

    recognition.onerror = (event) => {
      console.warn('SpeechRecognition error:', event.error);
      clearSilenceTimer();
      setIsListening(false);
    };

    recognition.onend = () => {
      clearSilenceTimer();
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      clearSilenceTimer();
      try {
        recognition.abort();
      } catch {
        // ignore cleanup error
      }
    };
  }, [language, clearSilenceTimer]);

  const cleanupAudioPipeline = useCallback(() => {
    clearSilenceTimer();
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setNoiseFilterActive(false);
  }, [clearSilenceTimer]);

  const startListening = useCallback(async () => {
    clearSilenceTimer();
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    audioChunksRef.current = [];

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            noiseSuppression: true,
            echoCancellation: true,
            autoGainControl: true
          }
        });
        audioStreamRef.current = stream;

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          audioCtxRef.current = ctx;

          const source = ctx.createMediaStreamSource(stream);
          const highPass = ctx.createBiquadFilter();
          highPass.type = 'highpass';
          highPass.frequency.value = 120;

          const dest = ctx.createMediaStreamDestination();
          source.connect(highPass);
          highPass.connect(dest);

          const recorder = new MediaRecorder(dest.stream);
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
          };
          recorder.start();
          mediaRecorderRef.current = recorder;
          setNoiseFilterActive(true);
        }
      }
    } catch (err) {
      console.warn('Web Audio noise filter skipped:', err.message);
    }

    if (!recognitionRef.current) return false;
    try {
      recognitionRef.current.lang = LANG_CODES[language] || 'en-IN';
      recognitionRef.current.start();
      setIsListening(true);
      return true;
    } catch (err) {
      console.warn('Could not start SpeechRecognition:', err);
      cleanupAudioPipeline();
      return false;
    }
  }, [language, cleanupAudioPipeline, clearSilenceTimer]);

  const stopListening = useCallback(() => {
    clearSilenceTimer();
    return new Promise((resolve) => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore if already stopped
        }
      }
      setIsListening(false);

      const finish = (audioPayload = null) => {
        cleanupAudioPipeline();
        resolve({
          transcript: finalTranscriptRef.current.trim(),
          audioPayload
        });
      };

      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            finish({
              mimeType: 'audio/webm',
              sizeBytes: blob.size,
              base64Data: typeof reader.result === 'string' ? reader.result : null
            });
          };
          reader.onerror = () => finish(null);
          reader.readAsDataURL(blob);
        };
        try {
          recorder.stop();
        } catch {
          finish(null);
        }
      } else {
        finish(null);
      }
    });
  }, [cleanupAudioPipeline, clearSilenceTimer]);

  const speak = useCallback(
    (text, { onEnd } = {}) => {
      if (!('speechSynthesis' in window) || !text) {
        if (onEnd) onEnd();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = LANG_CODES[language] || 'en-IN';
        utterance.rate = 0.92;
        utterance.pitch = 1.0;
        if (onEnd) {
          utterance.onend = () => onEnd();
          utterance.onerror = () => onEnd();
        }
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn('TTS error:', err);
        if (onEnd) onEnd();
      }
    },
    [language]
  );

  return {
    isSupported,
    isListening,
    noiseFilterActive,
    liveTranscript,
    startListening,
    stopListening,
    speak
  };
}
