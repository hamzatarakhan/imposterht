import React, { useState, useEffect, useRef } from "react";
import { useGame, AVATAR_OPTIONS } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { Play, HelpCircle, Settings, Users, X, Trash2, Plus, Download, QrCode, Smartphone, Video, FolderOpen, ArrowRight, Mail, Instagram } from "lucide-react";
import { useSavedPlayers } from "@/hooks/useSavedPlayers";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useSavedGroups } from "@/hooks/useSavedGroups";
import QRCodeModal from "./QRCodeModal";
import VideoTutorialModal from "./VideoTutorialModal";
import GroupManagementModal from "./GroupManagementModal";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const HomeScreen: React.FC = () => {
  const { setScreen } = useGame();
  const { playSound, vibrate } = useSettings();
  const { savedPlayers, addPlayers, removePlayer, clearAllPlayers } = useSavedPlayers();
  const { isInstallable, installApp } = usePWAInstall();
  const { groups } = useSavedGroups();
  const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);
  const [showAddPlayerDialog, setShowAddPlayerDialog] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [showInstallSteps, setShowInstallSteps] = useState(false);
  const [showGroupsModal, setShowGroupsModal] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerAvatar, setNewPlayerAvatar] = useState("👤");
  const hasPlayedWelcome = useRef(false);

  type DeviceType = "ios" | "android" | "desktop";
  const [deviceType, setDeviceType] = useState<DeviceType>("desktop");

  // Play welcome sound when entering home screen
  useEffect(() => {
    if (!hasPlayedWelcome.current) {
      hasPlayedWelcome.current = true;
      setTimeout(() => {
        playSound('welcome');
        vibrate(30);
      }, 300);
    }
  }, [playSound, vibrate]);

  React.useEffect(() => {
    const userAgent = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(userAgent)) {
      setDeviceType("ios");
    } else if (/android/.test(userAgent)) {
      setDeviceType("android");
    } else {
      setDeviceType("desktop");
    }
  }, []);

  const iosSteps = [
    { step: 1, icon: "🧭", text: "افتح الرابط في Safari" },
    { step: 2, icon: "📤", text: "اضغط على زر المشاركة (أسفل الشاشة)" },
    { step: 3, icon: "➕", text: 'اختر "إضافة إلى الشاشة الرئيسية"' },
    { step: 4, icon: "✅", text: 'اضغط "إضافة" للتأكيد' },
  ];

  const androidSteps = [
    { step: 1, icon: "🌐", text: "افتح الرابط في Chrome" },
    { step: 2, icon: "⋮", text: "اضغط على القائمة (ثلاث نقاط)" },
    { step: 3, icon: "📲", text: 'اختر "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية"' },
    { step: 4, icon: "✅", text: 'اضغط "تثبيت" للتأكيد' },
  ];

  const desktopSteps = [
    { step: 1, icon: "🌐", text: "افتح الرابط في Chrome أو Edge" },
    { step: 2, icon: "📥", text: "ابحث عن أيقونة التثبيت في شريط العنوان" },
    { step: 3, icon: "✅", text: 'اضغط "تثبيت" للتأكيد' },
  ];

  const getSteps = () => {
    if (deviceType === "ios") return iosSteps;
    if (deviceType === "android") return androidSteps;
    return desktopSteps;
  };

  const getDeviceLabel = () => {
    if (deviceType === "ios") return "التثبيت على iPhone";
    if (deviceType === "android") return "التثبيت على Android";
    return "التثبيت على الكمبيوتر";
  };

  const appUrl = "https://imposter.my";

  const handleRemovePlayer = (e: React.MouseEvent, name: string) => {
    e.preventDefault();
    e.stopPropagation();
    removePlayer(name);
  };

  const handleClearAll = () => {
    clearAllPlayers();
    setShowDeleteAllDialog(false);
  };

  const handleAddPlayer = (keepOpen: boolean = false) => {
    const trimmedName = newPlayerName.trim();
    if (trimmedName) {
      addPlayers([{ name: trimmedName, avatar: newPlayerAvatar }]);
      setNewPlayerName("");
      setNewPlayerAvatar("👤");
      if (!keepOpen) {
        setShowAddPlayerDialog(false);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* Background effects */}
      <div className="absolute inset-0 bg-gradient-to-br from-background via-card/50 to-background" />
      <div className="absolute top-20 left-10 w-32 h-32 bg-primary/10 rounded-full blur-3xl" />
      <div className="absolute bottom-40 right-10 w-40 h-40 bg-imposter/10 rounded-full blur-3xl" />

      {/* Header: back, title, actions */}
      <div className="screen-header px-5 flex items-center gap-3">
        <button onClick={() => { playSound('click'); vibrate(30); setScreen('hub'); }} className="icon-btn" aria-label="رجوع">
          <ArrowRight size={20} />
        </button>
        <h1 className="screen-title flex-1">الإمبوستر</h1>
        <div className="flex gap-2">
          <button
            onClick={() => { playSound('click'); vibrate(30); setShowGroupsModal(true); }}
            className="icon-btn relative"
            aria-label="المجموعات"
          >
            <FolderOpen size={20} />
            {groups.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-accent text-accent-foreground text-[10px] rounded-full flex items-center justify-center font-bold">
                {groups.length}
              </span>
            )}
          </button>
        {/* Saved Players Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="icon-btn relative" aria-label="اللاعبين المحفوظين">
              <Users size={20} />
              {savedPlayers.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-primary text-primary-foreground text-[10px] rounded-full flex items-center justify-center font-bold">
                  {savedPlayers.length}
                </span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="min-w-[220px] bg-card/95 backdrop-blur-md border-border/50 rounded-xl"
          >
            <DropdownMenuLabel className="text-muted-foreground flex items-center gap-2">
              👥 اللاعبين المحفوظين
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {/* Add New Player Button */}
            <DropdownMenuItem
              className="cursor-pointer flex items-center gap-2 text-primary"
              onSelect={() => setShowAddPlayerDialog(true)}
            >
              <Plus size={16} />
              إضافة لاعب جديد
            </DropdownMenuItem>
            {savedPlayers.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <div className="max-h-[200px] overflow-y-auto">
                  {savedPlayers.map((player) => (
                    <DropdownMenuItem
                      key={player.name}
                      className="flex items-center justify-between cursor-default"
                      onSelect={(e) => e.preventDefault()}
                    >
                      <span className="flex items-center gap-2">
                        <span>{player.avatar}</span>
                        <span>{player.name}</span>
                      </span>
                      <button
                        onClick={(e) => handleRemovePlayer(e, player.name)}
                        className="p-1 rounded-full hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <X size={16} />
                      </button>
                    </DropdownMenuItem>
                  ))}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive cursor-pointer flex items-center gap-2"
                  onSelect={() => setShowDeleteAllDialog(true)}
                >
                  <Trash2 size={16} />
                  مسح الكل
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
          <button onClick={() => { playSound('click'); vibrate(30); setScreen("settings"); }} className="icon-btn" aria-label="الإعدادات">
            <Settings size={20} />
          </button>
        </div>
      </div>

      {/* QR Code Modal */}
      <QRCodeModal isOpen={showQRModal} onClose={() => setShowQRModal(false)} url={appUrl} />

      {/* Video Tutorial Modal */}
      <VideoTutorialModal isOpen={showVideoModal} onClose={() => setShowVideoModal(false)} />

      {/* Groups Management Modal */}
      <GroupManagementModal 
        isOpen={showGroupsModal} 
        onClose={() => setShowGroupsModal(false)} 
      />

      {/* Add Player Dialog */}
      <Dialog open={showAddPlayerDialog} onOpenChange={setShowAddPlayerDialog}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-center">➕ إضافة لاعب جديد</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 sm:gap-4 py-3 sm:py-4">
            {/* Avatar Picker */}
            <button
              onClick={() => {
                playSound('click');
                const currentIndex = AVATAR_OPTIONS.indexOf(newPlayerAvatar);
                const nextIndex = (currentIndex + 1) % AVATAR_OPTIONS.length;
                setNewPlayerAvatar(AVATAR_OPTIONS[nextIndex]);
              }}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary/20 flex items-center justify-center text-2xl sm:text-3xl hover:scale-110 transition-transform"
            >
              {newPlayerAvatar}
            </button>
            <p className="text-xs text-muted-foreground">اضغط لتغيير الأفاتار</p>

            {/* Name Input */}
            <input
              type="text"
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value.slice(0, 20))}
              placeholder="اسم اللاعب"
              maxLength={20}
              className="w-full text-center text-lg sm:text-xl font-bold py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl bg-secondary border-2 border-transparent focus:border-primary focus:outline-none transition-all placeholder:text-muted-foreground/50"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleAddPlayer(false);
                }
              }}
            />
            <p className="text-xs text-muted-foreground">{newPlayerName.length}/20 حرف</p>

            {/* Action Buttons */}
            <div className="w-full flex flex-col gap-2">
              <button
                onClick={() => {
                  playSound('click');
                  vibrate(30);
                  handleAddPlayer(false);
                }}
                disabled={!newPlayerName.trim()}
                className="w-full py-3 px-4 rounded-xl bg-primary text-primary-foreground font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
              >
                ✅ حفظ وإغلاق
              </button>
              <button
                onClick={() => {
                  playSound('click');
                  vibrate(30);
                  handleAddPlayer(true);
                }}
                disabled={!newPlayerName.trim()}
                className="w-full py-3 px-4 rounded-xl bg-secondary text-foreground font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-secondary/80 transition-colors"
              >
                ➕ حفظ وإضافة آخر
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete All Confirmation Dialog */}
      <AlertDialog open={showDeleteAllDialog} onOpenChange={setShowDeleteAllDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-center">🗑️ مسح كل الأسماء؟</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              هل أنت متأكد من مسح كل الأسماء المحفوظة؟
              <br />
              هذا الإجراء لا يمكن التراجع عنه.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-3 sm:gap-2 justify-center sm:justify-end">
            <AlertDialogCancel className="flex-1 sm:flex-none m-0">إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearAll}
              className="flex-1 sm:flex-none bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              نعم، امسح الكل
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Install Steps Dialog */}
      <Dialog open={showInstallSteps} onOpenChange={setShowInstallSteps}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl p-5">
          <DialogHeader className="text-center">
            <div className="flex justify-center mb-2">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                <Smartphone size={28} className="text-primary-foreground" />
              </div>
            </div>
            <DialogTitle className="text-lg">{getDeviceLabel()}</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">اتبع الخطوات التالية</p>
          </DialogHeader>

          <div className="space-y-3 my-4">
            {getSteps().map((item) => (
              <div key={item.step} className="flex items-center gap-3 p-3 bg-secondary/50 rounded-xl">
                <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-lg">{item.icon}</span>
                </div>
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-0.5">الخطوة {item.step}</p>
                  <p className="text-sm font-medium text-foreground">{item.text}</p>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => setShowInstallSteps(false)}
            className="w-full py-3 px-4 rounded-xl bg-secondary text-foreground font-bold hover:bg-secondary/80 transition-colors"
          >
            فهمت! 👍
          </button>
        </DialogContent>
      </Dialog>

      {/* Body */}
      <div className="relative z-10 flex-1 flex flex-col px-5 pt-6 pb-[max(1.25rem,var(--safe-b))] gap-6">
        {/* Hero: what this game is */}
        <div className="flex flex-col items-center text-center">
          <div className="w-24 h-24 rounded-[1.75rem] bg-gradient-to-br from-red-500/25 to-orange-500/20 border border-red-500/30 flex items-center justify-center text-5xl mb-4">
            😈
          </div>
          <p className="text-2xl font-black text-foreground">اكشف المندس بينكم!</p>
          <p className="text-sm text-muted-foreground mt-1">كلكم بتعرفوا الكلمة إلا واحد… مين هو؟</p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {["3-10 لاعبين", "10-20 دقيقة", "جوال واحد أو أونلاين"].map((t) => (
              <span key={t} className="px-3 py-1 rounded-full bg-secondary/60 border border-border/40 text-xs font-bold text-muted-foreground">{t}</span>
            ))}
          </div>
        </div>

        {/* Secondary actions as one grouped list, like a native settings group */}
        <div className="rounded-2xl bg-card/60 border border-border/40 divide-y divide-border/40 overflow-hidden">
          {[
            { icon: HelpCircle, label: "طريقة اللعب", onClick: () => setScreen("howToPlay") },
            { icon: Video, label: "شاهد فيديو الشرح", onClick: () => setShowVideoModal(true) },
            ...(!(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true) ? [{ icon: Download, label: "أضف التطبيق للشاشة الرئيسية", onClick: () => setShowInstallSteps(true) }] : []),
            ...(isInstallable ? [{ icon: Smartphone, label: "تثبيت التطبيق", onClick: () => installApp() }] : []),
          ].map(({ icon: Icon, label, onClick }) => (
            <button
              key={label}
              onClick={() => { playSound('click'); vibrate(30); onClick(); }}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-right active:bg-secondary/60 transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Icon size={18} />
              </span>
              <span className="flex-1 font-bold text-foreground">{label}</span>
              <ArrowRight size={16} className="text-muted-foreground/60 rotate-180" />
            </button>
          ))}
        </div>

        {/* Primary action in the thumb zone */}
        <button
          onClick={() => { playSound('click'); vibrate(50); setScreen("modeSelect"); }}
          className="mt-auto w-full btn-primary-game flex items-center justify-center gap-3 text-xl"
        >
          <Play size={24} fill="currentColor" />
          ابدأ لعبة جديدة
        </button>
      </div>
    </div>
  );
};

export default HomeScreen;
