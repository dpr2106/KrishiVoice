import React from 'react';
import { CheckCircle2, MapPin, Clock, Tractor } from 'lucide-react';

export function TrustFeed({ bookings }) {
  if (!bookings || bookings.length === 0) {
    return null;
  }

  // Duplicate list for seamless continuous auto-scroll when 3+ items exist
  const items = bookings.length >= 3 ? [...bookings, ...bookings] : bookings;

  return (
    <section className="w-full max-w-md mx-auto mt-6 pb-4">
      <div className="flex items-center justify-between mb-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          Recent Village Bookings
        </h2>
        <span className="text-xs text-[#1B5E20] font-semibold flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          Live Auto-Feed
        </span>
      </div>

      <div className="relative h-56 overflow-hidden rounded-2xl border border-gray-200 bg-gray-50/70 p-2">
        <div className={`space-y-2.5 ${bookings.length >= 3 ? 'animate-scroll-feed' : ''}`}>
          {items.map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="bg-white rounded-xl p-3.5 shadow-xs border border-gray-200 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="bg-green-50 text-[#1B5E20] p-2.5 rounded-lg">
                  <Tractor className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="font-semibold text-gray-900 text-sm capitalize">
                    {item.equipment_type}
                    {item.owner_name ? ` • ${item.owner_name}` : ''}
                  </p>
                  <div className="flex items-center gap-3 text-xs text-gray-600 mt-0.5">
                    <span className="flex items-center gap-1 capitalize">
                      <MapPin className="w-3 h-3 text-gray-400" />
                      {item.location}
                    </span>
                    <span className="flex items-center gap-1 capitalize">
                      <Clock className="w-3 h-3 text-gray-400" />
                      {item.timeframe}
                    </span>
                  </div>
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
