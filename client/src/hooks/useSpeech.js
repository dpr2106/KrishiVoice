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
  const silenceTimerRef = useRef(null);
  const onAutoSilenceRef = useRef(onAutoSilence);

  useEffect(() => {
    onAutoSilenceRef.current = onAutoSilence;
  }, [onAutoSilence]);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia));
      recognitionRef.current = null;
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

      // Only auto-submit via silence when real words were recognized (never on noise)
      if (combined.length > 2) {
        clearTimers();
        silenceTimerRef.current = setTimeout(() => {
          if (onAutoSilenceRef.current) {
            onAutoSilenceRef.current();
          }
        }, 2400);
      }
    };

    recognition.onerror = (event) => {
      console.warn('SpeechRecognition notice:', event.error);
    };

    recognition.onend = () => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        clearTimers();
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      clearTimers();
      try {
        recognition.abort();
      } catch {
        // ignore
      }
    };
  }, [language, clearTimers]);

  const cleanupAudioPipeline = useCallback(() => {
    clearTimers();
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    setNoiseFilterActive(false);
  }, [clearTimers]);

  const startListening = useCallback(async () => {
    clearTimers();
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    audioChunksRef.current = [];

    let recorderStarted = false;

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

        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
        recorderStarted = true;
        setNoiseFilterActive(true);
      }
    } catch (err) {
      console.warn('Microphone capture error:', err.message);
    }

    let recognitionStarted = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.lang = LANG_CODES[language] || 'en-IN';
        recognitionRef.current.start();
        recognitionStarted = true;
      } catch (err) {
        console.warn('SpeechRecognition start skipped:', err.message);
      }
    }

    if (recorderStarted || recognitionStarted) {
      setIsListening(true);
      return true;
    }

    cleanupAudioPipeline();
    return false;
  }, [language, cleanupAudioPipeline, clearTimers]);

  const stopListening = useCallback(() => {
    clearTimers();
    return new Promise((resolve) => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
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
        const mimeType = recorder.mimeType || 'audio/webm';
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, { type: mimeType });
          const reader = new FileReader();
          reader.onloadend = () => {
            finish({
              mimeType,
              sizeBytes: blob.size,
              base64Data: typeof reader.result === 'string' ? reader.result : null
            });
          };
          reader.onerror = () => finish(null);
          reader.readAsDataURL(blob);
        };
        try {
          recorder.requestData();
          recorder.stop();
        } catch {
          finish(null);
        }
      } else {
        finish(null);
      }
    });
  }, [cleanupAudioPipeline, clearTimers]);

  const speak = useCallback(
    (text, { onEnd } = {}) => {
      if (!('speechSynthesis' in window) || !text) {
        if (onEnd) onEnd();
        return;
      }
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (onEnd) onEnd();
      };

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = LANG_CODES[language] || 'en-IN';
        utterance.rate = 0.96;
        utterance.pitch = 1.0;

        if (onEnd) {
          const fallbackMs = Math.min(12000, Math.max(2500, text.length * 75));
          const guard = setTimeout(done, fallbackMs);
          utterance.onend = () => {
            clearTimeout(guard);
            done();
          };
          utterance.onerror = () => {
            clearTimeout(guard);
            done();
          };
        }
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn('TTS error:', err);
        done();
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
