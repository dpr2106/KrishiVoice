import React, { useState, useEffect } from 'react';
import { Tractor, Star, MapPin, PhoneCall, IndianRupee, Sparkles } from 'lucide-react';
import { fetchProviders } from '../services/api';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'tractor', label: 'Tractors' },
  { id: 'harvester', label: 'Harvesters' },
  { id: 'cultivator', label: 'Cultivators' },
  { id: 'tiller', label: 'Tillers' }
];

export function EquipmentCatalog({ onQuickBook }) {
  const [category, setCategory] = useState('all');
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchProviders(category)
      .then((list) => {
        if (active) setProviders(list);
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category]);

  return (
    <div className="w-full max-w-md mx-auto px-4 pt-4 pb-24">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Nearby Farm Equipment</h2>
          <p className="text-xs text-gray-500">Verified owners ready for instant dispatch</p>
        </div>
        <span className="text-xs font-bold bg-green-100 text-[#1B5E20] px-2.5 py-1 rounded-full">
          {providers.length} Available
        </span>
      </div>

      {/* Category Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-3 no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition ${
              category === cat.id
                ? 'bg-[#1B5E20] text-white shadow-sm'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-green-50'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3 mt-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-4 h-32 animate-pulse border border-gray-100" />
          ))}
        </div>
      ) : providers.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-gray-200 mt-4">
          <Tractor className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-600">No equipment found in this category.</p>
        </div>
      ) : (
        <div className="space-y-3 mt-1">
          {providers.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200 hover:border-green-300 transition"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-green-50 text-[#1B5E20] px-2 py-0.5 rounded-md mb-1">
                    {p.equipment_type} • {p.horsepower}
                  </span>
                  <h3 className="font-bold text-gray-900 text-base leading-tight">
                    {p.equipment_model}
                  </h3>
                  <p className="text-xs text-gray-600 mt-0.5">Owner: {p.owner_name}</p>
                </div>

                <div className="text-right shrink-0">
                  <div className="flex items-center justify-end text-[#1B5E20] font-extrabold text-base">
                    <IndianRupee className="w-4 h-4" />
                    {p.hourly_rate}
                    <span className="text-xs font-normal text-gray-500">/hr</span>
                  </div>
                  <div className="flex items-center justify-end gap-1 text-xs text-amber-600 font-semibold mt-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {p.rating}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
                <div className="flex items-center gap-1.5 text-xs text-gray-600 capitalize">
                  <MapPin className="w-3.5 h-3.5 text-[#1B5E20]" />
                  <span className="font-medium">{p.location_zone}</span>
                  <span className="text-gray-400">•</span>
                  <span>{p.distance_km} km away</span>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${p.phone_number}`}
                    className="p-2 rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200"
                    aria-label={`Call ${p.owner_name}`}
                  >
                    <PhoneCall className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickBook(
                        `I need a ${p.equipment_type} tomorrow morning in ${p.location_zone}`
                      )
                    }
                    className="bg-[#1B5E20] hover:bg-[#2E7D32] text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Book Now
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
