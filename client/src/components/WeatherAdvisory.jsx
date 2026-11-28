import React from 'react';
import { Sun, TrendingUp, Droplets } from 'lucide-react';

export function WeatherAdvisory({ advisory }) {
  if (!advisory) return null;
  const { weather, mandi_rates } = advisory;

  return (
    <div className="w-full space-y-2.5 mb-3">
      {/* Compact Field Weather Strip */}
      <div className="bg-gradient-to-r from-[#1B5E20] to-[#2E7D32] text-white rounded-2xl p-3.5 shadow-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-white/15 p-2.5 rounded-xl shrink-0">
            <Sun className="w-6 h-6 text-amber-300" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="font-bold text-base">{weather.temp_c}°C</span>
              <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-medium">
                {weather.condition}
              </span>
            </div>
            <p className="text-xs text-green-100 mt-0.5 leading-snug">
              {weather.recommendation}
            </p>
          </div>
        </div>
        <div className="text-right text-[11px] text-green-100 shrink-0 hidden sm:block">
          <div className="flex items-center justify-end gap-1">
            <Droplets className="w-3 h-3" /> {weather.humidity}
          </div>
          <div>{weather.wind}</div>
        </div>
      </div>

      {/* Live Mandi Rates Ticker */}
      {mandi_rates && mandi_rates.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {mandi_rates.map((m, idx) => (
            <div
              key={idx}
              className="bg-white border border-gray-200 rounded-xl px-3 py-2 shrink-0 flex items-center gap-2 shadow-xs"
            >
              <TrendingUp className="w-3.5 h-3.5 text-green-600" />
              <div className="text-left">
                <p className="text-[11px] text-gray-500 font-medium leading-none">{m.crop}</p>
                <p className="text-xs font-bold text-gray-900 mt-0.5">
                  {m.price}{' '}
                  <span className="text-green-600 font-semibold">{m.trend}</span>
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
