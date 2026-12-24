import { lazy, Suspense, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { EventModal, NewLifeModal } from './components/ActivityModal';
import { CareerView } from './components/CareerView';
import { CityScene3D } from './components/CityScene3D';
import { CityView } from './components/CityView';
import { FinanceCivicView } from './components/FinanceCivicView';
import { DockMenuAction, DockNotification, GlassNavDock } from './components/GlassNavDock';
import { HeaderBar } from './components/HeaderBar';
import { LocalSheetKind, LocalThingsSheet } from './components/LocalThingsSheet';
import { LightingMood, MiradorView } from './components/MiradorView';
import { OfflineToast } from './components/OfflineToast';
import { OverviewView } from './components/OverviewView';
import { SocialView } from './components/SocialView';
import { WardrobeView } from './components/WardrobeView';
import { getSocialClass } from './data/worldMeta';
import { useGameStore } from './hooks/useGameStore';
import { CityBuildingId, CityBuildingMeta, TabId } from './types/game';

// Lazy-loaded completely independent 3D Park scene (never loaded or mounted together with the City)
const ParkScene3D = lazy(() => import('./components/ParkScene3D'));

type ActiveSheet =
  | null
  | 'overview'
  | 'temple'
  | 'market'
  | 'plaza'
  | 'districts'
  | 'jobs'
  | 'education'
  | 'wardrobe'
  | 'bank'
  | 'government'
  | 'hospital'
  | 'social'
  | LocalSheetKind;

export default function App() {
  const {
    state,
    notice,
    remittanceReadyInSec,
    claimRemittance,
    workShift,
    eatFood,
    makeOffering,
    travelToRegion,
    selectJob,
    enrollDegree,
    studySession,
    takeShortCourse,
    buyBusiness,
    buyAsset,
    attemptHustle,
    interactContact,
    resolveEvent,
    advanceDay,
    updateAppearance,
    buyOrEquipOutfit,
    buyOrEquipAccessory,
    hospitalVisit,
    depositSavings,
    withdrawSavings,
    civicAction,
    performLocalActivity,
    performParkSpot,
    buyNeighborhoodHome,
    resetLife,
    exportSave,
    importSave,
  } = useGameStore();

  const [activeScene, setActiveScene] = useState<'city' | 'park'>('city');
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [focusBuildingId, setFocusBuildingId] = useState<CityBuildingId | null>(null);
  const [showNewLife, setShowNewLife] = useState(false);
  const [lastSeenLogCount, setLastSeenLogCount] = useState<number>(state.logs.length);
  const [lightingMood, setLightingMood] = useState<LightingMood>('day');
  const socialClass = getSocialClass(
    state.baht,
    state.savingsBaht,
    state.ownedBusinessIds.length,
    state.ownedAssetIds.length,
    state.stats.reputation,
    state.completedDegrees.length
  );

  const enterParkRoom = () => {
    setActiveSheet(null);
    setActiveScene('park');
  };

  const exitParkRoom = () => {
    setActiveSheet(null);
    setActiveScene('city');
  };

  const handleSelectBuilding = (building: CityBuildingMeta) => {
    setFocusBuildingId(building.id);
    if (building.actionTarget === 'enter_park') {
      enterParkRoom();
      return;
    }
    setActiveSheet(building.actionTarget);
  };

  const handleNavigateTab = (tab: TabId) => {
    if (tab === 'world') setActiveSheet(null);
    else if (tab === 'home') setActiveSheet('overview');
    else if (tab === 'career') setActiveSheet('jobs');
    else if (tab === 'social') setActiveSheet('social');
  };

  const closeSheetToCity = () => {
    setActiveSheet(null);
  };

  const handleMenuAction = (action: DockMenuAction) => {
    if (action === 'nextDay') {
      advanceDay();
      return;
    }
    if (action === 'enter_park') {
      enterParkRoom();
      return;
    }
    setActiveSheet(action);
  };

  const notifications = useMemo<DockNotification[]>(() => {
    const list: DockNotification[] = [];
    if (state.pendingEvent) {
      list.push({
        id: 'notif_pending_event',
        title: 'Decisión pendiente',
        subtitle: state.pendingEvent.title,
        tone: 'warning',
      });
    }
    if (remittanceReadyInSec === 0) {
      list.push({
        id: 'notif_remittance',
        title: 'Transferencia lista',
        subtitle: `Toca para recibir apoyo de ${state.profile.familySender}.`,
        tone: 'gold',
        onClick: claimRemittance,
      });
    }
    for (const log of state.logs.slice(0, 3)) {
      list.push({
        id: log.id,
        title: `Día ${log.day}${log.deltaLabel ? ` · ${log.deltaLabel}` : ''}`,
        subtitle: log.text,
        tone: log.tone === 'warning' ? 'warning' : log.tone === 'gold' ? 'gold' : 'positive',
        onClick: () => setActiveSheet('overview'),
      });
    }
    return list.slice(0, 3);
  }, [state.pendingEvent, state.logs, state.profile.familySender, remittanceReadyInSec, claimRemittance]);

  const unreadCount =
    (state.pendingEvent ? 1 : 0) +
    (remittanceReadyInSec === 0 ? 1 : 0) +
    Math.max(0, state.logs.length - lastSeenLogCount);

  const isLocalSheet =
    activeSheet === 'cafe' ||
    activeSheet === 'muaythai' ||
    activeSheet === 'spa' ||
    activeSheet === 'shrine' ||
    activeSheet === 'housing' ||
    activeSheet === 'police';

  const sheetTitle =
    activeSheet === 'overview'
      ? 'Tu Residencia y Perfil'
      : activeSheet === 'housing'
        ? 'Barrio Residencial · Casas y Villas'
        : activeSheet === 'cafe'
          ? 'Café Cha Yen & Matcha'
          : activeSheet === 'muaythai'
            ? 'Club Muay Thai'
            : activeSheet === 'spa'
              ? 'Spa & Masaje Nuad Thai'
              : activeSheet === 'shrine'
                ? 'Santuario San Phra Phum'
                : activeSheet === 'police'
                  ? 'Policía Turística y Seguridad'
                  : activeSheet === 'temple'
                    ? 'Templo Wat Arun'
                    : activeSheet === 'market'
                      ? 'Mercado Yaowarat y Distritos'
                      : activeSheet === 'plaza'
                        ? 'Mirador del Jardín'
                        : activeSheet === 'districts'
                          ? 'Distritos de la Ciudad'
                          : activeSheet === 'jobs'
                            ? 'Torre Siam · Profesiones y Negocios'
                            : activeSheet === 'education'
                              ? 'Universidad y Cursos'
                              : activeSheet === 'wardrobe'
                                ? 'Boutique Siam · Ropa y Accesorios'
                                : activeSheet === 'bank'
                                  ? 'Banco y Monedas (THB)'
                                  : activeSheet === 'government'
                                    ? 'Parlamento y Cultura'
                                    : activeSheet === 'hospital'
                                      ? 'Hospital Ramathibodi'
                                      : activeSheet === 'social'
                                        ? 'Vida Social y Amigos'
                                        : '';

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#DCEFF2]">
      {/* Strictly mutually exclusive 3D worlds: City and Park NEVER load or mount simultaneously */}
      <div className="fixed inset-0 z-0">
        {activeScene === 'city' ? (
          <CityScene3D
            key="city-room"
            appearance={state.appearance}
            lightingMood={lightingMood}
            onSelectBuilding={handleSelectBuilding}
            focusBuildingId={focusBuildingId}
          />
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#DDF3EC] text-sm font-semibold text-[#0B6E69]">
                Abriendo Parque Lumpini 3D…
              </div>
            }
          >
            <ParkScene3D
              key="park-room"
              appearance={state.appearance}
              lightingMood={lightingMood}
              baht={state.baht}
              onPerformSpot={performParkSpot}
              onExitPark={exitParkRoom}
            />
          </Suspense>
        )}
      </div>

      {/* Minimal top HUD (no backdrop-filter over WebGL) */}
      <HeaderBar
        baht={state.baht}
        day={state.day}
        socialClassLabel={activeScene === 'park' ? 'Parque 3D' : socialClass.current.label}
        onAdvanceDay={advanceDay}
        overWebGL={!activeSheet}
      />

      {/* Quiet hint at top-left when viewing unobstructed 3D city */}
      {activeScene === 'city' && !activeSheet && (
        <div className="pointer-events-none fixed top-16 left-4 z-20 hidden sm:block">
          <div className="nav-pill-glass rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700">
            Toca un edificio o «Entrar Parque» · Arrastra para girar
          </div>
        </div>
      )}

      <OfflineToast />

      {/* Transient feedback notice */}
      {notice && (
        <div
          role="status"
          className={`anim-toast fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-white/95 px-4 py-2 text-xs font-semibold shadow-lg ring-1 ring-slate-900/8 whitespace-nowrap ${
            notice.tone === 'warning'
              ? 'text-rose-800'
              : notice.tone === 'gold'
                ? 'text-[#8C5B0A]'
                : notice.tone === 'positive'
                  ? 'text-[#0B6E69]'
                  : 'text-slate-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Sleek building / section sheet sliding over the 3D scene */}
      {activeSheet && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/18 pt-14 sm:items-center sm:p-6 sm:pt-16"
          onClick={closeSheetToCity}
        >
          <div
            className="anim-sheet sheet-shell flex max-h-[calc(100dvh-76px)] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl sm:max-h-[calc(100dvh-110px)] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-900/6 bg-white/86 px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900">{sheetTitle}</h2>
                <p className="text-xs text-slate-500">
                  {socialClass.current.label} · Toca fuera o la equis para volver al mapa 3D
                </p>
              </div>
              <button
                type="button"
                onClick={closeSheetToCity}
                aria-label="Volver al mapa 3D"
                className="tap-spring flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pt-5 pb-28 sm:px-6 sm:pb-24">
              {activeSheet === 'overview' && (
                <div className="space-y-5">
                  <div className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-4">
                    <div>
                      <div className="text-xs text-slate-500">Personalización en tiempo real</div>
                      <div className="text-sm font-semibold text-slate-900">
                        Cambia tu género, ropa y accesorios 3D en la Boutique Siam
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSheet('wardrobe')}
                      className="tap-spring min-h-[38px] rounded-xl bg-[#0B6E69] px-4 text-xs font-semibold text-white hover:bg-[#095955]"
                    >
                      Abrir ropa y estilo
                    </button>
                  </div>
                  <OverviewView
                    state={state}
                    remittanceReadyInSec={remittanceReadyInSec}
                    onClaimRemittance={claimRemittance}
                    onWorkShift={workShift}
                    onQuickEat={() => eatFood('pad_thai')}
                    onQuickWai={() => makeOffering('off_wai')}
                    onNavigate={handleNavigateTab}
                    onOpenNewLife={() => setShowNewLife(true)}
                  />
                </div>
              )}

              {isLocalSheet && (
                <LocalThingsSheet
                  kind={activeSheet}
                  state={state}
                  onPerformActivity={performLocalActivity}
                  onBuyHome={buyNeighborhoodHome}
                  onEnterPark={enterParkRoom}
                />
              )}

              {activeSheet === 'plaza' && (
                <MiradorView
                  state={state}
                  mood={lightingMood}
                  onChangeMood={setLightingMood}
                  onPerformActivity={performLocalActivity}
                  onOpenDistricts={() => setActiveSheet('districts')}
                  onEnterPark={enterParkRoom}
                />
              )}

              {(activeSheet === 'temple' || activeSheet === 'market' || activeSheet === 'districts') && (
                <CityView
                  key={activeSheet}
                  state={state}
                  initialSection={
                    activeSheet === 'temple'
                      ? 'temple'
                      : activeSheet === 'districts'
                        ? 'districts'
                        : 'food'
                  }
                  onTravel={travelToRegion}
                  onEat={eatFood}
                  onOffering={makeOffering}
                  onBuyAsset={buyAsset}
                />
              )}

              {(activeSheet === 'jobs' || activeSheet === 'education') && (
                <CareerView
                  key={activeSheet}
                  state={state}
                  initialTab={activeSheet === 'education' ? 'study' : 'jobs'}
                  onSelectJob={selectJob}
                  onWorkShift={workShift}
                  onEnrollDegree={enrollDegree}
                  onStudySession={studySession}
                  onTakeCourse={takeShortCourse}
                  onBuyBusiness={buyBusiness}
                />
              )}

              {activeSheet === 'wardrobe' && (
                <WardrobeView
                  state={state}
                  onUpdateAppearance={updateAppearance}
                  onBuyOrEquipOutfit={buyOrEquipOutfit}
                  onBuyOrEquipAccessory={buyOrEquipAccessory}
                />
              )}

              {(activeSheet === 'bank' ||
                activeSheet === 'government' ||
                activeSheet === 'hospital') && (
                <FinanceCivicView
                  key={activeSheet}
                  initialSection={activeSheet}
                  state={state}
                  onDeposit={depositSavings}
                  onWithdraw={withdrawSavings}
                  onCivicAction={civicAction}
                  onHospitalVisit={hospitalVisit}
                />
              )}

              {activeSheet === 'social' && (
                <SocialView
                  state={state}
                  onInteract={interactContact}
                  onAttemptHustle={attemptHustle}
                  onExportSave={exportSave}
                  onImportSave={importSave}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Single compact translucent bar with status, notifications & 3 floating bubbles menu */}
      <GlassNavDock
        onSelectMenuAction={handleMenuAction}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkNotificationsRead={() => setLastSeenLogCount(state.logs.length)}
      />

      {state.pendingEvent && (
        <EventModal event={state.pendingEvent} onChoose={resolveEvent} />
      )}

      {showNewLife && (
        <NewLifeModal
          onClose={() => setShowNewLife(false)}
          onStart={(bgId, customName) => resetLife(bgId, customName)}
        />
      )}
    </div>
  );
}
