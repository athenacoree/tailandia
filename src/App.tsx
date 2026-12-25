import { lazy, Suspense, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { DockMenuAction, DockNotification, GlassNavDock } from './components/GlassNavDock';
import { HeaderBar } from './components/HeaderBar';
import type { LocalSheetKind } from './components/LocalThingsSheet';
import type { LightingMood } from './components/MiradorView';
import { OfflineToast } from './components/OfflineToast';
import type { WalkSpeedMode } from './components/SceneControlsHUD';
import { getSocialClass } from './data/worldMeta';
import { useGameStore } from './hooks/useGameStore';
import { CityBuildingId, CityBuildingMeta, TabId } from './types/game';

// Strictly mutually exclusive lazy-loaded 3D rooms (City, Park, Fairground, Home, and Store NEVER load together)
const CityScene3D = lazy(() =>
  import('./components/CityScene3D').then((m) => ({ default: m.CityScene3D }))
);
const ParkScene3D = lazy(() => import('./components/ParkScene3D'));
const FairgroundScene3D = lazy(() => import('./components/FairgroundScene3D'));
const HomeInteriorScene3D = lazy(() => import('./components/HomeInteriorScene3D'));
const StoreScene3D = lazy(() => import('./components/StoreScene3D'));
const RestaurantScene3D = lazy(() => import('./components/RestaurantScene3D'));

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
    buyStoreItem,
    resetLife,
    exportSave,
    importSave,
  } = useGameStore();

  // Always spawn inside the user's home on initial world load!
  const [activeScene, setActiveScene] = useState<'city' | 'park' | 'fairground' | 'home' | 'store' | 'restaurant'>('home');
  const [homeState, setHomeState] = useState<{ kind: 'house' | 'condo'; title: string }>({
    kind: 'house',
    title: 'Casa Tropical Moderna',
  });
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [restaurantOpen, setRestaurantOpen] = useState(false);
  const [focusBuildingId, setFocusBuildingId] = useState<CityBuildingId | null>(null);
  const [showNewLife, setShowNewLife] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneLoaded, setPhoneLoaded] = useState(false);
  const [policeDispatchId, setPoliceDispatchId] = useState(0);
  const [policeDismissId, setPoliceDismissId] = useState(0);
  const [lastSeenLogCount, setLastSeenLogCount] = useState<number>(state.logs.length);
  const [lightingMood, setLightingMood] = useState<LightingMood>('day');
  const [speedMode, setSpeedMode] = useState<WalkSpeedMode>('fast');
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

  const enterStoreRoom = () => {
    setActiveSheet(null);
    setActiveScene('store');
  };

  const exitParkRoom = () => {
    setActiveSheet(null);
    setActiveScene('city');
  };

  const handleSelectBuilding = (building: CityBuildingMeta) => {
    setFocusBuildingId(building.id);
    if (building.actionTarget === 'enter_restaurant') {
      setActiveSheet(null);
      setActiveScene('restaurant');
      return;
    }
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
    if (action === 'enter_store') {
      enterStoreRoom();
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
              speedMode={speedMode}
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
              speedMode={speedMode}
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
              speedMode={speedMode}
              baht={state.baht}
              gameDay={state.day}
              onPerformSpot={performParkSpot}
              onBackToPark={enterParkRoom}
              holdingPhone={phoneOpen}
              policeDispatchId={policeDispatchId}
              policeDismissId={policeDismissId}
            />
          </Suspense>
        ) : activeScene === 'restaurant' ? (
          <Suspense fallback={<div className="flex h-full w-full items-center justify-center bg-[#F2E7D5] text-sm font-semibold text-[#8B452C]">Abriendo Krua Siam 3D…</div>}>
            <RestaurantScene3D
              key="restaurant-room"
              currentJobId={state.currentJobId}
              appearance={state.appearance}
              onCompleteWork={workShift}
              onExitToCity={exitParkRoom}
            />
          </Suspense>
        ) : activeScene === 'store' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#E2E8F0] text-sm font-semibold text-[#0B6E69]">
                Abriendo Tienda y Concesionario 3D…
              </div>
            }
          >
            <StoreScene3D
              key="store-room"
              appearance={state.appearance}
              baht={state.baht}
              currentJobId={state.currentJobId}
              ownedAssetIds={state.ownedAssetIds}
              speedMode={speedMode}
              holdingPhone={phoneOpen}
              onBuyItem={buyStoreItem}
              onCompleteWork={workShift}
              onGoHome={() => enterHomeRoom(homeState.kind, homeState.title)}
              onExitToCity={exitParkRoom}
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
              speedMode={speedMode}
              holdingPhone={phoneOpen}
              onExitHome={exitParkRoom}
              onOpenStore={enterStoreRoom}
            />
          </Suspense>
        )}
      </div>

      {/* Restaurant opens as a compact city-style sheet, keeping the 3D city behind it. */}
      {restaurantOpen && activeScene === 'city' && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/28 pt-14 sm:items-center sm:p-6 sm:pt-16"
          onClick={() => setRestaurantOpen(false)}
        >
          <div
            className="anim-sheet sheet-shell flex max-h-[calc(100dvh-76px)] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl sm:max-h-[calc(100dvh-110px)] sm:rounded-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-900/6 bg-white/90 px-5 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900">Krua Siam · Restaurante</h2>
                <p className="text-xs text-slate-500">Bangkok · Vista 3D del local</p>
              </div>
              <button type="button" onClick={() => setRestaurantOpen(false)} aria-label="Cerrar restaurante" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900/5 text-slate-600 hover:bg-slate-900/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[min(72dvh,720px)] min-h-[420px] w-full">
              <Suspense fallback={<div className="flex h-full items-center justify-center bg-[#F2E7D5] text-sm font-semibold text-[#8B452C]">Abriendo Krua Siam 3D…</div>}>
                <RestaurantScene3D
                  key="restaurant-sheet"
                  currentJobId={state.currentJobId}
                  appearance={state.appearance}
                  onCompleteWork={workShift}
                  onExitToCity={() => setRestaurantOpen(false)}
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* iOS-style floating bubble top HUD with 3-dot quick panel (Clima, Velocidad, Tienda, iPhone 18) */}
      <HeaderBar
        baht={state.baht}
        day={state.day}
        socialClassLabel={
          activeScene === 'home'
            ? homeState.kind === 'condo'
              ? 'Apartamento 3D'
              : 'Casa 3D'
            : activeScene === 'store'
              ? 'Tienda y Autos'
              : activeScene === 'fairground'
                ? 'Feria 3D'
                : activeScene === 'park'
                  ? 'Parque 3D'
                  : socialClass.current.label
        }
        onAdvanceDay={advanceDay}
        overWebGL={!activeSheet}
        lightingMood={lightingMood}
        onChangeLightingMood={setLightingMood}
        showLightingControls={activeScene !== 'home' && activeScene !== 'store'}
        speedMode={speedMode}
        onChangeSpeedMode={setSpeedMode}
        onOpenPhone={() => {
          setPhoneLoaded(true);
          setPhoneOpen(true);
        }}
        onOpenStore={enterStoreRoom}
        phoneActive={phoneOpen}
        isHomeScene={activeScene === 'home'}
      />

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
                  onWorkShift={workShift}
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

      {/* Interactive Titanium iPhone 18 Pro (opened cleanly from the top 3-dot iOS menu) */}
      {phoneLoaded && (
        <Suspense
          fallback={
            phoneOpen ? (
              <div className="nav-pill-glass fixed top-[68px] right-3 z-40 rounded-full px-4 py-2 text-xs font-semibold text-[#0B6E69]">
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
