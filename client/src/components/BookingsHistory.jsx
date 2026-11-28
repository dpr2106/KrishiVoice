import React, { useState } from 'react';
import { CalendarCheck, MapPin, Clock, PhoneCall, XCircle, CheckCircle2 } from 'lucide-react';
import { cancelBookingById } from '../services/api';

export function BookingsHistory({ bookings, onRefresh }) {
  const [cancellingId, setCancellingId] = useState(null);

  const handleCancel = async (id) => {
    setCancellingId(id);
    try {
      await cancelBookingById(id);
      await onRefresh();
    } catch (err) {
      console.error('Cancel failed:', err);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 pt-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">My Bookings</h2>
          <p className="text-xs text-gray-500">Track & manage your equipment rentals</p>
        </div>
        <span className="text-xs font-bold bg-green-100 text-[#1B5E20] px-2.5 py-1 rounded-full">
          {bookings.length} Total
        </span>
      </div>

      {bookings.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-gray-200">
          <CalendarCheck className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-600">No bookings yet.</p>
          <p className="text-xs text-gray-400 mt-1">Use the Voice tab to book a tractor!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => {
            const isCancelled = b.status === 'cancelled';
            return (
              <div
                key={b.id}
                className={`bg-white rounded-2xl p-4 shadow-sm border transition ${
                  isCancelled ? 'border-gray-200 opacity-70' : 'border-gray-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900 capitalize text-base">
                        {b.equipment_type}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          isCancelled
                            ? 'bg-red-50 text-red-600'
                            : 'bg-green-50 text-[#1B5E20]'
                        }`}
                      >
                        {isCancelled ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {b.status}
                      </span>
                    </div>
                    {b.equipment_model && (
                      <p className="text-xs text-gray-500 mt-0.5">{b.equipment_model}</p>
                    )}
                  </div>

                  {b.hourly_rate && (
                    <span className="text-sm font-bold text-[#1B5E20]">
                      ₹{b.hourly_rate}/hr
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs text-gray-600 mt-3">
                  <span className="flex items-center gap-1 capitalize">
                    <MapPin className="w-3.5 h-3.5 text-gray-400" />
                    {b.location}
                  </span>
                  <span className="flex items-center gap-1 capitalize">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    {b.timeframe}
                  </span>
                </div>

                {b.owner_name && (
                  <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-gray-900">{b.owner_name}</p>
                      <p className="text-[11px] text-gray-500">{b.phone_number}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isCancelled && (
                        <button
                          type="button"
                          disabled={cancellingId === b.id}
                          onClick={() => handleCancel(b.id)}
                          className="text-xs font-semibold text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-xl border border-red-200 transition"
                        >
                          {cancellingId === b.id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      )}
                      {b.phone_number && !isCancelled && (
                        <a
                          href={`tel:${b.phone_number}`}
                          className="bg-[#1B5E20] text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5 hover:bg-[#2E7D32]"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Call
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
