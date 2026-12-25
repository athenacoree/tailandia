import React, { useState } from 'react';
import { Check, Eye, Sparkles } from 'lucide-react';
import { ACCESSORIES, HAIR_COLORS, HAIR_STYLES, OUTFITS, SKIN_TONES } from '../data/worldMeta';
import { formatBaht } from '../hooks/useGameStore';
import { CharacterAppearance, GameState, GenderOption, HairStyleId } from '../types/game';
import { AvatarPreview3D } from './AvatarPreview3D';

interface WardrobeViewProps {
  state: GameState;
  onUpdateAppearance: (partial: Partial<CharacterAppearance>) => void;
  onBuyOrEquipOutfit: (outfitId: string) => void;
  onBuyOrEquipAccessory: (accessoryId: string) => void;
}

const GENDER_OPTIONS: { id: GenderOption; label: string }[] = [
  { id: 'female', label: 'Femenino' },
  { id: 'male', label: 'Masculino' },
  { id: 'neutral', label: 'No binario' },
];

export const WardrobeView: React.FC<WardrobeViewProps> = ({
  state,
  onUpdateAppearance,
  onBuyOrEquipOutfit,
  onBuyOrEquipAccessory,
}) => {
  const { appearance } = state;
  const [previewOutfitId, setPreviewOutfitId] = useState<string | null>(null);
  const [previewAccessoryId, setPreviewAccessoryId] = useState<string | null>(null);

  const previewAppearance: CharacterAppearance = {
    ...appearance,
    outfitId: previewOutfitId ?? appearance.outfitId,
    accessoryId: previewAccessoryId ?? appearance.accessoryId,
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Estilo, ropa y accesorios 3D
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Prueba cualquier prenda en el modelo 3D antes de comprarla o equiparla en la ciudad.
        </p>
      </div>

      {/* Live 3D Humanoid Avatar Studio Preview + Identity Controls */}
      <section className="surface-card grid gap-5 rounded-3xl p-4 sm:p-5 md:grid-cols-[290px_1fr]">
        <div>
          <AvatarPreview3D appearance={previewAppearance} />
          {(previewOutfitId || previewAccessoryId) && (
            <button
              type="button"
              onClick={() => {
                setPreviewOutfitId(null);
                setPreviewAccessoryId(null);
              }}
              className="mt-2 w-full rounded-xl bg-slate-100 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              Volver a tu look actual
            </button>
          )}
        </div>

        <div className="flex flex-col justify-center gap-5">
          <div>
            <div className="text-xs font-medium text-slate-600">Silueta / Género</div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
              {GENDER_OPTIONS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onUpdateAppearance({ gender: g.id })}
                  className={`tap-spring min-h-[38px] rounded-xl text-xs font-semibold ${
                    appearance.gender === g.id
                      ? 'bg-[#0B6E69] text-white'
                      : 'text-slate-700 hover:bg-white/80'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-600">Peinado (frente despejada)</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {HAIR_STYLES.map((hs) => {
                const defaultStyle: HairStyleId =
                  appearance.gender === 'male'
                    ? 'short_crop'
                    : appearance.gender === 'female'
                      ? 'long_wave'
                      : 'bob';
                const active = (appearance.hairStyle ?? defaultStyle) === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => onUpdateAppearance({ hairStyle: hs.id })}
                    className={`tap-spring rounded-xl px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'bg-[#0B6E69] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    <div className="text-[11.5px] font-semibold leading-tight">{hs.label}</div>
                    <div className={`text-[10px] ${active ? 'text-white/80' : 'text-slate-500'}`}>
                      {hs.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs font-medium text-slate-600">Tono de piel</div>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                {SKIN_TONES.map((s) => {
                  const active = appearance.skinColor === s.hex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      title={s.label}
                      aria-label={s.label}
                      onClick={() => onUpdateAppearance({ skinColor: s.hex })}
                      className={`h-9 w-9 rounded-full transition-transform ${
                        active ? 'scale-110 ring-2 ring-[#0B6E69] ring-offset-2' : 'ring-1 ring-slate-900/15'
                      }`}
                      style={{ backgroundColor: s.hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-600">Color de cabello</div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {HAIR_COLORS.map((h) => {
                  const active = appearance.hairColor === h.hex;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      title={h.label}
                      aria-label={h.label}
                      onClick={() => onUpdateAppearance({ hairColor: h.hex })}
                      className={`h-9 w-9 rounded-full transition-transform ${
                        active ? 'scale-110 ring-2 ring-[#0B6E69] ring-offset-2' : 'ring-1 ring-slate-900/15'
                      }`}
                      style={{ backgroundColor: h.hex }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Outfits with live try-on visual garment swatches */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Vestimenta y uniformes</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OUTFITS.map((outfit) => {
            const owned = state.ownedOutfitIds.includes(outfit.id);
            const equipped = appearance.outfitId === outfit.id;
            const previewing = previewOutfitId === outfit.id;
            return (
              <div
                key={outfit.id}
                className={`surface-card flex flex-col justify-between rounded-3xl p-4 ${
                  previewing ? 'ring-2 ring-[#0B6E69]' : ''
                }`}
              >
                <div>
                  {/* Stylized outfit swatch preview */}
                  <div className="mb-3 flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-7 w-7 rounded-lg shadow-inner ring-1 ring-slate-900/10"
                        style={{ backgroundColor: outfit.shirtHex }}
                        title="Prenda superior"
                      />
                      <span
                        className="h-7 w-7 rounded-lg shadow-inner ring-1 ring-slate-900/10"
                        style={{ backgroundColor: outfit.pantsHex }}
                        title="Pantalón / Falda"
                      />
                      <span
                        className="h-4 w-4 rounded-full ring-1 ring-slate-900/10"
                        style={{ backgroundColor: outfit.trimHex }}
                        title="Detalle"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewOutfitId(previewing ? null : outfit.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#0B6E69] ring-1 ring-[#0B6E69]/20 hover:bg-[#0B6E69] hover:text-white"
                    >
                      <Eye className="h-3 w-3" />
                      <span>{previewing ? 'Viendo' : 'Probar'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{outfit.name}</h4>
                    <span className="text-[11px] text-slate-500">{outfit.style}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{outfit.description}</p>
                  {outfit.reputationGain > 0 && (
                    <div className="mt-2 text-xs font-medium text-[#A87012]">
                      +{outfit.reputationGain} reputación al estrenar
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewOutfitId(null);
                    onBuyOrEquipOutfit(outfit.id);
                  }}
                  className={`tap-spring mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl text-xs font-semibold ${
                    equipped
                      ? 'bg-emerald-50 text-emerald-800'
                      : owned
                        ? 'bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-[#0B6E69] text-white hover:bg-[#095955]'
                  }`}
                >
                  {equipped ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Puesta ahora</span>
                    </>
                  ) : owned ? (
                    <span>Usar prenda</span>
                  ) : (
                    <span>Comprar · {formatBaht(outfit.price)}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Accessories */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Accesorios</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACCESSORIES.map((acc) => {
            const owned = state.ownedAccessoryIds.includes(acc.id);
            const equipped = appearance.accessoryId === acc.id;
            return (
              <div
                key={acc.id}
                className="surface-card flex flex-col justify-between rounded-3xl p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full ring-1 ring-slate-900/10"
                      style={{ backgroundColor: acc.colorHex }}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-white" />
                    </span>
                    {acc.reputationBonus > 0 && (
                      <span className="font-mono-num text-xs text-slate-500">
                        +{acc.reputationBonus} rep · +{acc.sanukBonus} ánimo
                      </span>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-semibold text-slate-900">{acc.name}</h4>
                  <p className="mt-0.5 text-xs text-slate-600">{acc.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onBuyOrEquipAccessory(acc.id)}
                  className={`tap-spring mt-3.5 h-10 w-full rounded-2xl text-xs font-semibold ${
                    equipped
                      ? 'bg-emerald-50 text-emerald-800'
                      : owned
                        ? 'bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-[#0B6E69] text-white hover:bg-[#095955]'
                  }`}
                >
                  {equipped ? 'Equipado' : owned ? 'Usar' : `Comprar · ${formatBaht(acc.price)}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
