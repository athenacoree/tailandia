import { lazy, Suspense, useMemo, useState } from 'react';
import { Moon, Smartphone, Sun, Sunset, X } from 'lucide-react';
import { DockMenuAction, DockNotification, GlassNavDock } from './components/GlassNavDock';
import { HeaderBar } from './components/HeaderBar';
import type { LocalSheetKind } from './components/LocalThingsSheet';
import type { LightingMood } from './components/MiradorView';
import { OfflineToast } from './components/OfflineToast';
import { getSocialClass } from './data/worldMeta';
import { useGameStore } from './hooks/useGameStore';
import { CityBuildingId, CityBuildingMeta, TabId } from './types/game';

// Strictly mutually exclusive lazy-loaded 3D rooms (City, Park, Fairground, and Home NEVER load together)
const CityScene3D = lazy(() =>
  import('./components/CityScene3D').then((m) => ({ default: m.CityScene3D }))
);
const ParkScene3D = lazy(() => import('./components/ParkScene3D'));
const FairgroundScene3D = lazy(() => import('./components/FairgroundScene3D'));
const HomeInteriorScene3D = lazy(() => import('./components/HomeInteriorScene3D'));

// Lazy-loaded UI views, modals & phone so only what you open downloads
const OverviewView = lazy(() =>
  import('./components/OverviewView').then((m) => ({ default: m.OverviewView }))
);
const CityView = lazy(() =>
  import('./components/CityView').then((m) => ({ default: m.CityView }))
);
const CareerView = lazy(() =>
  import('./components/CareerView').then((m) => ({ default: m.CareerView }))
);
const WardrobeView = lazy(() =>
  import('./components/WardrobeView').then((m) => ({ default: m.WardrobeView }))
);
const FinanceCivicView = lazy(() =>
  import('./components/FinanceCivicView').then((m) => ({ default: m.FinanceCivicView }))
);
const SocialView = lazy(() =>
  import('./components/SocialView').then((m) => ({ default: m.SocialView }))
);
const LocalThingsSheet = lazy(() =>
  import('./components/LocalThingsSheet').then((m) => ({ default: m.LocalThingsSheet }))
);
const MiradorView = lazy(() =>
  import('./components/MiradorView').then((m) => ({ default: m.MiradorView }))
);
const SmartPhone18 = lazy(() =>
  import('./components/SmartPhone18').then((m) => ({ default: m.SmartPhone18 }))
);
const EventModal = lazy(() =>
  import('./components/ActivityModal').then((m) => ({ default: m.EventModal }))
);
const NewLifeModal = lazy(() =>
  import('./components/ActivityModal').then((m) => ({ default: m.NewLifeModal }))
);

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

  const [activeScene, setActiveScene] = useState<'city' | 'park' | 'fairground' | 'home'>('city');
  const [homeState, setHomeState] = useState<{ kind: 'house' | 'condo'; title: string }>({
    kind: 'house',
    title: 'Casa Tropical Moderna',
  });
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [focusBuildingId, setFocusBuildingId] = useState<CityBuildingId | null>(null);
  const [showNewLife, setShowNewLife] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneLoaded, setPhoneLoaded] = useState(false);
  const [policeDispatchId, setPoliceDispatchId] = useState(0);
  const [policeDismissId, setPoliceDismissId] = useState(0);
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

  const enterFairgroundRoom = () => {
    setActiveSheet(null);
    setActiveScene('fairground');
  };

  const enterHomeRoom = (kind: 'house' | 'condo', title: string) => {
    setHomeState({ kind, title });
    setActiveSheet(null);
    setActiveScene('home');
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
      {/* Strictly mutually exclusive 3D worlds: City, Park, Fairground, and Home NEVER load simultaneously */}
      <div className="fixed inset-0 z-0">
        {activeScene === 'city' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#DCEFF2] text-sm font-semibold text-[#0B6E69]">
                Cargando ciudad 3D…
              </div>
            }
          >
            <CityScene3D
              key="city-room"
              appearance={state.appearance}
              lightingMood={lightingMood}
              onSelectBuilding={handleSelectBuilding}
              focusBuildingId={focusBuildingId}
              holdingPhone={phoneOpen}
              policeDispatchId={policeDispatchId}
              policeDismissId={policeDismissId}
            />
          </Suspense>
        ) : activeScene === 'park' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#DDF3EC] text-sm font-semibold text-[#0B6E69]">
                Abriendo Paseo Lumpini 3D…
              </div>
            }
          >
            <ParkScene3D
              key="park-room"
              appearance={state.appearance}
              lightingMood={lightingMood}
              baht={state.baht}
              onPerformSpot={performParkSpot}
              onEnterFairground={enterFairgroundRoom}
              onExitPark={exitParkRoom}
              holdingPhone={phoneOpen}
              policeDispatchId={policeDispatchId}
              policeDismissId={policeDismissId}
            />
          </Suspense>
        ) : activeScene === 'fairground' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#DDF2F5] text-sm font-semibold text-[#0B6E69]">
                Abriendo Feria de Juegos 3D…
              </div>
            }
          >
            <FairgroundScene3D
              key="fairground-room"
              appearance={state.appearance}
              lightingMood={lightingMood}
              baht={state.baht}
              onPerformSpot={performParkSpot}
              onBackToPark={enterParkRoom}
              holdingPhone={phoneOpen}
              policeDispatchId={policeDispatchId}
              policeDismissId={policeDismissId}
            />
          </Suspense>
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#F3EDE1] text-sm font-semibold text-[#0B6E69]">
                Entrando a tu residencia 3D…
              </div>
            }
          >
            <HomeInteriorScene3D
              key={`home-room-${homeState.kind}`}
              kind={homeState.kind}
              title={homeState.title}
              appearance={state.appearance}
              holdingPhone={phoneOpen}
              onExitHome={exitParkRoom}
            />
          </Suspense>
        )}
      </div>

      {/* Minimal top HUD (no backdrop-filter over WebGL) */}
      <HeaderBar
        baht={state.baht}
        day={state.day}
        socialClassLabel={
          activeScene === 'home'
            ? homeState.kind === 'condo'
              ? 'Apartamento 3D'
              : 'Casa 3D'
            : activeScene === 'fairground'
              ? 'Feria 3D'
              : activeScene === 'park'
                ? 'Parque 3D'
                : socialClass.current.label
        }
        onAdvanceDay={advanceDay}
        overWebGL={!activeSheet}
      />

      {/* Compact live Sun / Sunset / Cratered Moon sky switcher over outdoor 3D scenes */}
      {!activeSheet && activeScene !== 'home' && (
        <div className="fixed top-28 right-4 z-20 flex flex-col gap-1">
          <div className="nav-pill-glass flex items-center gap-0.5 rounded-full p-1">
            {[
              { id: 'day', label: 'Día', icon: Sun },
              { id: 'dusk', label: 'Tarde', icon: Sunset },
              { id: 'night', label: 'Noche', icon: Moon },
            ].map((m) => {
              const Icon = m.icon;
              const active = lightingMood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  aria-label={`Cambiar cielo a ${m.label}`}
                  onClick={() => setLightingMood(m.id as LightingMood)}
                  className={`tap-spring flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[#0B6E69] text-white' : 'text-slate-700 hover:bg-white/80'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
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
              <Suspense
                fallback={
                  <div className="flex min-h-[180px] items-center justify-center text-xs font-semibold text-[#0B6E69]">
                    Cargando sección…
                  </div>
                }
              >
              {activeSheet === 'overview' && (
                <div className="space-y-5">
                  <div className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-4">
                    <div>
                      <div className="text-xs text-slate-500">Personalización en tiempo real</div>
                      <div className="text-sm font-semibold text-slate-900">
                        Cambia tu género, ropa y accesorios 3D en la Boutique Siam
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => enterHomeRoom('house', 'Casa Tropical Moderna')}
                        className="tap-spring min-h-[38px] rounded-xl bg-[#C88A1E] px-4 text-xs font-semibold text-white hover:bg-[#AE7617]"
                      >
                        Entrar a mi Casa 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSheet('wardrobe')}
                        className="tap-spring min-h-[38px] rounded-xl bg-[#0B6E69] px-4 text-xs font-semibold text-white hover:bg-[#095955]"
                      >
                        Abrir ropa y estilo
                      </button>
                    </div>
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
                  onEnterHome={enterHomeRoom}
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
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Titanium iPhone 18 Pro (lazy-loaded on first tap to keep initial bundle ultra-fast) */}
      {!phoneLoaded ? (
        <button
          type="button"
          onClick={() => {
            setPhoneLoaded(true);
            setPhoneOpen(true);
          }}
          aria-label="Abrir iPhone 18"
          className="nav-pill-glass tap-spring fixed right-4 bottom-20 z-30 flex items-center gap-2 rounded-full px-3.5 py-2.5 text-slate-900 shadow-[0_10px_28px_rgba(15,42,52,0.22)] hover:bg-white sm:bottom-6 sm:right-5"
        >
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white">
            <Smartphone className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-bold tracking-tight">iPhone 18</span>
        </button>
      ) : (
        <Suspense
          fallback={
            phoneOpen ? (
              <div className="nav-pill-glass fixed right-4 bottom-20 z-30 rounded-full px-4 py-2 text-xs font-semibold text-[#0B6E69] sm:right-5 sm:bottom-6">
                Abriendo iPhone 18…
              </div>
            ) : null
          }
        >
          <SmartPhone18
            isOpen={phoneOpen}
            onToggleOpen={setPhoneOpen}
            state={state}
            activeScene={activeScene}
            lightingMood={lightingMood}
            onChangeMood={setLightingMood}
            onDispatchPolice={() => {
              setActiveSheet(null);
              setPoliceDispatchId((n) => n + 1);
            }}
            onDismissPolice={() => setPoliceDismissId((n) => n + 1)}
            onJumpToBuilding={(id) => {
              setActiveScene('city');
              setActiveSheet(null);
              setFocusBuildingId(id);
            }}
            onOpenBank={() => setActiveSheet('bank')}
            onOpenHospital={() => setActiveSheet('hospital')}
            onEnterPark={enterParkRoom}
            onEnterHome={enterHomeRoom}
          />
        </Suspense>
      )}

      {/* Single compact translucent bar with status, notifications & 3 floating bubbles menu */}
      <GlassNavDock
        onSelectMenuAction={handleMenuAction}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkNotificationsRead={() => setLastSeenLogCount(state.logs.length)}
      />

      {state.pendingEvent && (
        <Suspense fallback={null}>
          <EventModal event={state.pendingEvent} onChoose={resolveEvent} />
        </Suspense>
      )}

      {showNewLife && (
        <Suspense fallback={null}>
          <NewLifeModal
            onClose={() => setShowNewLife(false)}
            onStart={(bgId, customName) => resetLife(bgId, customName)}
          />
        </Suspense>
      )}
    </div>
  );
}
