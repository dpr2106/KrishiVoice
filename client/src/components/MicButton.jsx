import React from 'react';
import { Mic, Loader2 } from 'lucide-react';

export function MicButton({ uiState, onStart, onStop, onToggle }) {
  const isListening = uiState === 'LISTENING';
  const isProcessing = uiState === 'PROCESSING';
  const isErrorRecovery = uiState === 'ERROR_RECOVERY';

  const handlePointerDown = (e) => {
    if (isProcessing) return;
    if (e.pointerType === 'touch') {
      onStart();
    }
  };

  const handlePointerUp = (e) => {
    if (isProcessing) return;
    if (e.pointerType === 'touch' && isListening) {
      onStop();
    }
  };

  const handleClick = () => {
    if (isProcessing) return;
    onToggle();
  };

  let orbClass =
    'bg-gradient-to-br from-[#1B5E20] via-[#2E7D32] to-[#1B5E20] hover:brightness-110 shadow-[0_12px_35px_rgba(27,94,32,0.45)]';
  if (isListening) {
    orbClass =
      'bg-gradient-to-br from-[#2E7D32] to-[#43A047] scale-105 shadow-[0_0_45px_rgba(76,175,80,0.65)]';
  } else if (isErrorRecovery) {
    orbClass =
      'bg-gradient-to-br from-amber-500 to-amber-600 hover:brightness-105 shadow-[0_10px_30px_rgba(245,158,11,0.45)]';
  } else if (isProcessing) {
    orbClass = 'bg-gray-700 cursor-wait shadow-lg';
  }

  return (
    <div className="relative flex items-center justify-center my-5">
      {/* Outer Ambient Halo */}
      <span
        className={`absolute w-44 h-44 rounded-full transition-all duration-500 pointer-events-none ${
          isListening
            ? 'bg-green-400/25 scale-110'
            : isErrorRecovery
            ? 'bg-amber-400/20 scale-105'
            : 'bg-green-600/10'
        }`}
      />

      {/* Animated Soundwave Ripples while Listening */}
      {isListening && (
        <>
          <span className="absolute w-40 h-40 rounded-full bg-green-500/40 animate-ripple pointer-events-none" />
          <span className="absolute w-40 h-40 rounded-full bg-green-400/30 animate-ripple-delayed pointer-events-none" />
        </>
      )}

      {/* Amber Pulse Ring in Error Recovery */}
      {isErrorRecovery && (
        <span className="absolute w-44 h-44 rounded-full border-4 border-amber-400 animate-pulse pointer-events-none" />
      )}

      <button
        type="button"
        aria-label={isListening ? 'Stop listening' : 'Press and speak'}
        disabled={isProcessing}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
        className={`relative z-10 w-36 h-36 sm:w-40 sm:h-40 rounded-full flex flex-col items-center justify-center text-white border-4 border-white/30 transition-all duration-200 focus:outline-none focus:ring-4 focus:ring-green-300 select-none touch-none ${orbClass}`}
      >
        {isProcessing ? (
          <Loader2 className="w-14 h-14 animate-spin" />
        ) : isListening ? (
          <div className="flex items-end gap-1.5 h-12">
            <span className="w-2 bg-white rounded-full animate-[bounce_0.8s_infinite_0ms] h-6" />
            <span className="w-2 bg-white rounded-full animate-[bounce_0.8s_infinite_150ms] h-11" />
            <span className="w-2 bg-white rounded-full animate-[bounce_0.8s_infinite_300ms] h-8" />
            <span className="w-2 bg-white rounded-full animate-[bounce_0.8s_infinite_100ms] h-12" />
            <span className="w-2 bg-white rounded-full animate-[bounce_0.8s_infinite_250ms] h-6" />
          </div>
        ) : (
          <Mic className="w-14 h-14 drop-shadow" />
        )}
      </button>
    </div>
  );
}
